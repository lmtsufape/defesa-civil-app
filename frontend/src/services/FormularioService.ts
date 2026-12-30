import {
  FormularioVistoria,
  SituacaoVistoria,
  StatusVistoria,
  Vistoria,
} from '@/domain/entities';
import { apiClient, localDb } from '@/data';
import { networkAdapter } from '@/sync';
import { mapearFormularioParaBackend } from './mappers/formularioPayloadMapper';
import {
  FormularioBackendShape,
  mapearBackendParaFormulario,
  mapearFormularioParaVistoria,
  mapearSituacao,
} from './mappers/formularioRespostaMapper';
import { mapearErrosBackend } from './mappers/formularioErrosMapper';
import { extrairData } from './mappers/respostaApi';
import { FORMULARIOS_ENTITY, salvarFormularioNoCache, vistoriaCriadaPelaFila } from './formularioCache';

const ID_FILA = /^fila-/;

export {
  mapearFormularioParaBackend,
  mapearBackendParaFormulario,
  mapearFormularioParaVistoria,
  mapearErrosBackend,
};

/**
 * Consulta de formulários: a lista da Home (servidor, cache offline e fila) e
 * o formulário completo de uma vistoria. O envio fica no `EnvioFormularioService`.
 */
export class FormularioService {
  /**
   * Formulários já salvos no backend pelo usuário logado (`GET /formularios`).
   * A lista completa vira o cache local, usado quando o app está offline.
   */
  async listarEnviados(): Promise<Vistoria[]> {
    const raw = await apiClient.get<unknown>('/formularios', { timeoutMs: 10_000 });
    const lista = extrairData(raw);
    if (!Array.isArray(lista)) return [];

    const formularios = lista.filter(
      (f): f is FormularioBackendShape & { id: string | number } =>
        !!f && typeof f === 'object' && (f as FormularioBackendShape).id != null
    );

    try {
      const agora = Date.now();
      const store = await localDb.formularios();
      await store.substituirTodos(
        formularios.map((f) => ({ id: String(f.id), payload: f as Record<string, unknown>, updatedAt: agora }))
      );
    } catch (e) {
      console.warn('Não foi possível atualizar cache local de formulários:', e);
    }

    return formularios
      .map((f) => mapearFormularioParaVistoria(f, { id: String(f.id) }))
      .filter((v): v is Vistoria => !!v);
  }

  /**
   * Mesma lista de `listarEnviados`, lida do cache local (sem internet).
   * Com `agenteId`, mantém só as vistorias desse agente.
   */
  async listarEnviadosDoCache(agenteId?: string): Promise<Vistoria[]> {
    const store = await localDb.formularios();
    const linhas = await store.getAll();
    return linhas
      .map((linha) =>
        mapearFormularioParaVistoria(linha.payload, { id: linha.id })
      )
      .filter((v): v is Vistoria => !!v)
      .filter((v) => !agenteId || !v.agenteResponsavelId || v.agenteResponsavelId === agenteId);
  }

  /**
   * Busca um formulário completo pelo ID da vistoria (SQLite-first).
   * Sempre tenta ler do SQLite local antes de recorrer à API, garantindo
   * funcionamento mesmo sem internet.
   */
  async obterPorVistoriaId(vistoriaId: string): Promise<FormularioVistoria | null> {
    try {
      if (ID_FILA.test(vistoriaId)) {
        const itemFilaId = vistoriaId.replace(ID_FILA, '');
        const queue = await localDb.queue();
        const itemFila = await queue.get(itemFilaId);
        if (itemFila) {
          return itemFila.entity === FORMULARIOS_ENTITY ? mapearBackendParaFormulario(itemFila.payload) : null;
        }
        // Já enviado pela fila (ex: enquanto o rascunho estava guardado): segue
        // para a vistoria que ele criou no servidor.
        const enviada = await vistoriaCriadaPelaFila(itemFilaId);
        return enviada ? this.obterPorVistoriaId(enviada) : null;
      }

      // Correção ainda na fila: é a versão mais nova desta vistoria.
      const correcao = await this.correcaoNaFila(vistoriaId);
      if (correcao) return mapearBackendParaFormulario(correcao.payload);

      // IDs reais: busca PRIMEIRO no SQLite local
      try {
        const formStore = await localDb.formularios();
        const itemLocal = await formStore.get(vistoriaId);
        if (itemLocal) {
          if (networkAdapter.isOnline()) {
            void apiClient
              .get<unknown>(`/formularios/${encodeURIComponent(vistoriaId)}`, { timeoutMs: 10_000 })
              .then((raw) => {
                const data = extrairData(raw);
                if (data && typeof data === 'object') {
                  return salvarFormularioNoCache(vistoriaId, data as Record<string, unknown>);
                }
              })
              .catch(() => {
                /* falha silenciosa em atualização em segundo plano */
              });
          }
          return mapearBackendParaFormulario(itemLocal.payload);
        }
      } catch (e) {
        console.warn(`Erro ao consultar cache local para formulário ${vistoriaId}:`, e);
      }

      if (!networkAdapter.isOnline()) {
        return null;
      }

      const raw = await apiClient.get<unknown>(`/formularios/${encodeURIComponent(vistoriaId)}`, {
        timeoutMs: 10_000,
      });
      const data = extrairData(raw);
      if (data && typeof data === 'object') {
        await salvarFormularioNoCache(vistoriaId, data as Record<string, unknown>);
      }
      return mapearBackendParaFormulario(data);
    } catch (e) {
      console.error(`Erro ao obter formulário ${vistoriaId}:`, e);
      return null;
    }
  }

  /**
   * Formulários que ainda estão na fila offline, aguardando envio. Com
   * `agenteId`, só os desse agente (e os antigos, criados antes de a fila
   * guardar o dono).
   */
  async listarNaFila(agenteId?: string): Promise<Vistoria[]> {
    const queue = await localDb.queue();
    const itens = (await queue.getByEntity(FORMULARIOS_ENTITY)).filter(
      // Itens sem dono são anteriores à migração 006 e aparecem para quem estiver logado.
      (item) => !agenteId || !item.userId || item.userId === agenteId
    );
    const protocolos = await this.protocolosDoCache(
      itens.map((item) => item.targetId).filter((id): id is string => !!id)
    );
    return itens
      .map((item): Vistoria | null => {
        const vistoria = mapearFormularioParaVistoria(item.payload, {
          id: `fila-${item.id}`,
          status: StatusVistoria.PENDENTE,
          // Uma correção mantém o número da vistoria que ela corrige.
          protocolo: (item.targetId && protocolos.get(item.targetId)) || 'aguardando envio',
        });
        if (vistoria && item.targetId) vistoria.corrigeVistoriaId = item.targetId;
        if (!vistoria || !item.lastError) return vistoria;
        return {
          ...vistoria,
          falhaEnvio: { tipo: item.status === 'erro' ? 'recusado' : 'tentando', mensagem: item.lastError },
        };
      })
      .filter((v): v is Vistoria => !!v);
  }

  /**
   * Situação da vistoria para a tela do documento: `PENDENTE` enquanto houver
   * algo dela na fila; senão o que o servidor informou da última vez
   * (inclusive o lacre, se já foi assinada).
   */
  async obterSituacao(vistoriaId: string): Promise<SituacaoVistoria | null> {
    try {
      const pendente = async (servidorId?: string): Promise<SituacaoVistoria> => ({
        status: StatusVistoria.PENDENTE,
        protocolo: servidorId ? ((await this.protocolosDoCache([servidorId])).get(servidorId) ?? '') : '',
        autenticidade: null,
      });

      if (ID_FILA.test(vistoriaId)) {
        const itemFilaId = vistoriaId.replace(ID_FILA, '');
        const queue = await localDb.queue();
        const itemFila = await queue.get(itemFilaId);
        if (itemFila) return pendente(itemFila.targetId);
        const enviada = await vistoriaCriadaPelaFila(itemFilaId);
        return enviada ? this.obterSituacao(enviada) : null;
      }
      if (await this.correcaoNaFila(vistoriaId)) return pendente(vistoriaId);

      const salvo = await (await localDb.formularios()).get(vistoriaId);
      return salvo ? mapearSituacao(salvo.payload) : null;
    } catch (e) {
      console.warn(`Não foi possível ler a situação da vistoria ${vistoriaId}.`, e);
      return null;
    }
  }

  private async correcaoNaFila(vistoriaId: string) {
    const queue = await localDb.queue();
    return (await queue.getByEntity(FORMULARIOS_ENTITY)).find(
      (item) => item.operation === 'update' && item.targetId === vistoriaId
    );
  }

  private async protocolosDoCache(ids: string[]): Promise<Map<string, string>> {
    const protocolos = new Map<string, string>();
    if (ids.length === 0) return protocolos;
    try {
      const store = await localDb.formularios();
      for (const id of ids) {
        const protocolo = (await store.get(id))?.payload.protocolo;
        if (typeof protocolo === 'string' && protocolo) protocolos.set(id, protocolo);
      }
    } catch {
      /* sem cache, o card mostra "aguardando envio" */
    }
    return protocolos;
  }
}

export const formularioService = new FormularioService();
