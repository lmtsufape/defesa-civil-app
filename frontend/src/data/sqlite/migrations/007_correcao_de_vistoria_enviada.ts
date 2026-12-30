import type { Migration } from './001_initial';

/**
 * `sync_queue.targetId`: em itens `update`, o id no servidor da vistoria que
 * está sendo corrigida (o agente pode corrigir uma vistoria enviada enquanto
 * ela não for assinada). Itens `create` ficam com `NULL`.
 */
export const migration007CorrecaoDeVistoriaEnviada: Migration = {
  version: 7,
  statements: [`ALTER TABLE sync_queue ADD COLUMN targetId TEXT;`],
};
