import { build } from "esbuild";

await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  platform: "node",
  target: "node18",
  format: "cjs",
  outfile: "dist/bundle.cjs",
  banner: { js: "#!/usr/bin/env node" },
  define: { "import.meta.url": "import_meta_url" },
  inject: ["scripts/import-meta-url-shim.js"],
});

console.log("Built dist/bundle.cjs");
