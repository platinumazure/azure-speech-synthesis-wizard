import type { TokenCredential } from "@azure/identity";
import { DeviceCodeCredential, InteractiveBrowserCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import open from "open";
import { ARM_SCOPE, AZURE_SIGNUP_URL, ENTRA_CLIENT_ID } from "../config.js";
import { clearCache, loadAuthenticationRecord, registerFileCachePlugin, saveAuthenticationRecord } from "./tokenCache.js";

const CACHE_OPTIONS = { enabled: true, unsafeAllowUnencryptedStorage: true } as const;

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Azure Resource Manager can't resolve an arbitrary personal (Microsoft)
 * account to a tenant through the generic "common"/"organizations"/
 * "consumers" aliases -- it needs the real tenant GUID of the account's own
 * default directory (auto-created when they first sign up for Azure), or it
 * rejects the sign-in with "You can't sign in here with a personal account."
 * Work/school accounts don't have this problem since they're natively
 * members of their own org tenant, resolvable via "organizations".
 *
 * There's no way to discover this automatically for a third-party app:
 * Azure CLI bootstraps personal accounts through Microsoft's own first-party
 * "Microsoft Services" system tenant, but that only works because Azure CLI's
 * client ID is pre-provisioned as a service principal inside that
 * Microsoft-owned tenant -- a third-party app registration (like this
 * wizard's) has no presence there and gets rejected with "the account needs
 * to be added as an external user in the tenant first." So we just ask.
 */
async function resolveTenantId(): Promise<string> {
  const accountType = await p.select({
    message: "What kind of Microsoft account are you signing in with?",
    options: [
      { value: "org", label: "Work or school account", hint: "issued by your employer/school" },
      {
        value: "personal",
        label: "Personal Microsoft account",
        hint: "Outlook.com, Hotmail, or any email you used to sign up for Azure yourself",
      },
    ],
  });
  if (p.isCancel(accountType)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }

  if (accountType === "org") {
    return "organizations";
  }

  const hasSubscription = await p.confirm({
    message: "Have you already signed up for Azure with this account before?",
    initialValue: true,
  });
  if (p.isCancel(hasSubscription)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }

  if (!hasSubscription) {
    p.note(
      "Personal Microsoft accounts need to complete Azure's one-time browser sign-up\n" +
        "(identity/payment verification -- this can't be automated) before this wizard can\n" +
        "sign you in. A free account gets you the F0 tier used by this wizard at no cost.",
      "One manual step required first",
    );
    const proceed = await p.confirm({
      message: `Open ${AZURE_SIGNUP_URL} in your browser now?`,
      initialValue: true,
    });
    if (!p.isCancel(proceed) && proceed) {
      await open(AZURE_SIGNUP_URL);
    }
    p.cancel("Once you've finished signing up, re-run this wizard to continue.");
    process.exit(1);
  }

  p.note(
    "Open https://portal.azure.com/#view/Microsoft_AAD_IAM/ActiveDirectoryMenuBlade/~/Overview,\n" +
      "then copy the 'Tenant ID' shown there (a GUID like 11111111-2222-3333-4444-555555555555).\n" +
      "This is a one-time lookup -- it's the directory Azure auto-created for you when you signed up.",
    "We need your Azure tenant ID",
  );
  const tenantId = await p.text({
    message: "Paste your Tenant ID",
    validate: (value) => (GUID_RE.test(value.trim()) ? undefined : "That doesn't look like a Tenant ID (expected a GUID)"),
  });
  if (p.isCancel(tenantId)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }
  return tenantId.trim();
}

/**
 * Acquires an ARM-scoped credential, preferring an automatic browser popup
 * and falling back to device-code when the loopback flow can't complete
 * (headless/remote sessions, browser launch failures, etc).
 *
 * The MSAL token cache (including the refresh token) is persisted to a
 * plaintext file under the user's home directory via a custom cache plugin
 * (see tokenCache.ts) -- this is what lets a *second* run reuse the first
 * run's sign-in silently, with no browser interaction and no re-bridging of
 * a personal account into its tenant. A small, non-secret "authentication
 * record" (which account/tenant to look up in that cache) is persisted
 * alongside it, so later runs don't even need to ask account-type questions
 * again.
 */
export async function signIn(): Promise<TokenCredential> {
  registerFileCachePlugin();

  // authenticate() tries the persisted cache silently first when given a
  // matching authenticationRecord, and only falls back to an interactive
  // popup if the cached refresh token is missing/expired/revoked -- so a
  // cached record both skips re-asking the account-type questions below
  // *and* skips the browser round trip entirely on a successful cache hit.
  let cachedRecord = await loadAuthenticationRecord();
  if (cachedRecord) {
    const useExisting = await p.confirm({
      message: `Continue signed in as ${cachedRecord.username}?`,
      initialValue: true,
    });
    if (p.isCancel(useExisting)) {
      p.cancel("Setup cancelled.");
      process.exit(1);
    }
    if (!useExisting) {
      await clearCache();
      cachedRecord = undefined;
    }
  }

  const tenantId = cachedRecord?.tenantId ?? (await resolveTenantId());

  const interactive = new InteractiveBrowserCredential({
    clientId: ENTRA_CLIENT_ID,
    redirectUri: "http://localhost",
    tenantId,
    tokenCachePersistenceOptions: CACHE_OPTIONS,
    authenticationRecord: cachedRecord,
  });

  // enableCae declares the "cp1" client capability up front, so Azure AD can
  // fold any Continuous Access Evaluation step-up requirement into this one
  // token request instead of issuing a token and then challenging for cp1 in
  // a second interactive round (the extra browser popup seen without this).
  const spinner = p.spinner();
  spinner.start(cachedRecord ? `Signing in as ${cachedRecord.username}` : "Opening your browser to sign in to Azure");
  try {
    const record = await interactive.authenticate(ARM_SCOPE, { enableCae: true });
    await interactive.getToken(ARM_SCOPE, { enableCae: true });
    spinner.stop("Signed in.");
    if (record) {
      await saveAuthenticationRecord(record);
    }
    return interactive;
  } catch {
    spinner.stop("Couldn't complete browser sign-in, falling back to device code.");
  }

  const deviceCode = new DeviceCodeCredential({
    clientId: ENTRA_CLIENT_ID,
    tenantId,
    tokenCachePersistenceOptions: CACHE_OPTIONS,
    authenticationRecord: cachedRecord,
    userPromptCallback: (info) => {
      p.log.info(`To sign in, open ${info.verificationUri} and enter the code: ${info.userCode}`);
    },
  });

  const record = await deviceCode.authenticate(ARM_SCOPE, { enableCae: true });
  await deviceCode.getToken(ARM_SCOPE, { enableCae: true });
  p.log.success("Signed in.");
  if (record) {
    await saveAuthenticationRecord(record);
  }
  return deviceCode;
}
