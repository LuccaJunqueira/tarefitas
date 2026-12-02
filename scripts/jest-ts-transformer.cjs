'use strict';

/**
 * Transform minimo de TypeScript para o Jest, sem dependencia nova.
 *
 * `transpileModule` nao checa tipos (quem checa e o `npm run typecheck`): aqui
 * so precisamos que o teste rode.
 */
const ts = require('typescript');

/** @type {import('@jest/transform').Transformer} */
module.exports = {
  process(sourceText, sourcePath) {
    const { outputText } = ts.transpileModule(sourceText, {
      fileName: sourcePath,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        isolatedModules: true,
        sourceMap: true,
      },
    });

    return { code: outputText };
  },
};
