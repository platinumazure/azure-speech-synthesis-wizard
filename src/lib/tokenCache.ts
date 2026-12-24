import type { AuthenticationRecord } from "@azure/identity";
import { deserializeAuthenticationRecord, serializeAuthenticationRecord, useIdentityPlugin } from "@azure/identity";
import type { ICachePlugin, TokenCacheContext } from "@azure/msal-node";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const CACHE_DIR = join(homedir(), ".azure-speech-wizard");
const CACHE_FILE = join(CACHE_DIR, "msal-token-cache.json");
const RECORD_FILE = join(CACHE_DIR, "auth-record.json");

/**
 * The official persistent-cache plugin (`@azure/identity-cache-persistence`)
 * depends on `keytar`'s native binary, which has to match the exact OS/arch
 * of the packaged executable -- fragile across our four pkg targets (see
 * README). `useIdentityPlugin`'s cache hook isn't exclusive to that package
 * though, so this registers a pure-JS file-based plugin instead: no native
 * dependency, at the cost of storing the token cache (which includes a
 * refresh token) in plaintext rather than behind OS-keychain encryption.
 */
let registered = false;
export function registerFileCachePlugin(): void {
  if (registered) {
    return;
  }
  registered = true;

  const plugin: ICachePlugin = {
    async beforeCacheAccess(context: TokenCacheContext) {
      try {
        const data = await readFile(CACHE_FILE, "utf8");
        context.tokenCache.deserialize(data);
      } catch {
        // No cache file yet -- first run, or it was deleted.
      }
    },
    async afterCacheAccess(context: TokenCacheContext) {
      if (context.cacheHasChanged) {
        await mkdir(CACHE_DIR, { recursive: true });
        await writeFile(CACHE_FILE, context.tokenCache.serialize(), { encoding: "utf8", mode: 0o600 });
      }
    },
  };

  useIdentityPlugin((context) => {
    (context as { cachePluginControl: { setPersistence: (f: () => Promise<ICachePlugin>) => void } }).cachePluginControl.setPersistence(
      async () => plugin,
    );
  });
}

export async function loadAuthenticationRecord(): Promise<AuthenticationRecord | undefined> {
  try {
    const data = await readFile(RECORD_FILE, "utf8");
    return deserializeAuthenticationRecord(data);
  } catch {
    return undefined;
  }
}

export async function saveAuthenticationRecord(record: AuthenticationRecord): Promise<void> {
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(RECORD_FILE, serializeAuthenticationRecord(record), { encoding: "utf8", mode: 0o600 });
}

/** Wipes the persisted token cache and auth record, e.g. to switch accounts. */
export async function clearCache(): Promise<void> {
  await rm(CACHE_FILE, { force: true });
  await rm(RECORD_FILE, { force: true });
}
