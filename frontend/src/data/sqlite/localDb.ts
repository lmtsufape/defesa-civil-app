import { getDb } from './connection';

export interface LocalFormularioRow {
  id: string;
  payload: Record<string, unknown>;
  updatedAt: number;
}

export type SyncQueueStatus = 'pendente' | 'erro';

export interface LocalSyncQueueRow {
  id: string;
  entity: string;
  operation: 'create' | 'update' | 'delete';
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  lastError?: string;
  /** `erro` = recusado de forma definitiva pelo servidor; não é reenviado. */
  status: SyncQueueStatus;
  /** Timestamp (ms) a partir do qual o item pode ser tentado de novo. */
  nextAttemptAt: number;
  /** Agente dono do item. `undefined` em itens criados antes da migração 006. */
  userId?: string;
  /** Em `update`: id no servidor do registro alterado. */
  targetId?: string;
}

/** Formulário em preenchimento (ainda não salvo na fila nem enviado). */
export interface LocalRascunhoRow {
  chave: string;
  userId: string;
  /** `null` = vistoria nova; senão o id da vistoria que está sendo editada. */
  vistoriaId: string | null;
  etapa: number;
  payload: Record<string, unknown>;
  updatedAt: number;
}

export interface LocalMetaRow {
  key: string;
  value: unknown;
  updatedAt: number;
}

export interface LocalDBSchema {
  sync_queue: {
    key: string;
    value: LocalSyncQueueRow;
    indexes: { 'by-createdAt': number; 'by-entity': string };
  };
  meta: {
    key: string;
    value: LocalMetaRow;
    indexes: never;
  };
}

type FormularioSqlRow = {
  id: string;
  payload: string;
  updatedAt: number;
};

type SyncQueueSqlRow = {
  id: string;
  entity: string;
  operation: LocalSyncQueueRow['operation'];
  payload: string;
  createdAt: number;
  attempts: number;
  lastError: string | null;
  status: SyncQueueStatus | null;
  nextAttemptAt: number | null;
  userId: string | null;
  targetId: string | null;
};

type RascunhoSqlRow = {
  chave: string;
  userId: string;
  vistoriaId: string | null;
  etapa: number;
  payload: string;
  updatedAt: number;
};

const formularioFromSql = (row: FormularioSqlRow): LocalFormularioRow => ({
  id: row.id,
  payload: JSON.parse(row.payload) as Record<string, unknown>,
  updatedAt: row.updatedAt,
});

const queueRowFromSql = (row: SyncQueueSqlRow): LocalSyncQueueRow => ({
  id: row.id,
  entity: row.entity,
  operation: row.operation,
  payload: JSON.parse(row.payload) as Record<string, unknown>,
  createdAt: row.createdAt,
  attempts: row.attempts,
  lastError: row.lastError ?? undefined,
  status: row.status ?? 'pendente',
  nextAttemptAt: row.nextAttemptAt ?? 0,
  userId: row.userId ?? undefined,
  targetId: row.targetId ?? undefined,
});

const rascunhoFromSql = (row: RascunhoSqlRow): LocalRascunhoRow => ({
  chave: row.chave,
  userId: row.userId,
  vistoriaId: row.vistoriaId,
  etapa: row.etapa,
  payload: JSON.parse(row.payload) as Record<string, unknown>,
  updatedAt: row.updatedAt,
});

export const localDb = {
  async queue() {
    const db = await getDb();
    return {
      async getAllOrdered(): Promise<LocalSyncQueueRow[]> {
        const res = await db.query('SELECT * FROM sync_queue ORDER BY createdAt ASC;');
        return ((res.values ?? []) as SyncQueueSqlRow[]).map(queueRowFromSql);
      },
      /** Itens pendentes cuja espera já passou, na ordem em que foram criados. */
      async getProntos(agora: number = Date.now()): Promise<LocalSyncQueueRow[]> {
        const res = await db.query(
          "SELECT * FROM sync_queue WHERE status = 'pendente' AND nextAttemptAt <= ? ORDER BY createdAt ASC;",
          [agora]
        );
        return ((res.values ?? []) as SyncQueueSqlRow[]).map(queueRowFromSql);
      },
      async getByEntity(entity: string): Promise<LocalSyncQueueRow[]> {
        const res = await db.query(
          'SELECT * FROM sync_queue WHERE entity = ? ORDER BY createdAt ASC;',
          [entity]
        );
        return ((res.values ?? []) as SyncQueueSqlRow[]).map(queueRowFromSql);
      },
      async get(id: string): Promise<LocalSyncQueueRow | undefined> {
        const res = await db.query('SELECT * FROM sync_queue WHERE id = ? LIMIT 1;', [id]);
        const row = (res.values ?? [])[0] as SyncQueueSqlRow | undefined;
        return row ? queueRowFromSql(row) : undefined;
      },
      async push(
        value: Omit<
          LocalSyncQueueRow,
          'id' | 'createdAt' | 'attempts' | 'status' | 'nextAttemptAt'
        > & {
          id?: string;
          createdAt?: number;
          attempts?: number;
        }
      ): Promise<LocalSyncQueueRow> {
        const row: LocalSyncQueueRow = {
          id: value.id ?? `${value.entity}-${value.operation}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          entity: value.entity,
          operation: value.operation,
          payload: value.payload,
          createdAt: value.createdAt ?? Date.now(),
          attempts: value.attempts ?? 0,
          lastError: value.lastError,
          status: 'pendente',
          nextAttemptAt: 0,
          userId: value.userId,
          targetId: value.targetId,
        };
        await db.run(
          'INSERT OR REPLACE INTO sync_queue (id, entity, operation, payload, createdAt, attempts, lastError, status, nextAttemptAt, userId, targetId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
          [row.id, row.entity, row.operation, JSON.stringify(row.payload), row.createdAt, row.attempts, row.lastError ?? null, row.status, row.nextAttemptAt, row.userId ?? null, row.targetId ?? null]
        );
        return row;
      },
      async update(id: string, patch: Partial<LocalSyncQueueRow>): Promise<LocalSyncQueueRow | null> {
        const res = await db.query('SELECT * FROM sync_queue WHERE id = ? LIMIT 1;', [id]);
        const existingRow = (res.values ?? [])[0] as SyncQueueSqlRow | undefined;
        if (!existingRow) return null;
        const next: LocalSyncQueueRow = { ...queueRowFromSql(existingRow), ...patch };
        await db.run(
          'UPDATE sync_queue SET entity = ?, operation = ?, payload = ?, createdAt = ?, attempts = ?, lastError = ?, status = ?, nextAttemptAt = ?, userId = ?, targetId = ? WHERE id = ?;',
          [next.entity, next.operation, JSON.stringify(next.payload), next.createdAt, next.attempts, next.lastError ?? null, next.status, next.nextAttemptAt, next.userId ?? null, next.targetId ?? null, id]
        );
        return next;
      },
      async remove(id: string): Promise<void> {
        await db.run('DELETE FROM sync_queue WHERE id = ?;', [id]);
      },
      /** Quantos itens ainda serão enviados (não conta os com `erro`). */
      async count(): Promise<number> {
        const res = await db.query("SELECT COUNT(*) as total FROM sync_queue WHERE status = 'pendente';");
        return Number((res.values ?? [])[0]?.total ?? 0);
      },
      async clear(): Promise<void> {
        await db.run('DELETE FROM sync_queue;');
      },
    };
  },

  async formularios() {
    const db = await getDb();
    return {
      async getAll(): Promise<LocalFormularioRow[]> {
        const res = await db.query('SELECT * FROM formularios;');
        return ((res.values ?? []) as FormularioSqlRow[]).map(formularioFromSql);
      },
      async get(id: string): Promise<LocalFormularioRow | undefined> {
        const res = await db.query('SELECT * FROM formularios WHERE id = ? LIMIT 1;', [id]);
        const row = (res.values ?? [])[0] as FormularioSqlRow | undefined;
        return row ? formularioFromSql(row) : undefined;
      },
      async put(
        value: Omit<LocalFormularioRow, 'updatedAt'> & { updatedAt?: number }
      ): Promise<void> {
        const updatedAt = value.updatedAt ?? Date.now();
        await db.run(
          'INSERT OR REPLACE INTO formularios (id, payload, updatedAt) VALUES (?, ?, ?);',
          [value.id, JSON.stringify(value.payload), updatedAt]
        );
      },
      async bulkPut(values: LocalFormularioRow[]): Promise<void> {
        if (values.length === 0) return;
        await db.executeSet(
          values.map((v) => ({
            statement: 'INSERT OR REPLACE INTO formularios (id, payload, updatedAt) VALUES (?, ?, ?);',
            values: [v.id, JSON.stringify(v.payload), v.updatedAt],
          }))
        );
      },
      /**
       * Troca o cache pela lista atual do servidor (numa transação), para que
       * formulários excluídos no servidor também sumam do aparelho.
       */
      async substituirTodos(values: LocalFormularioRow[]): Promise<void> {
        await db.executeSet([
          { statement: 'DELETE FROM formularios;', values: [] },
          ...values.map((v) => ({
            statement: 'INSERT OR REPLACE INTO formularios (id, payload, updatedAt) VALUES (?, ?, ?);',
            values: [v.id, JSON.stringify(v.payload), v.updatedAt],
          })),
        ]);
      },
      async delete(id: string): Promise<void> {
        await db.run('DELETE FROM formularios WHERE id = ?;', [id]);
      },
      async clear(): Promise<void> {
        await db.run('DELETE FROM formularios;');
      },
    };
  },

  async rascunhos() {
    const db = await getDb();
    return {
      async get(chave: string): Promise<LocalRascunhoRow | undefined> {
        const res = await db.query('SELECT * FROM rascunhos WHERE chave = ? LIMIT 1;', [chave]);
        const row = (res.values ?? [])[0] as RascunhoSqlRow | undefined;
        return row ? rascunhoFromSql(row) : undefined;
      },
      async getByUser(userId: string): Promise<LocalRascunhoRow[]> {
        const res = await db.query(
          'SELECT * FROM rascunhos WHERE userId = ? ORDER BY updatedAt DESC;',
          [userId]
        );
        return ((res.values ?? []) as RascunhoSqlRow[]).map(rascunhoFromSql);
      },
      /** Todos os rascunhos do aparelho (de qualquer agente). */
      async getAll(): Promise<LocalRascunhoRow[]> {
        const res = await db.query('SELECT * FROM rascunhos;');
        return ((res.values ?? []) as RascunhoSqlRow[]).map(rascunhoFromSql);
      },
      async put(value: LocalRascunhoRow): Promise<void> {
        await db.run(
          'INSERT OR REPLACE INTO rascunhos (chave, userId, vistoriaId, etapa, payload, updatedAt) VALUES (?, ?, ?, ?, ?, ?);',
          [value.chave, value.userId, value.vistoriaId, value.etapa, JSON.stringify(value.payload), value.updatedAt]
        );
      },
      async delete(chave: string): Promise<void> {
        await db.run('DELETE FROM rascunhos WHERE chave = ?;', [chave]);
      },
    };
  },

  async meta() {
    const db = await getDb();
    return {
      async get<T = unknown>(key: string): Promise<T | undefined> {
        const res = await db.query('SELECT value FROM meta WHERE key = ? LIMIT 1;', [key]);
        const row = (res.values ?? [])[0] as { value?: string } | undefined;
        if (!row?.value) return undefined;
        return JSON.parse(row.value) as T;
      },
      async set(key: string, value: unknown): Promise<void> {
        await db.run('INSERT OR REPLACE INTO meta (key, value, updatedAt) VALUES (?, ?, ?);', [
          key,
          JSON.stringify(value),
          Date.now(),
        ]);
      },
      async remove(key: string): Promise<void> {
        await db.run('DELETE FROM meta WHERE key = ?;', [key]);
      },
    };
  },
};
