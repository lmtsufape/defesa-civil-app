import { localDb } from '@/data';

/** Nome da entidade dos formulários na fila offline e no `syncEngine`. */
export const FORMULARIOS_ENTITY = 'formularios';

/** Guarda a versão do servidor de um formulário no cache local (uso offline). */
export const salvarFormularioNoCache = async (
  id: string,
  payload: Record<string, unknown>
): Promise<void> => {
  if (!id) return;
  try {
    const store = await localDb.formularios();
    await store.put({ id, payload });
  } catch (e) {
    console.warn(`Não foi possível salvar formulário ${id} no cache local:`, e);
  }
};

/**
 * Para qual vistoria do servidor cada item da fila virou, depois de enviado.
 * Quem estava com o item aberto (rascunho restaurado, tela de documento)
 * continua chegando à vistoria certa em vez de criar outra.
 */
const CHAVE_FILA_ENVIADA = 'fila-enviada';
const RETENCAO_FILA_ENVIADA_MS = 30 * 24 * 60 * 60 * 1000;

type FilaEnviada = Record<string, { servidorId: string; em: number }>;

export const registrarEnvioDaFila = async (itemFilaId: string, servidorId: string): Promise<void> => {
  try {
    const meta = await localDb.meta();
    const agora = Date.now();
    const recentes = Object.entries((await meta.get<FilaEnviada>(CHAVE_FILA_ENVIADA)) ?? {}).filter(
      ([, registro]) => agora - registro.em < RETENCAO_FILA_ENVIADA_MS
    );
    await meta.set(CHAVE_FILA_ENVIADA, {
      ...Object.fromEntries(recentes),
      [itemFilaId]: { servidorId, em: agora },
    });
  } catch (e) {
    console.warn(`Não foi possível registrar o envio do item ${itemFilaId} da fila.`, e);
  }
};

/** Id no servidor da vistoria criada pelo item da fila, se ele já foi enviado. */
export const vistoriaCriadaPelaFila = async (itemFilaId: string): Promise<string | null> => {
  try {
    const meta = await localDb.meta();
    return (await meta.get<FilaEnviada>(CHAVE_FILA_ENVIADA))?.[itemFilaId]?.servidorId ?? null;
  } catch {
    return null;
  }
};
