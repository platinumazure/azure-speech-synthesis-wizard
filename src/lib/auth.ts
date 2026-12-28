import type { TokenCredential } from "@azure/identity";
import { DeviceCodeCredential, InteractiveBrowserCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import { ARM_SCOPE, AZURE_SIGNUP_URL, ENTRA_CLIENT_ID, MICROSOFT_SIGNUP_URL } from "../config.js";
import { exitWizard, offerToOpen } from "./terminal.js";
import { clearCache, loadAuthenticationRecord, registerFileCachePlugin, saveAuthenticationRecord } from "./tokenCache.js";

// Persist tokens between runs. The "unsafe" flag opts in to unencrypted storage,
// which our file-based cache uses (see tokenCache.ts).
const CACHE_OPTIONS = { enabled: true, unsafeAllowUnencryptedStorage: true } as const;

const TENANT_ID_URL =
  "https://portal.azure.com/#view/Microsoft_AAD_IAM/ActiveDirectoryMenuBlade/~/Overview";

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Walks someone through creating a personal Microsoft account, then on to the
 * Azure sign-up they'll also need. Always exits: they run the wizard again
 * once both are done.
 */
async function guideAccountCreation(): Promise<never> {
  p.note(
    "A Microsoft account is free. To create one:\n\n" +
      "1. Open the link below.\n" +
      "2. Enter an email address you already use (Gmail is fine), or choose the\n" +
      "   option to get a new Outlook address.\n" +
      "3. Follow the prompts. You may be asked for a password, your name, your\n" +
      "   country and your birthdate.\n" +
      "4. If Microsoft emails you a code, enter it to confirm the address.\n" +
      "5. Come back to this window.",
    "Create a Microsoft account",
  );
  const opened = await offerToOpen(MICROSOFT_SIGNUP_URL, "Open the account sign-up page in your browser now?");
  if (p.isCancel(opened)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }

  const created = await p.confirm({ message: "Have you created your account?", initialValue: true });
  if (p.isCancel(created) || !created) {
    p.cancel("When you've created your account, run this wizard again.");
    return exitWizard(1);
  }

  return guideAzureSignUp();
}

/** Azure sign-up has to happen in the browser, so this always exits afterwards. */
async function guideAzureSignUp(): Promise<never> {
  p.note(
    "You need to sign up for Azure (Microsoft's cloud service) in your browser,\n" +
      "using your Microsoft account. It asks for a phone number and a credit or\n" +
      "debit card to confirm who you are.\n\n" +
      "Microsoft's free trial ends after 30 days. To keep your key working after\n" +
      "that, upgrade to \"pay-as-you-go\" on the Azure website. The free speech\n" +
      "tier this wizard uses stays free.",
    "Sign up for Azure",
  );
  const opened = await offerToOpen(AZURE_SIGNUP_URL, "Open the Azure sign-up page in your browser now?");
  if (p.isCancel(opened)) {
    p.cancel("Setup cancelled.");
  } else {
    p.cancel(
      "When you've finished signing up, run this wizard again and choose\n" +
        "\"Personal Microsoft account\".",
    );
  }
  return exitWizard(1);
}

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
    message: "Which kind of Microsoft account do you have?",
    options: [
      { value: "org", label: "Work or school account", hint: "one your job or school gave you" },
      {
        value: "personal",
        label: "Personal Microsoft account",
        hint: "one you created yourself, such as Outlook, Hotmail or Gmail",
      },
      { value: "none", label: "I don't have a Microsoft account yet", hint: "we'll help you create one" },
    ],
  });
  // Prompts return a special cancel value on Ctrl+C/Esc instead of throwing.
  if (p.isCancel(accountType)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }

  if (accountType === "org") {
    return "organizations";
  }

  if (accountType === "none") {
    return guideAccountCreation();
  }

  const hasSubscription = await p.confirm({
    message: "Have you already signed up for Azure (Microsoft's cloud service) with this account?",
    initialValue: true,
  });
  if (p.isCancel(hasSubscription)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }

  // Never signed up: there's no tenant to sign in to yet, so send them to sign-up and exit.
  if (!hasSubscription) {
    return guideAzureSignUp();
  }

  // Returning user: walk them through copying their tenant ID from the portal.
  p.note(
    "Personal Microsoft accounts need one extra step.\n\n" +
      "Sign-in 1, on the Azure website: find your \"Tenant ID\", a code that\n" +
      "identifies your own space in Azure, and paste it here. It isn't a password.\n\n" +
      "Sign-in 2, opened by this wizard: give it permission to set up the speech\n" +
      "service for you.\n\n" +
      "Use the same account both times. The wizard remembers you, so you normally\n" +
      "won't need to do this again on this computer.",
    "You'll sign in twice. This is expected.",
  );
  p.note(
    "1. Open the link below and sign in.\n" +
      "2. Find \"Tenant ID\" on the page.\n" +
      "3. Click the copy icon next to it.\n" +
      "4. Come back to this window and paste it.",
    "Sign-in 1 of 2: find your Tenant ID",
  );
  const opened = await offerToOpen(TENANT_ID_URL, "Open this page in your browser now?");
  if (p.isCancel(opened)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }
  const tenantId = await p.text({
    message: "Paste your Tenant ID",
    // Returning undefined means valid; returning a string shows it as the error.
    validate: (value) =>
      GUID_RE.test((value ?? "").trim())
        ? undefined
        : "That doesn't look like a Tenant ID. It looks like 11111111-2222-3333-4444-555555555555.",
  });
  if (p.isCancel(tenantId)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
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
      return exitWizard(1);
    }
    if (!useExisting) {
      await clearCache();
      cachedRecord = undefined;
    }
  }

  // Only ask about the account type when there's no cached sign-in to take the tenant from.
  const tenantId = cachedRecord?.tenantId ?? (await resolveTenantId());

  // First attempt: browser sign-in, redirecting back to a temporary local server.
  const interactive = new InteractiveBrowserCredential({
    clientId: ENTRA_CLIENT_ID,
    redirectUri: "http://localhost",
    tenantId,
    tokenCachePersistenceOptions: CACHE_OPTIONS,
    authenticationRecord: cachedRecord,
  });

  if (!cachedRecord) {
    p.note(
      "Your browser will open. Sign in, then choose Accept to let this wizard set up\n" +
        "the speech service for you.\n\n" +
        "You may see an \"unverified\" publisher warning. That's expected, because this\n" +
        "wizard hasn't gone through Microsoft's publisher check." +
        (tenantId === "organizations"
          ? "\n\nIf it says an administrator must approve, ask your IT team."
          : ""),
      tenantId === "organizations" ? "Sign in and give permission" : "Sign-in 2 of 2: give permission",
    );
  }

  // enableCae declares the "cp1" client capability up front, so Azure AD can
  // fold any Continuous Access Evaluation step-up requirement into this one
  // token request instead of issuing a token and then challenging for cp1 in
  // a second interactive round (the extra browser popup seen without this).
  const spinner = p.spinner();
  spinner.start(cachedRecord ? `Signing in as ${cachedRecord.username}` : "Waiting for you to sign in using your browser");
  try {
    // authenticate() signs in and returns the account record; getToken() then
    // confirms that an ARM token can be obtained before we report success.
    const record = await interactive.authenticate(ARM_SCOPE, { enableCae: true });
    await interactive.getToken(ARM_SCOPE, { enableCae: true });
    spinner.stop("Signed in.");
    if (record) {
      await saveAuthenticationRecord(record);
    }
    return interactive;
  } catch {
    spinner.stop("Your browser didn't finish signing in. Try this instead.");
  }

  // Fallback: the user enters a short code in a browser on any device.
  const deviceCode = new DeviceCodeCredential({
    clientId: ENTRA_CLIENT_ID,
    tenantId,
    tokenCachePersistenceOptions: CACHE_OPTIONS,
    authenticationRecord: cachedRecord,
    userPromptCallback: (info) => {
      p.log.info("Open this page on any device, then enter the code shown below it:");
      p.log.message(`${info.verificationUri}\nCode: ${info.userCode}`);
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
