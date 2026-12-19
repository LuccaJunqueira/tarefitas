/**
 * Configuracao unica do Jest para o monorepo.
 *
 * O transform usa apenas o TypeScript que ja e devDependency: nenhum
 * `ts-jest`, `babel-jest` ou `@swc/jest` novo entra so para rodar teste.
 */
/** @type {import('jest').Config} */
const config = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/apps/web/src', '<rootDir>/packages/core/src', '<rootDir>/packages/ui/src'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  transform: {
    '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/scripts/jest-ts-transformer.cjs',
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/apps/web/src/$1',
    '^@tarefitas/ui$': '<rootDir>/packages/ui/src/index.ts',
    '\\.(css)$': '<rootDir>/scripts/jest-style-mock.cjs',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  collectCoverageFrom: [
    'packages/core/src/domain/**/*.ts',
    'packages/core/src/application/**/*.ts',
    '!**/*.test.ts',
    '!**/__fixtures__.ts',
  ],
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['text', 'lcov'],
  // Piso do runbook (Stmts/Branch/Funcs/Lines). E piso, nao meta a relaxar.
  coverageThreshold: {
    global: {
      statements: 90,
      branches: 90,
      functions: 90,
      lines: 85,
    },
  },
  clearMocks: true,
};

export default config;
