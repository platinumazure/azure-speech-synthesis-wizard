// esbuild can't bundle `import.meta.url` into CJS output -- it becomes {}.url
// (undefined), which crashes any dependency that calls fileURLToPath(import.meta.url)
// unconditionally (e.g. the `open` package resolving its own directory). This shim
// is injected in place of every `import.meta.url` reference (see scripts/build.ts)
// and provides a real file:// URL instead, per esbuild's documented workaround:
// https://esbuild.github.io/content-types/#import-meta
export const import_meta_url = require("url").pathToFileURL(__filename).href;
