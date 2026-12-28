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

## Como rodar localmente

O Supabase local roda em Docker, independente do projeto de nuvem (sem credenciais nem project ref remotos).
Pre-requisitos: Docker Desktop aberto; Node da versao do `.nvmrc` (`fnm use`); `npm ci` na raiz.

```powershell
node .\node_modules\supabase\dist\supabase.js start --exclude realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,logflare,vector,supavisor
node .\node_modules\supabase\dist\supabase.js db reset --no-seed
node .\node_modules\supabase\dist\supabase.js test db
node .\node_modules\supabase\dist\supabase.js status
```

Essa lista de exclusoes (CLI 3.4.0) mantem Postgres, GoTrue, Kong, PostgREST e Edge Runtime; no CI, onde só o pgTAP roda, excluem-se tambem `gotrue,postgrest,kong,edge-runtime`.
Com os valores locais mostrados por `status`, crie `apps/web/.env.local` (nunca versionado) usando apenas os nomes `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

```powershell
npm run dev
```

Os gates rodam **em sequencia**, nunca em paralelo: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
Ao encerrar: `node .\node_modules\supabase\dist\supabase.js stop` (**sem** `--no-backup`, para preservar os volumes).

Limitacoes honestas: o stack consome RAM; as Edge Functions locais ja retornaram `503` por runtime ausente e o smoke pos-`0020` nao foi revalidado; o caminho principal de avaliacao e a nuvem.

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

## Acessibilidade (Etapa 9 - escopo local)

- Preferencias (fonte 100-150%, contraste, tema, fonte com mais espaco, modo simples, movimento e sons) ficam no banco por pessoa e sao aplicadas no servidor no `<html>` (sem flash). `system` segue o aparelho por media query (`prefers-color-scheme` / `prefers-contrast` / `prefers-reduced-motion`).
- Quem edita o que: responsavel edita as proprias e as dos filhos e o padrao da familia; crianca edita apenas tema, som (se o responsavel permitiu) e modo calmo. Regras e allowlist validadas no core e nas RPCs (RLS + `SECURITY DEFINER`), nao so na UI.
- Modo simples e estrutural (uma coisa por vez) nas telas principais; sons suaves so tocam depois de gesto e com permissao, sempre com alternativa visual.
- Limitacoes reais (honestas): auditoria WCAG 2.2 AA automatica manual (sem `jest-axe`/dependencia nova nesta etapa) e cobertura de leitor de tela limitada ao ambiente local; contraste das 4 combinacoes de tema validado por script (`npm run typecheck`), mas zoom/reflow/`forced-colors` precisam de conferência manual no navegador. Cookie espelho guarda so ajustes (nao identidade).

## Limitacoes conhecidas

- **Keepalive e pausa do plano gratuito.** O keepalive usa uma sonda de leitura real (`health_db()`), mas a pausa do Supabase Free por inatividade continua possivel.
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
