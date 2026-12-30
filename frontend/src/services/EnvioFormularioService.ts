import { FormularioVistoria } from '@/domain/entities';
import {
  ApiError,
  apiClient,
  dataUrlParaBlob,
  ehFotoLocal,
  fotoLocalStore,
  isApiError,
  localDb,
  LocalSyncQueueRow,
  reportarErro,
} from '@/data';
import { networkAdapter, syncEngine } from '@/sync';
import { gerarUuid } from '@/utils/uuid';
import { CAMPOS_FOTO_BACKEND, mapearFormularioParaBackend } from './mappers/formularioPayloadMapper';
import {
  FORMULARIOS_ENTITY,
  registrarEnvioDaFila,
  salvarFormularioNoCache,
  vistoriaCriadaPelaFila,
} from './formularioCache';
import { rascunhoService } from './RascunhoService';

/*
 * Envio de vistorias para o servidor: na hora (com internet) ou pela fila
 * offline, com as fotos em arquivo e a chave que evita duplicata. Uma
 * vistoria enviada e ainda não assinada também pode ser corrigida (PUT).
 */

/** Extrai o formulário salvo da resposta de `POST /formularios` (`formulario`, `data` ou o próprio corpo). */
const extrairFormularioSalvo = (res: unknown): Record<string, unknown> | null => {
  if (!res || typeof res !== 'object') return null;
  if ('formulario' in res) return (res as { formulario: Record<string, unknown> }).formulario;
  if ('data' in res) return (res as { data: Record<string, unknown> }).data;
  return res as Record<string, unknown>;
};

/** Marca erros da etapa de fotos: o formulário já existe no servidor e o envio deve ser retomado pela fila. */
export const CODIGO_FOTOS_NAO_ENVIADAS = 'FOTOS_NAO_ENVIADAS';

/** Fotos locais por mais tempo que isso, sem formulário usando, são apagadas. */
const IDADE_MINIMA_FOTO_ORFA_MS = 6 * 60 * 60 * 1000;

const ehCampoFoto = (chave: string): boolean => chave.startsWith('imagem');

/** Foto que ainda não está no servidor: arquivo do aparelho ou base64 (formato antigo). */
const ehFotoNova = (foto: string): boolean => ehFotoLocal(foto) || foto.startsWith('data:');

/** Separa as fotos do resto do formulário: elas vão em requisições multipart próprias. */
const separarFotos = (payload: Record<string, unknown>) => {
  const dados: Record<string, unknown> = {};
  const fotos: Record<string, string[]> = {};
  for (const [chave, valor] of Object.entries(payload)) {
    if (ehCampoFoto(chave) && Array.isArray(valor)) {
      fotos[chave] = valor.filter((v): v is string => typeof v === 'string' && v.length > 0);
    } else {
      dados[chave] = valor;
    }
  }
  return { dados, fotos };
};

const referenciasLocais = (payload: Record<string, unknown>): string[] =>
  Object.values(separarFotos(payload).fotos).flat().filter(ehFotoLocal);

const montarFormDataFotos = async (campo: string, lista: string[]): Promise<FormData> => {
  const form = new FormData();
  for (const [i, item] of lista.entries()) {
    const nome = `${campo}-${i + 1}.jpg`;
    if (ehFotoLocal(item)) {
      try {
        form.append(`${campo}[]`, await fotoLocalStore.lerBlob(item), nome);
      } catch (e) {
        // Arquivo apagado do aparelho: não há como recuperar. Envia o resto
        // em vez de travar a vistoria inteira na fila para sempre.
        console.warn(`Foto local não encontrada (${campo}); enviando sem ela.`, item, e);
        reportarErro(e, { etapa: 'enviar-fotos', campo });
      }
    } else if (item.startsWith('data:')) {
      form.append(`${campo}[]`, dataUrlParaBlob(item), nome); // formato antigo (base64)
    } else {
      form.append(`${campo}[]`, item); // foto que já está no servidor
    }
  }
  return form;
};

/** Envia as fotos de cada campo; um erro aqui significa que os dados já estão no servidor. */
const enviarFotos = async (
  id: string,
  fotos: Record<string, string[]>,
  somar: boolean
): Promise<Record<string, unknown>> => {
  let fotosSalvas: Record<string, unknown> = {};
  try {
    for (const [campo, lista] of Object.entries(fotos)) {
      if (lista.length === 0) continue;
      const form = await montarFormDataFotos(campo, lista);
      if (somar) form.append('append', '1');
      const resposta = await apiClient.post<{ fotos?: unknown; fotos_urls?: unknown }>(
        `/formularios/${encodeURIComponent(id)}/fotos`,
        form,
        { timeoutMs: 60_000 }
      );
      fotosSalvas = { fotos: resposta?.fotos, fotos_urls: resposta?.fotos_urls };
    }
  } catch (erro) {
    if (isApiError(erro)) throw { ...erro, code: CODIGO_FOTOS_NAO_ENVIADAS } as ApiError;
    throw erro;
  }
  return fotosSalvas;
};

type ResultadoApi = { id: string; salvo: Record<string, unknown> };

/**
 * Cria a vistoria em duas etapas:
 * 1. `POST /formularios` só com os dados (JSON leve, com `chave_envio`);
 * 2. `POST /formularios/{id}/fotos`, um por campo, com as fotos como arquivo.
 *
 * As duas são seguras de repetir: com a mesma `chave_envio` o servidor
 * atualiza a vistoria que já recebeu em vez de criar outra, e o envio de
 * fotos sem `append` SUBSTITUI as fotos do campo em vez de somar.
 */
const criarNaApi = async (payload: Record<string, unknown>, timeoutMs: number): Promise<ResultadoApi> => {
  const { dados, fotos } = separarFotos(payload);

  const res = await apiClient.post<unknown>('/formularios', dados, { timeoutMs });
  const salvo = extrairFormularioSalvo(res);
  const id = salvo?.id != null ? String(salvo.id) : '';
  if (!salvo || !id) {
    throw { message: 'Resposta inválida ao salvar o formulário.', status: 500 } as ApiError;
  }

  return { id, salvo: { ...salvo, ...(await enviarFotos(id, fotos, false)) } };
};

/**
 * Corrige uma vistoria já enviada (e ainda não assinada):
 * 1. `PUT /formularios/{id}` com os dados e, por campo, as fotos que JÁ estão
 *    no servidor e continuam no formulário. O servidor fica só com elas e
 *    apaga as que o agente tirou (um campo esvaziado vai como lista vazia);
 * 2. as fotos novas de cada campo são somadas (`append`).
 *
 * Repetir é seguro: o PUT volta cada campo às fotos mantidas (desfazendo uma
 * soma anterior interrompida) e a soma é refeita.
 */
const corrigirNaApi = async (
  id: string,
  payload: Record<string, unknown>,
  timeoutMs: number
): Promise<ResultadoApi> => {
  const { dados, fotos } = separarFotos(payload);
  const mantidas = Object.fromEntries(
    CAMPOS_FOTO_BACKEND.map((campo) => [campo, (fotos[campo] ?? []).filter((f) => !ehFotoNova(f))])
  );
  const novas = Object.fromEntries(
    Object.entries(fotos).map(([campo, lista]) => [campo, lista.filter(ehFotoNova)])
  );

  const res = await apiClient.put<unknown>(
    `/formularios/${encodeURIComponent(id)}`,
    { ...dados, ...mantidas },
    { timeoutMs }
  );
  const salvo = extrairFormularioSalvo(res);
  if (!salvo) {
    throw { message: 'Resposta inválida ao corrigir o formulário.', status: 500 } as ApiError;
  }

  return { id, salvo: { ...salvo, ...(await enviarFotos(id, novas, true)) } };
};

/**
 * Fotos do aparelho que ainda serão usadas: as da fila e as dos rascunhos de
 * TODOS os agentes (a foto de um agente não pode sumir só porque outro está
 * logado agora).
 */
const fotosEmUso = async (exceto: {
  itemFilaId?: string;
  rascunho?: { userId: string; vistoriaId: string | null };
} = {}): Promise<Set<string>> => {
  const queue = await localDb.queue();
  const itens = (await queue.getByEntity(FORMULARIOS_ENTITY)).filter((i) => i.id !== exceto.itemFilaId);
  return new Set([
    ...itens.flatMap((item) => referenciasLocais(item.payload)),
    ...(await rascunhoService.referenciasFotosLocais(exceto.rascunho)),
  ]);
};

/**
 * Depois do envio, as fotos já estão no servidor: libera o espaço no
 * aparelho. Mantém as que outro formulário ainda usa (ex: a mesma vistoria
 * aberta para correção enquanto a fila a enviava).
 */
const removerFotosLocais = async (
  payload: Record<string, unknown>,
  exceto: Parameters<typeof fotosEmUso>[0]
): Promise<void> => {
  const enviadas = referenciasLocais(payload);
  if (enviadas.length === 0) return;
  try {
    const emUso = await fotosEmUso(exceto);
    await Promise.all(enviadas.filter((ref) => !emUso.has(ref)).map((ref) => fotoLocalStore.remover(ref)));
  } catch (e) {
    // Na dúvida não apaga: a limpeza de fotos órfãs remove depois.
    console.warn('Não foi possível liberar as fotos enviadas do aparelho.', e);
  }
};

/**
 * Apaga fotos do aparelho que nenhuma vistoria da fila usa (vistoria
 * abandonada antes de salvar, foto removida do formulário).
 */
export const limparFotosOrfas = async (): Promise<void> => {
  try {
    await fotoLocalStore.removerOrfas(await fotosEmUso(), IDADE_MINIMA_FOTO_ORFA_MS);
  } catch (e) {
    console.warn('Não foi possível limpar fotos sem uso do aparelho.', e);
  }
};

/**
 * Envia para a API um formulário que estava na fila offline.
 * Registrado no `syncEngine` por `iniciarSincronizacao()`.
 */
export const sincronizarItemFormulario = async (item: LocalSyncQueueRow): Promise<void> => {
  let resultado: ResultadoApi;
  if (item.operation === 'create') {
    resultado = await criarNaApi(item.payload, 30_000);
    await registrarEnvioDaFila(item.id, resultado.id);
  } else if (item.operation === 'update' && item.targetId) {
    resultado = await corrigirNaApi(item.targetId, item.payload, 30_000);
  } else {
    throw new Error(`Operação de formulário não suportada: ${item.operation}`);
  }
  await salvarFormularioNoCache(resultado.id, resultado.salvo);
  await removerFotosLocais(item.payload, { itemFilaId: item.id });
};

/**
 * Para onde vai o formulário:
 * - `criar`: vistoria nova, ou ainda na fila sem ter chegado ao servidor;
 * - `corrigir`: vistoria já no servidor (`vistoriaId`), ainda não assinada.
 * `itemFila`: o item da fila que este envio substitui, se houver.
 */
type Destino =
  | { tipo: 'criar'; chave: string; itemFila?: LocalSyncQueueRow }
  | { tipo: 'corrigir'; vistoriaId: string; itemFila?: LocalSyncQueueRow };

const ID_FILA = /^fila-/;

export interface EnvioFormularioResultado {
  /** `true` quando salvo na API; `false` quando ficou na fila offline. */
  enviado: boolean;
  /** O ID retornado pelo servidor ou o ID gerado na fila local. */
  id?: string;
  /** Por que ficou na fila: sem internet, ou o servidor falhou (ex: erro 500). */
  motivoFila?: 'sem-conexao' | 'falha-servidor';
}

export class EnvioFormularioService {
  /** Correção da vistoria `vistoriaId` que ainda está na fila, se houver. */
  private async correcaoNaFila(vistoriaId: string): Promise<LocalSyncQueueRow | undefined> {
    const queue = await localDb.queue();
    return (await queue.getByEntity(FORMULARIOS_ENTITY)).find(
      (i) => i.operation === 'update' && i.targetId === vistoriaId
    );
  }

  /**
   * Um item que já está na fila mantém a chave que tinha: ele pode ter
   * chegado ao servidor num envio cuja resposta se perdeu. Um item da fila
   * que já foi enviado vira correção da vistoria que ele criou.
   */
  private async resolverDestino(idExistente?: string | null): Promise<Destino> {
    if (!idExistente) return { tipo: 'criar', chave: gerarUuid() };

    if (!ID_FILA.test(idExistente)) {
      return { tipo: 'corrigir', vistoriaId: idExistente, itemFila: await this.correcaoNaFila(idExistente) };
    }

    const itemFilaId = idExistente.replace(ID_FILA, '');
    const queue = await localDb.queue();
    const itemFila = await queue.get(itemFilaId);
    if (itemFila?.operation === 'update' && itemFila.targetId) {
      return { tipo: 'corrigir', vistoriaId: itemFila.targetId, itemFila };
    }
    if (itemFila) {
      const chave = itemFila.payload.chave_envio;
      return { tipo: 'criar', chave: typeof chave === 'string' && chave ? chave : gerarUuid(), itemFila };
    }

    const enviada = await vistoriaCriadaPelaFila(itemFilaId);
    if (enviada) {
      return { tipo: 'corrigir', vistoriaId: enviada, itemFila: await this.correcaoNaFila(enviada) };
    }
    return { tipo: 'criar', chave: gerarUuid() };
  }

  private async enfileirar(
    destino: Destino,
    payload: Record<string, unknown>,
    agenteId: string | undefined
  ): Promise<string> {
    const queue = await localDb.queue();

    if (destino.itemFila) {
      // O agente corrigiu: volta a ser tentado na hora, mesmo se tinha sido recusado.
      await queue.update(destino.itemFila.id, {
        payload,
        status: 'pendente',
        attempts: 0,
        nextAttemptAt: 0,
        lastError: undefined,
      });
      syncEngine.sincronizarEmBreve();
      return `fila-${destino.itemFila.id}`;
    }

    // O dono garante que, num aparelho compartilhado, a vistoria só é enviada
    // com a conta de quem a preencheu.
    const item = await queue.push({
      entity: FORMULARIOS_ENTITY,
      operation: destino.tipo === 'criar' ? 'create' : 'update',
      payload,
      userId: agenteId,
      targetId: destino.tipo === 'corrigir' ? destino.vistoriaId : undefined,
    });
    syncEngine.sincronizarEmBreve();
    return `fila-${item.id}`;
  }

  /**
   * Tira do envio automático o item da fila que vai ser aberto no formulário,
   * até `liberar()`: a fila não pode enviar a versão antiga enquanto o agente
   * corrige. Se ele estiver sendo enviado agora, espera terminar.
   */
  async reservarParaEdicao(vistoriaId: string | null | undefined): Promise<() => void> {
    if (!vistoriaId) return () => undefined;
    const itemFilaId = ID_FILA.test(vistoriaId)
      ? vistoriaId.replace(ID_FILA, '')
      : (await this.correcaoNaFila(vistoriaId))?.id;
    return itemFilaId ? syncEngine.reservar(itemFilaId) : () => undefined;
  }

  /**
   * Envia o formulário para a API. Sem internet (ou com falha de rede/servidor),
   * guarda na fila de sincronia para ser enviado depois por `sincronizar()`.
   * Erros 4xx (validação, sessão expirada, vistoria já assinada) são repassados para a UI.
   */
  async enviar(
    formulario: FormularioVistoria,
    idExistente?: string | null,
    agenteId?: string
  ): Promise<EnvioFormularioResultado> {
    const destino = await this.resolverDestino(idExistente);
    const dados = mapearFormularioParaBackend(formulario);
    // A chave deixa o servidor reconhecer um reenvio do mesmo formulário
    // (ex: timeout com o formulário já salvo) em vez de criar uma duplicata.
    const payload = destino.tipo === 'criar' ? { ...dados, chave_envio: destino.chave } : dados;

    if (!networkAdapter.isOnline()) {
      const id = await this.enfileirar(destino, payload, agenteId);
      return { enviado: false, id, motivoFila: 'sem-conexao' };
    }

    try {
      const { id, salvo } =
        destino.tipo === 'criar'
          ? await criarNaApi(payload, 15_000)
          : await corrigirNaApi(destino.vistoriaId, payload, 15_000);

      if (destino.itemFila) {
        const queue = await localDb.queue();
        await queue.remove(destino.itemFila.id);
        if (destino.tipo === 'criar') await registrarEnvioDaFila(destino.itemFila.id, id);
      }

      await salvarFormularioNoCache(id, salvo);
      // O rascunho deste formulário é descartado logo após o envio: não segura as fotos.
      await removerFotosLocais(payload, {
        rascunho: agenteId ? { userId: agenteId, vistoriaId: idExistente ?? null } : undefined,
      });
      return { enviado: true, id };
    } catch (e) {
      // Erro nos DADOS (ex: 422) volta para a tela corrigir. Erro nas FOTOS
      // não: o formulário já existe no servidor, então a fila retoma o envio
      // (a chave de envio garante que não duplica).
      if (isApiError(e) && e.status >= 400 && e.status < 500 && e.code !== CODIGO_FOTOS_NAO_ENVIADAS) {
        throw e;
      }
      console.warn('Envio falhou; a vistoria foi para a fila.', e);
      const id = await this.enfileirar(destino, payload, agenteId);
      const semConexao = isApiError(e) && e.status === 0;
      return { enviado: false, id, motivoFila: semConexao ? 'sem-conexao' : 'falha-servidor' };
    }
  }
}

export const envioFormularioService = new EnvioFormularioService();
