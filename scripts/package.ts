import { execFileSync } from "node:child_process";

const allTargets = [
  { arch: "win-x64", output: "dist/azure-speech-wizard-win-x64.exe" },
  { arch: "win-arm64", output: "dist/azure-speech-wizard-win-arm64.exe" },
  { arch: "macos-x64", output: "dist/azure-speech-wizard-macos-x64" },
  { arch: "macos-arm64", output: "dist/azure-speech-wizard-macos-arm64" },
  { arch: "linux-x64", output: "dist/azure-speech-wizard-linux-x64" },
  { arch: "linux-arm64", output: "dist/azure-speech-wizard-linux-arm64" },
];

// Optional target name, e.g. `npm run package -- win-x64`; all targets if omitted.
const requested = process.argv[2];
const targets = requested ? allTargets.filter((t) => t.arch === requested) : allTargets;
if (requested && targets.length === 0) {
  console.error(`Unknown target "${requested}". Valid: ${allTargets.map((t) => t.arch).join(", ")}`);
  process.exit(1);
}

// Run pkg once per target to wrap the bundle and a Node runtime into one executable.
for (const target of targets) {
  console.log(`Packaging ${target.arch}...`);
  execFileSync(
    "npx",
    [
      "@yao-pkg/pkg",
      "dist/bundle.cjs",
      "--config",
      "package.json",
      "--target",
      `node22-${target.arch}`,
      "--output",
      target.output,
      // The `open` package's import.meta.url shim can't compile to V8 bytecode
      // under pkg's snapshot runner (duplicate __dirname declaration) -- ship
      // it as plain source instead of failing the build.
      "--fallback-to-source",
    ],
    // Show pkg's output live. Windows needs a shell because npx is a .cmd script there.
    { stdio: "inherit", shell: process.platform === "win32" },
  );
}

console.log("Done. Executables are in dist/.");
