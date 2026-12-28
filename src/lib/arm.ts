import type { TokenCredential } from "@azure/identity";
import { SubscriptionClient } from "@azure/arm-subscriptions";
import { ResourceManagementClient, type ResourceGroup } from "@azure/arm-resources";
import { CognitiveServicesManagementClient, type Account } from "@azure/arm-cognitiveservices";

export interface SubscriptionInfo {
  id: string;
  subscriptionId: string;
  displayName: string;
}

/**
 * Lists subscriptions visible in the signed-in user's home tenant. Covers
 * the common case (personal/trial accounts live in a single tenant);
 * cross-tenant enumeration is intentionally out of scope for this wizard.
 *
 * Canceling a subscription in the portal doesn't remove it from this list --
 * it stays with state "Disabled"/"Deleted" instead. Only "Enabled" ones are
 * usable for creating resources, so the rest are filtered out here rather
 * than offered as a choice that would fail later.
 */
export async function listSubscriptions(credential: TokenCredential): Promise<SubscriptionInfo[]> {
  const client = new SubscriptionClient(credential);
  const results: SubscriptionInfo[] = [];
  // The SDK returns a paged async iterator; `for await` walks through every page.
  for await (const sub of client.subscriptions.list()) {
    if (sub.subscriptionId && sub.displayName && sub.state === "Enabled") {
      results.push({
        id: sub.id ?? sub.subscriptionId,
        subscriptionId: sub.subscriptionId,
        displayName: sub.displayName,
      });
    }
  }
  return results;
}

export async function listResourceGroups(
  credential: TokenCredential,
  subscriptionId: string,
): Promise<ResourceGroup[]> {
  const client = new ResourceManagementClient(credential, subscriptionId);
  const results: ResourceGroup[] = [];
  for await (const rg of client.resourceGroups.list()) {
    results.push(rg);
  }
  return results;
}

/**
 * True if the account has ever had a subscription of any state (including
 * disabled/canceled ones) -- i.e. it's already completed Azure's one-time
 * identity/payment verification before. Used to tell a returning account
 * that it needs to *add* a subscription from "Create a new subscription" instead of
 * sending it through the free-signup flow meant for brand-new accounts
 * (which may not even grant anything if its free credits are already used).
 */
export async function hasAnySubscriptionHistory(credential: TokenCredential): Promise<boolean> {
  const client = new SubscriptionClient(credential);
  for await (const sub of client.subscriptions.list()) {
    if (sub.subscriptionId) {
      return true;
    }
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Azure requires each resource provider namespace (e.g. Microsoft.CognitiveServices)
 * to be explicitly registered on a subscription before it can create resources of
 * that type. The portal auto-registers common providers silently on first use, but
 * a subscription that's never been touched outside the portal -- like a freshly
 * auto-provisioned "Azure subscription 1" -- won't have it registered yet, and the
 * ARM SDK doesn't register providers on your behalf. This mirrors what the portal
 * does implicitly: kick off registration and wait for it to complete.
 */
export async function ensureResourceProviderRegistered(
  credential: TokenCredential,
  subscriptionId: string,
  namespace: string,
): Promise<void> {
  const client = new ResourceManagementClient(credential, subscriptionId);
  const existing = await client.providers.get(namespace);
  if (existing.registrationState === "Registered") {
    return;
  }

  // Request registration, then poll every 2s, up to 30 times (about a minute).
  await client.providers.register(namespace);
  for (let attempt = 0; attempt < 30; attempt++) {
    const provider = await client.providers.get(namespace);
    if (provider.registrationState === "Registered") {
      return;
    }
    await sleep(2_000);
  }
  throw new Error(`Azure is still getting your account ready (${namespace}). Wait a few minutes, then run the wizard again.`);
}

export async function createResourceGroup(
  credential: TokenCredential,
  subscriptionId: string,
  name: string,
  location: string,
): Promise<ResourceGroup> {
  const client = new ResourceManagementClient(credential, subscriptionId);
  // A resource group's location is required, even though it's only a container.
  return client.resourceGroups.createOrUpdate(name, { location });
}

export async function listSpeechAccounts(
  credential: TokenCredential,
  subscriptionId: string,
): Promise<Account[]> {
  const client = new CognitiveServicesManagementClient(credential, subscriptionId);
  const results: Account[] = [];
  for await (const account of client.accounts.list()) {
    if (account.kind === "SpeechServices") {
      results.push(account);
    }
  }
  return results;
}

export interface CreateSpeechAccountOptions {
  subscriptionId: string;
  resourceGroupName: string;
  accountName: string;
  location: string;
  skuName: "F0" | "S0";
}

export async function createSpeechAccount(
  credential: TokenCredential,
  options: CreateSpeechAccountOptions,
): Promise<Account> {
  const client = new CognitiveServicesManagementClient(credential, options.subscriptionId);
  // Describe the resource: a Speech service on the chosen pricing tier (SKU),
  // with no extra properties and no managed identity.
  const params: Account = {
    kind: "SpeechServices",
    sku: { name: options.skuName },
    location: options.location,
    properties: {},
    identity: { type: "None" },
  };
  // Starts the long-running creation and resolves only once Azure has finished it.
  return client.accounts.beginCreateAndWait(options.resourceGroupName, options.accountName, params);
}

export interface SpeechAccountCredentials {
  key1: string;
  key2: string;
  endpoint: string;
  region: string;
  resourceName: string;
  resourceGroupName: string;
  subscriptionId: string;
}

export async function getSpeechAccountCredentials(
  credential: TokenCredential,
  subscriptionId: string,
  resourceGroupName: string,
  account: Account,
): Promise<SpeechAccountCredentials> {
  const client = new CognitiveServicesManagementClient(credential, subscriptionId);
  // Keys need their own API call; endpoint and region are already on the account object.
  const accountName = requireName(account);
  const keys = await client.accounts.listKeys(resourceGroupName, accountName);
  if (!keys.key1 || !keys.key2) {
    throw new Error(`Azure did not return keys for Speech resource "${accountName}".`);
  }
  if (!account.properties?.endpoint || !account.location) {
    throw new Error(`Azure did not return an endpoint/region for Speech resource "${accountName}".`);
  }
  return {
    key1: keys.key1,
    key2: keys.key2,
    endpoint: account.properties.endpoint,
    region: account.location,
    resourceName: accountName,
    resourceGroupName,
    subscriptionId,
  };
}

function requireName(account: Account): string {
  if (!account.name) {
    throw new Error("Speech resource is missing a name.");
  }
  return account.name;
}

/** Resource group name is embedded in the account's ARM resource ID. */
export function resourceGroupFromAccountId(account: Account): string {
  // IDs look like /subscriptions/<id>/resourceGroups/<group>/providers/...
  const match = account.id?.match(/\/resourceGroups\/([^/]+)\//i);
  if (!match) {
    throw new Error(`Could not determine resource group for resource "${account.name ?? "unknown"}".`);
  }
  return match[1]!;
}
