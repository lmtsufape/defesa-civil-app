# 💾 SQLite & Persistência Local (`src/data/sqlite/`)

Camada responsável pelo armazenamento local no dispositivo (Android nativo e navegador web) para funcionamento offline.

---

## 📁 O que existe nesta pasta

| Arquivo / Pasta | Responsabilidade |
|---|---|
| `connection.ts` | Abre e compartilha a conexão singleton (`getDb()`), inicializa o `<jeep-sqlite>` na web e executa migrations pendentes. |
| `localDb.ts` | Repositório tipado sobre o SQLite com os stores `formularios`, `queue` (`sync_queue`), `rascunhos` e `meta`. |
| `authOfflineStore.ts` | Armazena e lê a credencial offline singleton (`id = 1`) com hash+salt PBKDF2 da senha para login sem internet. |
| `sessaoStore.ts` | Sessão ativa (`token` + `usuario`) na tabela `meta`. Migra automaticamente a sessão antiga do `localStorage`. |
| `storageKeyValue.ts` | Wrapper sobre `localStorage`; hoje só usado pelo `sessaoStore` para ler/apagar a sessão legada. |
| `migrations/` | Controle versionado de schema SQLite (`001_initial.ts` até `007_correcao_de_vistoria_enviada.ts`). |
| `index.ts` | Re-exporta `localDb`, `authOfflineStore`, `sessaoStore` e `storageKeyValue` (via `@/data`). |

---

## 🌐 Como funciona Web vs Android

- **Android/iOS (Capacitor nativo)**: usa diretamente `@capacitor-community/sqlite`, com o banco **criptografado (SQLCipher)**. A senha é gerada no primeiro uso e guardada pelo plugin no Keystore/Keychain (`capacitor.config.ts` → `androidIsEncryption`). Um banco antigo sem criptografia é criptografado na primeira abertura.
- **Navegador (dev/preview)**: `ensureWebStore()` injeta o web component `<jeep-sqlite autoSave wasmPath="/assets">` e inicializa o polyfill `sql.js`.
  - O arquivo `sql-wasm.wasm` é copiado automaticamente para `public/assets/` pelo script `scripts/copy-sqlite-wasm.mjs` no `postinstall`.

---

## 🗄️ Tabelas do Banco Local

| Tabela | Origem | Uso principal |
|---|---|---|
| `meta` | `001_initial.ts` | Pares chave/valor genéricos, incluindo `schema_version`. |
| `sync_queue` | `001_initial.ts` + `003_sync_queue_status.ts` + `006` | Fila de operações offline (`entity`, `operation`, `payload`, `attempts`, `status`, `nextAttemptAt`). `userId` = agente dono: só é enviado com a sessão dele (itens sem dono são anteriores à `006`). `operation` = `create` (vistoria nova) ou `update` (correção de uma vistoria enviada, com o id dela em `targetId`, da `007`). |
| `rascunhos` | `006_dono_fila_e_rascunhos.ts` | Formulário em preenchimento, um por agente e por vistoria (`chave` = `<userId>:<vistoriaId>` ou `<userId>:novo`). Salvo enquanto o agente digita e ao ir para segundo plano; apagado após o envio. |
| `auth_offline_credential` | `002_auth_offline.ts` | Linha única (`id = 1`) com a última autenticação online validada no aparelho. |
| `formularios` | `004_formularios_cache.ts` | Cache completo dos formulários por `id` (leitura **SQLite-first**). Também é a fonte da lista da Home quando offline; `substituirTodos` troca o cache pela lista do servidor. A antiga tabela `vistorias` (cache duplicado) foi removida em `005`. |

---

## ➕ Como adicionar uma nova Migration

1. Crie `migrations/00X_descricao.ts` exportando um objeto `Migration` (`{ version: X, statements: [...] }`).
2. Registre a nova migration no array `MIGRATIONS` em `migrations/index.ts` em ordem crescente de `version`.
3. `runMigrations(db)` compara com `schema_version` na tabela `meta` e executa automaticamente as pendentes na próxima chamada a `getDb()`.

> ⚠️ **Atenção:** nunca edite uma migration já aplicada em dispositivos existentes — sempre crie uma nova versão incremental (`ALTER TABLE`, `CREATE TABLE IF NOT EXISTS`, etc.).

