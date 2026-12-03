import { ESLint } from 'eslint';

/**
 * Prova, com o MESMO `eslint.config.mjs` do projeto, que as fronteiras
 * realmente barram import indevido.
 *
 * Cada probe e um texto solto associado a um caminho real de arquivo: o ESLint
 * resolve a configuracao pela rota, exatamente como faria no arquivo de
 * verdade. Nenhum arquivo invalido fica no disco.
 */
const probes = [
  {
    name: 'core nao importa React',
    filePath: 'packages/core/src/__probe__/react.ts',
    code: "import { useState } from 'react';\n\nexport const value = useState;\n",
  },
  {
    name: 'core nao importa Next',
    filePath: 'packages/core/src/__probe__/next.ts',
    code: "import Link from 'next/link';\n\nexport const value = Link;\n",
  },
  {
    name: 'core nao importa Supabase',
    filePath: 'packages/core/src/__probe__/supabase.ts',
    code: "import { createClient } from '@supabase/supabase-js';\n\nexport const value = createClient;\n",
  },
  {
    name: 'core nao importa a UI',
    filePath: 'packages/core/src/__probe__/ui.ts',
    code: "import { SITE_NAME } from '@tarefitas/ui';\n\nexport const value = SITE_NAME;\n",
  },
  {
    name: 'core nao importa o app web',
    filePath: 'packages/core/src/__probe__/web.ts',
    code: "import { APP_NAME } from '@tarefitas/web';\n\nexport const value = APP_NAME;\n",
  },
  {
    name: 'domain nao importa application',
    filePath: 'packages/core/src/domain/__probe__/application.ts',
    code: "import { createApplication } from '../../application/index.js';\n\nexport const value = createApplication;\n",
  },
  {
    name: 'domain nao importa infraestrutura',
    filePath: 'packages/core/src/domain/__probe__/infrastructure.ts',
    code: "import { db } from '../../infrastructure/db.js';\n\nexport const value = db;\n",
  },
  {
    name: 'application nao importa infraestrutura',
    filePath: 'packages/core/src/application/__probe__/infrastructure.ts',
    code: "import { db } from '../../infrastructure/db.js';\n\nexport const value = db;\n",
  },
  {
    name: 'UI nao importa o app web',
    filePath: 'packages/ui/src/__probe__/web.ts',
    code: "import { APP_NAME } from '@tarefitas/web';\n\nexport const value = APP_NAME;\n",
  },
  {
    name: '(pais) nao importa (crianca)',
    filePath: 'apps/web/src/app/(pais)/__probe__/crianca.ts',
    code: "import Page from '@/app/(crianca)/meu-dia/page';\n\nexport const value = Page;\n",
  },
  {
    name: '(crianca) nao importa (pais)',
    filePath: 'apps/web/src/app/(crianca)/__probe__/pais.ts',
    code: "import Page from '@/app/(pais)/painel/page';\n\nexport const value = Page;\n",
  },
];

const positive = {
  name: 'codigo valido passa',
  filePath: 'apps/web/src/app/(pais)/painel/__probe_ok__.ts',
  code: "import { PARENT_HOME_PATH } from '@/shared/routes';\n\nexport const value = PARENT_HOME_PATH;\n",
};

const eslint = new ESLint();
const failures = [];

function summarize(result) {
  return result.messages
    .filter((message) => message.severity === 2)
    .map((message) => `${message.ruleId ?? 'parse'} (${message.line}:${message.column})`)
    .join(', ');
}

for (const probe of probes) {
  const [result] = await eslint.lintText(probe.code, {
    filePath: probe.filePath,
    warnIgnored: false,
  });

  const blocked = result.messages.some(
    (message) => message.severity === 2 && message.ruleId === 'no-restricted-imports',
  );

  console.log(`${blocked ? 'PASS' : 'FALHOU'}  ${probe.name}`);

  if (!blocked) {
    failures.push(`${probe.name}: ${summarize(result) || 'nenhum erro reportado'}`);
  }
}

{
  const [result] = await eslint.lintText(positive.code, {
    filePath: positive.filePath,
    warnIgnored: false,
  });
  const errors = result.messages.filter((message) => message.severity === 2);

  console.log(`${errors.length === 0 ? 'PASS' : 'FALHOU'}  ${positive.name}`);

  if (errors.length > 0) {
    failures.push(`${positive.name}: ${summarize(result)}`);
  }
}

if (failures.length > 0) {
  console.error('\nFronteiras nao bloqueadas como esperado:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('\nTodas as fronteiras bloqueiam como esperado.');
