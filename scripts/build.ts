import { build } from "esbuild";

// Bundle the app and its dependencies into a single CommonJS file, which pkg
// then turns into standalone executables (see scripts/package.ts).
await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  platform: "node",
  target: "node18",
  format: "cjs",
  outfile: "dist/bundle.cjs",
  // Shebang line so the bundle can be run directly as a command.
  banner: { js: "#!/usr/bin/env node" },
  // Swap every `import.meta.url` for the variable that the injected shim exports.
  define: { "import.meta.url": "import_meta_url" },
  inject: ["scripts/import-meta-url-shim.js"],
});

console.log("Built dist/bundle.cjs");
