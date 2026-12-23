# Azure Speech Synthesis Wizard

A cross-platform setup wizard that provisions a free-tier (F0) Azure Speech
Services resource and hands you the key/region any text-to-speech
integration needs — no prior Azure experience, and no Azure CLI install,
required.

## Usage

Run the packaged executable for your OS (see Releases), or from source:

```sh
npm install
npm run dev
```

The wizard will:

1. Sign you into Azure (browser popup, falling back to a device code if the
   browser flow doesn't work).
2. Detect or help you create an Azure subscription.
3. Detect or help you create a Speech Services resource on the free F0 tier.
4. Print the key, region, and endpoint — and optionally save them to
   `azure-speech-credentials.json` (keep this file private; it contains
   secrets).

Each run re-authenticates — credentials are only held in memory for the
duration of the run, not cached to disk.

## Building from source

```sh
npm install
npm run typecheck
npm run build      # bundles src/ into dist/bundle.cjs with esbuild
npm run package     # also packages standalone OS executables with @yao-pkg/pkg
```

`npm run package` accepts an optional target filter, e.g.:

```sh
npx tsx scripts/package.ts win-x64
```

Valid targets: `win-x64`, `macos-x64`, `macos-arm64`, `linux-x64`.

## One-time setup: registering the Entra ID app

The wizard authenticates using its own Entra ID (Azure AD) app registration
rather than reusing Azure CLI's client ID — Microsoft advises against
third-party tools reusing first-party client IDs, since it's a known
phishing vector. If you're building/distributing this wizard yourself, you
need to register your own app once:

1. In the Azure portal: **Entra ID → App registrations → New registration**.
2. Supported account types: **Accounts in any organizational directory and
   personal Microsoft accounts**.
3. **Authentication → Add a platform → Mobile and desktop applications**,
   redirect URI `http://localhost` (used by `InteractiveBrowserCredential`'s
   loopback listener).
4. **Authentication → Advanced settings → Allow public client flows → Yes**
   (required for the device-code fallback).
5. **API permissions → Add a permission → Azure Service Management →
   user_impersonation** (delegated).
6. Copy the **Application (client) ID** and set it as the
   `AZURE_SPEECH_WIZARD_CLIENT_ID` environment variable at build time, or
   edit the placeholder in `src/config.ts` directly.

Users will see an "unverified publisher" notice on first consent — this is
cosmetic, since the app won't go through Microsoft's publisher verification
program.

## Project structure

```
src/
  main.ts                 entry point, orchestrates steps in order
  steps/                  wizard steps (sign-in, subscription, speech resource, output)
  lib/
    auth.ts                credential creation (interactive -> device-code fallback)
    arm.ts                 thin wrappers around the ARM SDK clients
    regions.ts              curated F0-eligible region list
  config.ts                 baked-in Entra app Client ID
scripts/
  build.ts                 esbuild bundle -> single CJS file
  package.ts               @yao-pkg/pkg invocation per target triple
  import-meta-url-shim.js   esbuild import.meta.url workaround for CJS bundling
```

## Free-tier (F0) limits

Azure allows one F0 Speech resource per subscription per region, with fixed
quotas: 0.5M TTS characters/month, 20 requests/60s, 1 concurrent request.
The wizard will tell you if an F0 resource already exists in a region and
offer to pick a different region or use the paid S0 tier instead.
