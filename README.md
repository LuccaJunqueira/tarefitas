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

## Seguranca (Etapa 4 - resumo)

- Convites (responsavel/crianca) sao tokens aleatorios de alta entropia; so o hash SHA-256 e persistido. O token vai no fragmento `#t=` (nao em query/path) e a pagina limpa o fragmento antes de chamadas de rede; rotas de convite respondem com `Referrer-Policy: no-referrer`.
- PIN da crianca: derivado com PBKDF2 (600k iteracoes, salt aleatorio) no servidor/Edge; so salt/hash/iteracoes vao ao banco. Login por Edge com resposta generica (sem oraculo), bloqueio progressivo (5 falhas=15min, 10=1h) fail-closed e tempo de resposta aproximado nos caminhos curtos.
- Autorizacao por papel em `app_metadata.role` (fonte: banco/trigger). `proxy.ts` usa `getClaims()` para gate/redirect e refresh de cookie; dado sensivel confirma usuario server-side (`getUser()`/RPC). Rotas de pai e crianca nao se cruzam.
- `service_role`/segredos ficam fora do cliente, do bundle e do repo (busca no build: nenhuma `service_role`; `sb_secret_` aparece apenas como literal de deteccao de prefixo da lib, nao valor). RLS + RPCs SECURITY DEFINER com `search_path` fixo e grants minimos.
- Inatividade: encerramento no cliente apos 2h sem interacao (sessao limpa + redirect). Limitacao conhecida: vale com app/aba aberto e nao protege contra adulteracao do cliente; nao encerra tarefa com timer em andamento (pendencia Etapa 7). Revogacao de acesso invalida refresh; access token ja emitido pode valer ate exp (~1h) ? limitacao registrada.
- Modelo de ameacas curto: vazamento de token (fragmento+no-referrer+hash no banco), oraculo de convite/login (respostas genericas), bruteforce de PIN (PBKDF2+bloqueio), escalada de papel (claim vem do banco/trigger, nao do cliente), vazamento de segredo (sem service_role no bundle/CI).

Para os workflows do GitHub, cadastre manualmente em
**Settings -> Secrets and variables -> Actions**:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

## Licenca

MIT — veja `LICENSE`.
