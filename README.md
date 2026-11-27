# Pagefy — Plataforma de Direitos de Leitura de E-books (Moçambique)

A **Pagefy** é uma aplicação web responsiva (React + Vite + TypeScript + Tailwind CSS + Firebase) dedicada à venda de **direitos de leitura** de e-books em formato **PDF** e **EPUB** em Moçambique, com pagamentos em **MZN** combinados por WhatsApp via **M-Pesa** ou **e-Mola**.

---

## 1. Funcionalidades incluídas

- **Marketplace & Catálogo (`/`)**: pesquisa, filtro por nicho, cartões com capa 2:3, preço em MZN e classificação com estrelas (`X,X de 5`).
- **Autenticação & Verificação de Email (`/entrar`, `/verificar-email`)**:
  - Registo e início de sessão por email/palavra-passe ou Google.
  - Verificação obrigatória do endereço de email via `sendEmailVerification` do Firebase (em português via `auth.languageCode = 'pt'`) com ecrã dedicado, botão *"Já confirmei"*, reenvio com espera de 60 segundos e aviso para verificar Spam/Lixo.
  - Utilizadores não verificados não podem criar pedidos, activar links nem abrir o leitor (validado na interface e nas regras do Firestore).
- **Fluxo de Compra por WhatsApp (`/ebook/:id`, `/v/:id`, `/compras`)**:
  - Criação de pedidos com código curto único (`PGF-XXXXX`), abertura directa do WhatsApp do administrador e acompanhamento de estados.
- **Painel do Administrador (`/admin`)**:
  - Criação/edição de e-books, upload de capas (2:3) e ficheiros privados (PDF/EPUB), geração de links de venda `/v/{ebookId}`.
  - Gestão de vendas, confirmação manual de pagamentos M-Pesa/e-Mola, criação de pedidos WhatsApp sem conta e geração de links únicos de activação (`/activar/{token}`, válidos por 48 horas).
  - Gestão independente de acessos (`entitlements`) com registo de histórico e motivo.
  - Gestão de pedidos de devolução dentro da garantia de 7 dias.
- **Biblioteca & Leitores Protegidos (`/biblioteca`, `/ler/:ebookId`)**:
  - Leitor PDF (`pdfjs-dist`) com carregamento página a página via servidor autenticado, zoom, marcadores e retoma automática.
  - Leitor EPUB (`epubjs`) com entrega protegida secção a secção, temas **Claro**, **Sépia** e **Escuro**, escolha de fonte (**Source Serif 4** ou **Inter**), tamanho de letra, entrelinha, margens, índice de capítulos e marcadores por posição CFI.
  - Revalidação de acesso ao abrir o leitor e ao regressar ao separador, marca de água discreta com o email do leitor e bloqueio de selecção/impressão/atalhos.
- **Garantia de 7 dias & Avaliações Verificadas**:
  - Pedido de devolução pelo cliente em `/compras` enquanto dentro do prazo de garantia de 7 dias.
  - Apenas utilizadores com acesso activo e email verificado podem publicar/editar avaliações. Ao confirmar reembolso, o acesso é revogado e a avaliação deixa de ser exibida publicamente.

---

## 2. Configuração do Firebase

1. Acede à [Consola do Firebase](https://console.firebase.google.com/) e cria um projecto (ou usa o projecto já provisionado).
2. **Authentication**:
   - Activa os fornecedores **Email/palavra-passe** e **Google**.
   - Em **Authentication → Templates → Verificação de endereço de email**, podes personalizar o assunto e corpo do email em português se pretenderes um texto próprio (a aplicação já define `auth.languageCode = 'pt'` para que o Firebase envie o modelo padrão em português).
   - Em **Authentication → Settings → Authorized domains**, adiciona o domínio da Vercel após publicar (ex.: `pagefy.vercel.app`) para que os links de verificação e o login Google funcionem em produção.
3. **Cloud Firestore**:
   - Cria a base de dados Firestore em modo de produção.
   - Publica as regras do ficheiro `firestore.rules` (ver secção 4).
4. **Firebase Storage**:
   - Activa o Storage no projecto e publica as regras do ficheiro `storage.rules`.
   - As capas ficam em `ebooks_covers/` (leitura pública) e os ficheiros PDF/EPUB ficam em `ebooks_files/` (bloqueados a leitura directa no cliente; servidos apenas pelo backend após validação).

---

## 3. Variáveis de Ambiente

Consulta `.env.example`. Configura estas variáveis localmente (`.env`) ou no painel da Vercel (**Settings → Environment Variables**):

### Variáveis públicas do cliente (`VITE_*`)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_FIRESTORE_DATABASE_ID` (usa `(default)` ou o ID da tua base Firestore)
- `VITE_ADMIN_EMAIL` (email exacto da conta administradora)

### Variáveis privadas do servidor (Vercel `/api/*` e `server.ts` — NUNCA usar prefixo `VITE_`)
Para o servidor validar acessos, ler ficheiros privados do Firebase Storage e entregar páginas PDF / secções EPUB em produção:
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL` (email da conta de serviço do Firebase Admin SDK)
- `FIREBASE_PRIVATE_KEY` (chave privada JSON da conta de serviço; manter `\n` escapados na Vercel)
- `FIREBASE_STORAGE_BUCKET` (ex.: `meu-projeto.firebasestorage.app`)

> **Nota:** Podes gerar a conta de serviço na Consola Firebase em **Definições do Projecto → Contas de serviço → Gerar nova chave privada**. Nunca coloques estes valores em código cliente.

---

## 4. Publicar Regras de Segurança (Firestore e Storage)

Com a CLI do Firebase instalada (`npm install -g firebase-tools`):

```bash
firebase login
firebase use <ID_DO_TEU_PROJETO>
firebase deploy --only firestore:rules,storage
```

Antes de abrir o site ao público, revê `firestore.rules` e `storage.rules` para confirmar que o email do administrador corresponde exactamente ao definido em `VITE_ADMIN_EMAIL`.

---

## 5. Desenvolvimento local e Deploy na Vercel

### Desenvolvimento local
```bash
npm install
npm run dev
```
O servidor Express + Vite arranca na porta `3000`, servindo tanto a interface React como as rotas protegidas `/api/reader/*`.

### Publicação na Vercel
1. Faz push do repositório para o GitHub/GitLab/Bitbucket e importa o projecto na Vercel.
2. O ficheiro `vercel.json` já encaminha todas as rotas SPA para `index.html` preservando `/api/*`:
   ```json
   {
     "rewrites": [
       { "source": "/((?!api/).*)", "destination": "/index.html" }
     ]
   }
   ```
3. Configura todas as variáveis `VITE_FIREBASE_*`, `VITE_ADMIN_EMAIL` e `FIREBASE_*` nas Environment Variables da Vercel.
4. Comando de build: `npm run build` (pasta de saída `dist`). Os ficheiros em `api/reader/*.ts` são publicados automaticamente como Serverless Functions da Vercel.

---

## 6. Alcance da Protecção de Leitura

A Pagefy reduz a partilha indevida através de várias camadas:
- **Controlo no servidor**: nenhum ficheiro PDF ou EPUB é exposto com URL público nem transferido na totalidade para o navegador. Cada pedido a `/api/reader/*` valida o token Firebase (`email_verified == true`) e verifica em tempo real se existe `entitlements/{uid}_{ebookId}` com `status == "active"`.
- **Entrega fragmentada**: o leitor PDF solicita apenas uma página de cada vez e o leitor EPUB solicita apenas os recursos/capítulos necessários para renderização.
- **Dissuasão na interface**: desactivação de selecção de texto, cópia, clique direito, impressão (`@media print` oculta o conteúdo) e atalhos comuns (`Ctrl+C`, `Ctrl+P`, `Ctrl+S`), além de **marca de água visível** com o email da conta do leitor.

**O que nenhuma plataforma web consegue impedir tecnicamente:**
- Capturas de ecrã do sistema operativo (Print Screen, telemóvel), gravações de ecrã externas ou fotografias tiradas com outro dispositivo (câmara). A marca de água serve precisamente como elemento dissuasor e rastreável nesses cenários.
