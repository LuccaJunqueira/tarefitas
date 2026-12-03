import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import tseslint from 'typescript-eslint';

const coreBoundaryPatterns = [
  {
    group: ['react', 'react-dom', 'react/*', 'next', 'next/*', '@supabase/*'],
    message: 'O core nao pode depender de React, Next ou Supabase.',
  },
  {
    group: ['@tarefitas/ui', '@tarefitas/web', '../../apps/*', '../../../apps/*'],
    message: 'O core nao pode importar pacotes de UI nem apps.',
  },
  {
    group: ['**/infrastructure/**', '../infrastructure/*', '../../infrastructure/*'],
    message: 'O core nao pode importar infraestrutura.',
  },
];

const domainBoundaryPatterns = [
  {
    group: ['**/application/**', '../application/*', '../../application/*'],
    message: 'O domain nao pode importar a application.',
  },
];

export default defineConfig([
  ...nextVitals,
  ...tseslint.configs.recommended,
  globalIgnores([
    '**/node_modules/**',
    '**/.next/**',
    '**/coverage/**',
    '**/dist/**',
    '**/build/**',
    'next-env.d.ts',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // App Router nao tem `pages/`: os <a> do 404 nao apontam para paginas do Pages Router.
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
  {
    // O transform do Jest precisa ser CJS: o rule nao se aplica a este arquivo.
    files: ['scripts/jest-ts-transformer.cjs'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    files: ['packages/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: coreBoundaryPatterns }],
    },
  },
  {
    // O domain e o nucleo puro: nada de application, infraestrutura ou framework.
    files: ['packages/core/src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [...coreBoundaryPatterns, ...domainBoundaryPatterns] },
      ],
    },
  },
  {
    files: ['packages/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@tarefitas/web', '../../apps/*', '../../../apps/*'],
              message: 'UI compartilhada nao pode importar apps.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/src/app/(pais)/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/(crianca)/**', '@/app/(crianca)/**'],
              message: 'A area dos pais nao pode importar a area da crianca.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/src/app/(crianca)/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/(pais)/**', '@/app/(pais)/**'],
              message: 'A area da crianca nao pode importar a area dos pais.',
            },
          ],
        },
      ],
    },
  },
]);
