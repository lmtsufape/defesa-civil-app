# 📱 Frontend — Defesa Civil Vistorias

Aplicação mobile/web **offline-first** para registro, consulta e exportação em PDF de vistorias técnicas da Defesa Civil, construída com **React 19**, **TypeScript**, **Ionic 9**, **Capacitor 8**, **Vite 8** e **SQLite** local.

---

## 🛠️ Pré-requisitos

- **Node.js** 18+ e **npm**
- **Android Studio / SDK** (opcional, apenas para compilar ou rodar no Android via Capacitor)
- Backend Laravel rodando (ou `VITE_ENABLE_MOCK_LOGIN=true` para testes locais sem backend)

---

## 🚀 Como rodar o projeto

### 1. Instalar dependências
```bash
cd frontend
npm install
```
> O script `postinstall` (`scripts/copy-sqlite-wasm.mjs`) copia automaticamente o `sql-wasm.wasm` para `public/assets` para o SQLite funcionar também no navegador.

### 2. Configurar variáveis de ambiente
Crie um arquivo `.env` a partir do `.env.example`:
```bash
cp .env.example .env
```

Principais variáveis disponíveis (lidas em `src/data/api/env.ts` e `src/services/AuthService.ts`):

| Variável | Padrão | Descrição |
|---|---|---|
| `VITE_API_URL` | `http://127.0.0.1:8001` *(no `.env.example`: `8000`)* | URL base do backend Laravel |
| `VITE_API_PREFIX` | `/api` | Prefixo das rotas da API |
| `VITE_SOCKET_URL` | `""` | URL do servidor de socket (opcional) |
| `VITE_ENABLE_MOCK_LOGIN` | `false` | Se `true`, habilita login offline de demonstração (`agente@defesa-civil.com` / `123456`). **Só funciona em `npm run dev`**; é ignorado no build de produção |
| `VITE_STORAGE_DB` | `defesa_civil_db` | Nome do banco SQLite local |
| `VITE_STORAGE_DB_VERSION` | `1` | Versão do banco SQLite |
| `VITE_NGROK_SKIP_WARNING` | — | Se `true` (ou em dev/URL com `ngrok`), envia `ngrok-skip-browser-warning: true` |
| `VITE_SENTRY_DSN` | `""` | DSN do Sentry/GlitchTip para registro remoto de erros. Vazio = desligado. Ver "Registro de erros" abaixo |

### 3. Scripts disponíveis

```bash
# Servidor de desenvolvimento web
npm run dev

# Verificação TypeScript + build de produção (gera dist/)
npm run build

# Visualizar o build de produção localmente
npm run preview

# Testes unitários (Vitest)
npm run test.unit -- --run

# Testes E2E (Cypress)
npm run test.e2e

# Lint (ESLint)
npm run lint

# Tudo de uma vez: tipos + lint + testes unitários (rode antes de abrir PR)
npm run check
```

### 4. Executar no Android (Capacitor)
```bash
npm run build
npx cap sync android
npx cap open android
```

---

## 📁 Estrutura de Pastas (`src/`)

O projeto utiliza o alias `@/*` (configurado em `tsconfig.json` e `vite.config.ts`) apontando para `src/*`. Imports entre camadas devem usar `@/` e consumir os arquivos `index.ts` (barrel files) de cada módulo.

```text
frontend/src/
├── domain/                 # Regras de negócio puras (sem dependência de UI, HTTP ou SQLite)
│   ├── entities/           # Entidades, tipos, opções e defaults (Vistoria, Usuario, FormularioVistoria)
│   ├── repositories/       # Contratos/interfaces (ex: IVistoriaRepository)
│   └── useCases/           # Casos de uso (listagem, busca, filtro, contagem, validação do formulário)
├── data/                   # Infraestrutura de dados
│   ├── api/                # Cliente HTTP (apiClient.ts) e configuração de ambiente (env.ts)
│   ├── sqlite/             # Persistência local (localDb.ts, sessaoStore.ts, authOfflineStore.ts, migrations/)
│   ├── fotos/              # Fotos como arquivo no aparelho (fotoLocalStore.ts) e download do servidor (fotoRemota.ts)
│   └── monitoramento/      # Registro remoto de erros (Sentry), sem dados pessoais
├── sync/                   # Motor de sincronização offline → online
│   ├── syncEngine.ts       # Fila com retry e backoff exponencial (30s até 1h)
│   ├── autoSync.ts         # Gatilhos automáticos (rede, foco do app, intervalo periódico)
│   └── network.ts          # Monitoramento de conectividade (@capacitor/network)
├── services/               # Orquestração entre API, cache local e fila + conversão de payloads
│   ├── AuthService.ts      # Login online/offline, sessão local e refresh de usuário
│   ├── FormularioService.ts# Consulta: listas da Home (servidor, cache e fila) e formulário completo (SQLite-first)
│   ├── EnvioFormularioService.ts # Envio: na hora ou pela fila, fotos em multipart, chave de envio
│   ├── FotoService.ts      # Fotos para a UI: guardar, exibir e baixar (a UI não usa data/fotos direto)
│   ├── VistoriaService.ts  # Listagem consolidada (enviados + fila) e contagem para a Home
│   ├── sincronizacao.ts    # Registra handlers no syncEngine e liga a sincronização automática
│   ├── pdf/                # Geração do PDF: folhas como imagem + texto invisível pesquisável (camadaTexto.ts)
│   └── mappers/            # Mappers API ↔ Domínio e erros 422 do Laravel
├── store/                  # Sessão do usuário: AuthProvider.tsx (componente), authContext.ts, useAuthStore.ts (hook)
├── hooks/                  # Hooks de tela (useFormularioWizard, useVistoriasHome, useVisualizacaoVistoria, usePdfExport)
├── components/             # Componentes UI reutilizáveis (OptionGroup, Input, Button, VistoriaCard, icons/, etc.)
├── pages/                  # Telas e rotas do app
│   ├── Login/              # Autenticação online/offline
│   ├── Home/               # Dashboard, filtros, busca e listagem de vistorias
│   ├── FormularioVistoria/ # Wizard de 12 etapas (etapas/) e tela de conclusão
│   └── VisualizacaoVistoria/ # Visualização detalhada e exportação em PDF (components/)
├── utils/                  # Utilitários puros (validação, formatação, compactação de imagem, hash de senha)
├── theme/                  # Variáveis CSS globais do tema
└── App.tsx                 # Setup do Ionic, AuthProvider, SincronizacaoAutomatica e rotas
```

---

## 🧭 Direção de Dependências e Fluxo de Dados

As dependências seguem o sentido de fora para dentro, mantendo `domain/` isolado:

```text
pages / components / hooks / store
               │
               ▼
           services  ◄──── sync (syncEngine, network)
          /        \
         ▼          ▼
      domain       data (apiClient, localDb, authOfflineStore)
```

### Convenções

- **Casos de uso são funções puras** (`listarVistorias`, `validarEtapa`, `extrairFotosFormulario`...): recebem dados ou o repositório por parâmetro e não guardam estado. Nada de classes em `domain/`.
- **Services são classes com uma instância única exportada** (`formularioService`, `authService`): orquestram API, SQLite e fila. Quem precisa trocar a implementação (testes) usa `vi.mock` no módulo.
- **Telas e componentes não importam `@/data` nem `@/sync`**: passam por um service (ex: `fotoService`, `mensagemErroLogin`). O ESLint barra o import (`no-restricted-imports`).
- **Dados sensíveis só no SQLite** (criptografado no aparelho). O `localStorage` não guarda token nem dados do usuário.
- **Fotos nunca circulam como base64**: o formulário guarda a referência `foto-local://...` e o arquivo fica em `data/fotos/`.
- **Cores**: nenhum `.css` escreve cor; todas têm nome em `theme/variables.css` (paleta `--app-gray-*`, `--app-slate-*`, estados como `--app-orange-pressed` e o papel/tinta do documento `--pdf-*`). O teste `theme/cores.test.ts` barra hexadecimal, `white`/`black` e `rgba` com números fora do tema (só transparências de preto/branco puros são permitidas). Atenção: Login e Formulário **redefinem** `--app-text-*` e `--app-border-color` para tons escuros nos painéis claros — para uma cor fixa, use a paleta, que nunca é redefinida.

### Regra rápida: onde colocar código novo?
- **Modelo, tipo ou constante do formulário/domínio** → `src/domain/entities/`
- **Regra de validação, busca, filtro ou contrato de repositório** → `src/domain/useCases/` ou `src/domain/repositories/`
- **Comunicação com API ou tabela/migration SQLite** → `src/data/api/` ou `src/data/sqlite/`
- **Conversão de campos entre backend Laravel e frontend** → `src/services/mappers/`
- **Orquestração online/offline de uma entidade** → `src/services/` (e registrar o handler em `src/services/sincronizacao.ts`)
- **Estado e efeitos de uma tela específica** → `src/hooks/`
- **Componente visual reutilizável ou ícone SVG** → `src/components/` (e `src/components/icons/`)
- **Nova tela** → `src/pages/<NomeDaPagina>/` (com `index.ts`) e rota registrada em `src/App.tsx`

---

## 🧪 CI, desempenho e registro de erros

### CI (GitHub Actions)
`.github/workflows/ci.yml` roda a cada push na `main` e em todo pull request:

| Job | O que verifica |
|---|---|
| **Frontend** | `npm ci`, `npm run check` (tipos + lint + testes) e `npm run build` |
| **Backend (testes)** | `php artisan test` com PHP 8.4 (mínimo exigido pelo `composer.lock`) |
| **Backend (migrations no PostgreSQL)** | Roda todas as migrations num PostgreSQL 16 limpo, desfaz e roda de novo |

O CI **não** substitui rodar `php artisan migrate` na sua máquina depois de puxar uma migration nova — ele verifica se as migrations funcionam, não se você as aplicou.

### Desempenho da abertura
- **Navegadores suportados**: WebView/Chrome 89+ (`build.target` no `vite.config.ts` e `android.minWebViewVersion` no `capacitor.config.ts`). Não há mais bundle "legacy".
- **PDF sob demanda**: `html2canvas` e `jspdf` só são baixados ao tocar em "Baixar".

### PDF da vistoria
- Cada folha vai para o PDF como **imagem** (JPEG 85%, 192 dpi), para sair idêntica à tela, e recebe por cima uma **camada de texto invisível** na mesma posição (`services/pdf/camadaTexto.ts`), como nos PDFs digitalizados com OCR. O texto pode ser pesquisado (Ctrl+F), selecionado e copiado.
- A fonte do documento é Arial, que tem as mesmas medidas da Helvetica embutida no PDF; cada linha é ajustada na horizontal para cobrir exatamente a palavra da imagem.
- O PDF continua sendo gerado no aparelho. Para a assinatura gov.br, o documento assinado precisará existir no servidor; o backend já tem `POST/GET/DELETE /formularios/{id}/pdf` para guardá-lo.
- **Ionic sem componentes não usados**: o `vite.config.ts` marca os módulos JS do Ionic como sem efeito colateral, e os ~70 componentes que o app não usa saem do bundle. Ao usar um componente Ionic novo, nada muda — ele entra automaticamente.

### Registro de erros (Sentry)
Com `VITE_SENTRY_DSN` definido, o app envia (`src/data/monitoramento/`):
- erros não tratados e telas que quebram (que mostram "Recarregar" em vez de tela branca — `ErroInesperado`);
- vistorias recusadas pelo servidor, fotos locais perdidas, falha ao salvar rascunho, falha na criptografia do banco e na geração do PDF.

**LGPD**: vão só dados técnicos e o **id** do agente. A coleta automática do SDK (IP, cabeçalhos, corpos das requisições, variáveis do código) é desligada, e os rastros de console vão sem os objetos logados. O SDK só é carregado se houver DSN.
Para manter os dados no Brasil/na infraestrutura da Prefeitura, o **GlitchTip** (código aberto, compatível com o SDK do Sentry) pode ser instalado num servidor próprio — basta usar o DSN dele.

---

## 🔄 Como funciona o modo Offline-First

1. **Autenticação**:
   - No primeiro login online, o `AuthService` salva a sessão (token/usuário) no SQLite (`sessaoStore.ts`) e grava uma credencial local com hash PBKDF2 (`authOfflineStore.ts` + `utils/passwordHash.ts`).
   - Sem internet, o app valida a senha informada contra o hash salvo localmente.
   - Qualquer `401` numa requisição autenticada encerra a sessão e volta ao login (a fila offline é preservada e enviada após o novo login).
   - No aparelho, o banco SQLite é criptografado (SQLCipher, senha no Keystore/Keychain).
2. **Envio e edição de formulários**:
   - Online, `EnvioFormularioService.enviar()` envia em duas etapas: `POST /formularios` com os dados (JSON) e depois `POST /formularios/{id}/fotos` por campo, com as fotos como arquivo (multipart).
   - Cada formulário leva uma `chave_envio` (UUID). Se o mesmo envio chegar duas vezes (timeout + reenvio pela fila), o backend devolve o formulário já salvo em vez de duplicar. O envio de fotos sem `append` substitui as do campo, então também pode ser repetido.
   - O **protocolo** (ex: `2026/00042`, sequência que recomeça a cada ano, pelo horário de Pernambuco) é gerado **pelo servidor** ao criar a vistoria (`ProtocoloService` no backend). O app só exibe o número recebido; enquanto a vistoria está na fila, o card mostra "aguardando envio".
   - Offline (ou em falha de rede/5xx), o payload é salvo na fila `sync_queue` do SQLite com ID `fila-<id>` e aparece imediatamente na Home como **Pendente**.
   - Erros `4xx` (como `422` de validação) são mapeados por `formularioErrosMapper.ts` e exibidos diretamente na etapa correspondente do wizard.
   - **Situação na Home**: `Pendente` (na fila do aparelho), `A assinar` (no servidor, ainda pode ser corrigida), `Assinada` e `Homologada` (lacradas). Vem do `status` que o servidor devolve.
   - **Correção**: enquanto não for assinada, a vistoria enviada é corrigida pelo botão "Corrigir" da tela do documento. O envio usa `PUT /formularios/{id}` com as fotos que continuam no servidor (o servidor apaga as retiradas) e depois soma as fotos novas com `append`. Sem internet, a correção vai para a fila como `update` (com o id da vistoria em `targetId`) e o card dela aparece no lugar do card da vistoria.
   - **Vistoria aberta no formulário não é enviada pela fila** (`syncEngine.reservar`): enviar a versão antiga ao mesmo tempo criaria uma duplicata ou desfaria a correção. Se a fila enviou o item antes (ex: rascunho guardado), o app lembra para qual vistoria ele virou e a edição segue como correção dela.
   - **Rascunho automático**: enquanto o agente preenche, o formulário é salvo no SQLite (`RascunhoService`) logo após cada alteração e no instante em que o app vai para segundo plano — o Android pode encerrar o app ao abrir a câmera. A Home mostra o rascunho com "Continuar" e "Descartar"; ele é apagado quando a vistoria é enviada ou vai para a fila.
   - **Dono de cada vistoria da fila**: cada item guarda o agente que o preencheu (`sync_queue.userId`). Num aparelho compartilhado, a sincronização só envia — e a Home só mostra — as vistorias do agente logado.
3. **Sincronização automática**:
   - Ao autenticar, `SincronizacaoAutomatica` (em `App.tsx`) chama `iniciarSincronizacao()`, que registra o handler de `formularios` no `syncEngine` e ativa os gatilhos do `autoSync.ts` (ao iniciar logado, quando a rede volta a ficar online, quando o app volta ao primeiro plano e a cada 2 minutos).
   - O `syncEngine` processa itens sequencialmente, interrompe a rodada se perder rede/sessão (`401`/`419`) e aplica backoff exponencial em falhas temporárias.

---

## 🗺️ Rotas da Aplicação (`src/App.tsx`)

| Rota | Acesso | Página |
|---|---|---|
| `/` | Redireciona | Vai para `/home` se autenticado ou `/login` caso contrário |
| `/login` | Pública (bloqueia se logado) | `Login` |
| `/home` | Protegida | `Home` |
| `/formulario-vistoria/:id?` | Protegida | `FormularioVistoria` (criação ou edição) |
| `/visualizacao-vistoria/:id` | Protegida | `VisualizacaoVistoria` (detalhes e PDF) |
