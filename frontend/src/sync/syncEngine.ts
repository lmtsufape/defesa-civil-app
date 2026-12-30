import { isApiError, localDb, LocalSyncQueueRow, mensagemParaAgente, reportarErro } from '@/data';
import { networkAdapter } from './network';

/**
 * Envia UM item da fila para a API. Deve lançar o erro original
 * (normalmente um `ApiError`) quando falhar — o motor decide se reenvia.
 */
export type SyncHandler = (item: LocalSyncQueueRow) => Promise<void>;

export interface SyncResultItem {
  id: string;
  entity: string;
  operation: LocalSyncQueueRow['operation'];
  sucesso: boolean;
  erro?: string;
}

export interface SyncResult {
  total: number;
  sucessos: number;
  falhas: number;
  items: SyncResultItem[];
  /** Motivo de a rodada ter parado antes do fim da fila, se parou. */
  interrompidoPor?: 'offline' | 'sessao' | 'sem-handler';
}

export type SyncListener = (resultado: SyncResult) => void;

/** Fila usada pelo motor — abstraída para permitir testes sem SQLite. */
export interface SyncQueue {
  getProntos(agora: number): Promise<LocalSyncQueueRow[]>;
  /** Todos os itens (pendentes e com erro), para o envio pedido pelo usuário. */
  getAllOrdered(): Promise<LocalSyncQueueRow[]>;
  update(id: string, patch: Partial<LocalSyncQueueRow>): Promise<unknown>;
  remove(id: string): Promise<void>;
  count(): Promise<number>;
}

export interface SyncEngineDeps {
  fila: () => Promise<SyncQueue>;
  isOnline: () => boolean;
  agora?: () => number;
}

/** O que fazer com um item depois de uma falha. */
type Decisao = 'reenviar' | 'erro-definitivo' | 'parar-offline' | 'parar-sessao';

const ESPERA_BASE_MS = 30_000;
const ESPERA_MAXIMA_MS = 60 * 60_000;

/** 30s, 1min, 2min, 4min… até no máximo 1h entre tentativas. */
export const calcularEspera = (tentativas: number): number =>
  Math.min(ESPERA_BASE_MS * 2 ** Math.max(0, tentativas - 1), ESPERA_MAXIMA_MS);

const classificarFalha = (erro: unknown): Decisao => {
  // Exceção do próprio app (bug, falha ao ler arquivo...): não é o servidor
  // recusando os dados, então NÃO pode descartar a vistoria — tenta de novo.
  if (!isApiError(erro)) return 'reenviar';
  const { status } = erro;
  if (status === 0) return 'parar-offline';
  if (status === 401 || status === 419) return 'parar-sessao';
  // Senha temporária ainda não trocada: o servidor recusa tudo, mas a vistoria
  // não tem culpa. Volta a ser enviada depois da troca.
  if (status === 403 && erro.code === 'troca_de_senha_obrigatoria') return 'parar-sessao';
  if (status === 408 || status === 429 || status >= 500) return 'reenviar';
  // Demais 4xx (422 validação, 403, 404…): reenviar não muda o resultado.
  return 'erro-definitivo';
};


export class SyncEngine {
  private readonly handlers = new Map<string, SyncHandler>();
  private readonly listeners = new Set<SyncListener>();
  private emAndamento: Promise<SyncResult> | null = null;
  /** Agente logado: só as vistorias dele (e as antigas, sem dono) são enviadas. */
  private usuarioAtual: string | null = null;
  private agendado: ReturnType<typeof setTimeout> | null = null;
  private readonly agora: () => number;
  /** Itens fora do envio por enquanto (abertos no formulário), com quantas reservas cada um tem. */
  private readonly reservados = new Map<string, number>();
  /** Item que está sendo enviado agora, para quem for reservá-lo esperar o fim. */
  private emEnvio: { id: string; fim: Promise<void> } | null = null;

  constructor(private readonly deps: SyncEngineDeps) {
    this.agora = deps.agora ?? Date.now;
  }

  /**
   * Define de quem é a sessão atual (ou `null` no logout). Num aparelho
   * compartilhado, impede que a vistoria de um agente seja enviada com o
   * token de outro: os itens dos demais ficam na fila até o dono entrar.
   */
  definirUsuario(userId: string | null): void {
    this.usuarioAtual = userId;
  }

  /**
   * Tira um item do envio automático enquanto ele está aberto no formulário:
   * a versão corrigida vai substituí-lo, e enviar a antiga ao mesmo tempo
   * criaria uma duplicata ou desfaria a correção. Se o item está sendo
   * enviado agora, espera esse envio terminar.
   *
   * Retorna a função que devolve o item ao envio automático.
   */
  async reservar(id: string): Promise<() => void> {
    this.reservados.set(id, (this.reservados.get(id) ?? 0) + 1);
    let liberado = false;
    const liberar = () => {
      if (liberado) return;
      liberado = true;
      const restantes = (this.reservados.get(id) ?? 1) - 1;
      if (restantes > 0) this.reservados.set(id, restantes);
      else this.reservados.delete(id);
    };
    if (this.emEnvio?.id === id) await this.emEnvio.fim;
    return liberar;
  }

  /** Registra quem sabe enviar os itens de uma entidade (ex: `vistorias`). */
  registrar(entity: string, handler: SyncHandler): void {
    this.handlers.set(entity, handler);
  }

  /** Avisado ao fim de cada rodada de sincronização. Retorna o cancelamento. */
  assinar(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async pendentes(): Promise<number> {
    return (await this.deps.fila()).count();
  }

  /**
   * Processa a fila uma vez. Se já houver uma rodada em andamento,
   * devolve a mesma Promise em vez de rodar duas vezes em paralelo.
   *
   * `manual`: o PRÓPRIO usuário pediu para sincronizar. Envia todos os itens,
   * inclusive os que estão esperando a próxima tentativa e os que o servidor
   * recusou antes (o problema pode ter sido corrigido no servidor).
   */
  sincronizar(opcoes: { manual?: boolean } = {}): Promise<SyncResult> {
    if (!this.emAndamento) {
      this.emAndamento = this.processar(opcoes.manual ?? false).finally(() => {
        this.emAndamento = null;
      });
    }
    return this.emAndamento;
  }

  /** Agenda uma rodada em breve, agrupando vários pedidos seguidos em um só. */
  sincronizarEmBreve(atrasoMs = 1500): void {
    if (this.agendado) clearTimeout(this.agendado);
    this.agendado = setTimeout(() => {
      this.agendado = null;
      void this.sincronizar().catch((e) =>
        console.warn('Falha ao sincronizar a fila offline.', e)
      );
    }, atrasoMs);
  }

  private async processar(manual: boolean): Promise<SyncResult> {
    const resultado: SyncResult = { total: 0, sucessos: 0, falhas: 0, items: [] };
    if (!this.deps.isOnline()) {
      resultado.interrompidoPor = 'offline';
      return resultado;
    }

    const fila = await this.deps.fila();
    const itens = (manual ? await fila.getAllOrdered() : await fila.getProntos(this.agora())).filter(
      // Sem dono: item criado antes de a fila guardar o agente — vai com quem estiver logado.
      (item) => !item.userId || item.userId === this.usuarioAtual
    );
    resultado.total = itens.length;

    for (const item of itens) {
      // Conferido a cada item: a rodada pode durar minutos (fotos), e nesse
      // meio tempo o item pode ter sido aberto no formulário, ou outro agente
      // pode ter entrado (o envio iria com o token dele).
      if (this.reservados.has(item.id)) continue;
      if (item.userId && item.userId !== this.usuarioAtual) continue;

      const registro = { id: item.id, entity: item.entity, operation: item.operation };
      const handler = this.handlers.get(item.entity);
      if (!handler) {
        // Falha de inicialização do app, não do item: para sem punir a
        // vistoria (antes ela era marcada como erro e nunca mais enviada).
        console.error(`Sincronização: nenhum handler registrado para "${item.entity}".`);
        reportarErro(new Error(`Nenhum handler de sincronização para "${item.entity}"`), {
          etapa: 'sincronizacao',
        });
        resultado.interrompidoPor = 'sem-handler';
        break;
      }
      let terminarEnvio: () => void = () => undefined;
      this.emEnvio = { id: item.id, fim: new Promise<void>((resolve) => (terminarEnvio = resolve)) };
      try {
        await handler(item);
        await fila.remove(item.id);
        resultado.sucessos++;
        resultado.items.push({ ...registro, sucesso: true });
      } catch (erro) {
        const decisao = classificarFalha(erro);
        // Sem rede ou sessão expirada: o item não tem culpa. Para a rodada
        // sem contar tentativa; o próximo gatilho tenta de novo.
        if (decisao === 'parar-offline' || decisao === 'parar-sessao') {
          resultado.interrompidoPor = decisao === 'parar-offline' ? 'offline' : 'sessao';
          break;
        }
        console.warn(`Sincronização: falha ao enviar ${item.entity} ${item.id} (${decisao}).`, erro);
        // Falha de rede/servidor fora do ar é rotina; registra só o que precisa
        // de alguém: o servidor recusou a vistoria, ou o próprio app falhou.
        if (decisao === 'erro-definitivo' || !isApiError(erro)) {
          reportarErro(erro, { etapa: 'sincronizacao', entidade: item.entity, decisao });
        }
        const attempts = item.attempts + 1;
        await fila.update(item.id, {
          attempts,
          // Vai para o card da Home: só a frase para o agente, nunca o erro técnico.
          lastError: mensagemParaAgente(erro),
          status: decisao === 'erro-definitivo' ? 'erro' : 'pendente',
          nextAttemptAt: this.agora() + calcularEspera(attempts),
        });
        resultado.falhas++;
        resultado.items.push({ ...registro, sucesso: false, erro: mensagemParaAgente(erro) });
      } finally {
        this.emEnvio = null;
        terminarEnvio();
      }
    }

    if (resultado.items.length > 0) {
      this.listeners.forEach((l) => l(resultado));
    }
    return resultado;
  }
}

export const syncEngine = new SyncEngine({
  fila: () => localDb.queue(),
  isOnline: () => networkAdapter.isOnline(),
});
