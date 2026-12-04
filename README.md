# Tarefitas

Sistema de tarefas da familia, com gamificacao, para pais e criancas.

Monorepo com npm workspaces:

| Caminho               | Pacote            | Papel                                            |
| --------------------- | ----------------- | ------------------------------------------------ |
| `apps/web`            | `@tarefitas/web`  | App Next.js (App Router) dos pais e da crianca   |
| `packages/core`       | `@tarefitas/core` | Dominio e casos de uso, sem React/Next/Supabase  |
| `packages/ui`         | `@tarefitas/ui`   | Componentes compartilhados (a partir da Etapa 5) |
| `apps/mobile`         | —                 | App Flutter (Etapa 11)                           |
| `supabase/migrations` | —                 | Schema versionado (Etapa 3)                      |

## Requisitos

- Node 26 LTS via [fnm](https://github.com/Schniz/fnm) (`fnm use` le o `.nvmrc`).
- npm 11 (vem com o Node 26).

## Como rodar

```bash
fnm use
npm ci
npm run dev
```

O app sobe em `http://localhost:3000`. Rotas desta etapa:

- `/` redireciona para `/painel`
- `/painel` — area dos pais (placeholder)
- `/meu-dia` — area da crianca (placeholder)

## Scripts

| Script                    | O que faz                                                       |
| ------------------------- | --------------------------------------------------------------- |
| `npm run dev`             | Next em modo desenvolvimento                                    |
| `npm run build`           | Build de producao do Next                                       |
| `npm run lint`            | ESLint (flat config)                                            |
| `npm run format`          | Prettier com escrita                                            |
| `npm run format:check`    | Prettier em modo verificacao                                    |
| `npm run typecheck`       | `tsc --noEmit` em todos os workspaces                           |
| `npm test`                | Jest com `TZ=UTC`                                               |
| `npm run test:sp`         | Jest com `TZ=America/Sao_Paulo`                                 |
| `npm run lint:boundaries` | Prova as fronteiras do core, da UI e entre `(pais)`/`(crianca)` |
| `npm run health`          | Chama `health()` no Supabase com a chave publica                |

Rode lint, typecheck, testes e build **em sequencia**, nunca em paralelo.

## Limitacoes conhecidas

- **Timer com o aplicativo encerrado sem aviso.** O cronometro so pausa quando o
  aplicativo envia `PauseTimer` ao sair. Se o processo for encerrado sem esse
  aviso, o tempo ate a proxima retomada conta normalmente. A valvula prevista e
  o pedido de mais tempo: a crianca pede e o responsavel decide com o contexto,
  concedendo ou negando tempo extra. "Expirado" nunca e gravado; e calculado.

## Variaveis de ambiente

Copie `.env.example` para `apps/web/.env.local` (o Next le o arquivo a partir de
`apps/web`) e preencha com os valores do painel do Supabase. O script
`npm run health` tambem aceita um `.env.local` na raiz. `.env*` esta no
`.gitignore`; so o `.env.example` entra no Git.

- `NEXT_PUBLIC_SUPABASE_URL` — Project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — chave publica (`sb_publishable_...`).

A chave secreta (`sb_secret_...`) e a `service_role` **nunca** entram no cliente,
no repositorio, no CI ou em variaveis `NEXT_PUBLIC_*`.

Para os workflows do GitHub, cadastre manualmente em
**Settings -> Secrets and variables -> Actions**:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

## Licenca

MIT — veja `LICENSE`.
