import type { TokenCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import type { Account } from "@azure/arm-cognitiveservices";
import {
  createResourceGroup,
  createSpeechAccount,
  ensureResourceProviderRegistered,
  listResourceGroups,
  listSpeechAccounts,
  resourceGroupFromAccountId,
  type SubscriptionInfo,
} from "../lib/arm.js";
import { F0_SPEECH_REGIONS } from "../lib/regions.js";

export interface SelectedSpeechResource {
  account: Account;
  resourceGroupName: string;
}

const CREATE_NEW = "__create_new__";

export async function stepSpeechResource(
  credential: TokenCredential,
  subscription: SubscriptionInfo,
): Promise<SelectedSpeechResource> {
  p.log.step("Step 3: Choose or create a Speech resource");

  const existing = await listSpeechAccounts(credential, subscription.subscriptionId);

  if (existing.length > 0) {
    const choice = await p.select({
      message: "Found existing Speech resource(s) in this subscription. Use one, or create a new one?",
      options: [
        ...existing.map((a) => ({
          value: a.id ?? a.name ?? "",
          label: `${a.name} (${a.sku?.name ?? "unknown sku"}, ${a.location})`,
        })),
        { value: CREATE_NEW, label: "Create a new Speech resource" },
      ],
    });
    if (p.isCancel(choice)) {
      p.cancel("Setup cancelled.");
      process.exit(1);
    }
    if (choice !== CREATE_NEW) {
      const account = existing.find((a) => (a.id ?? a.name) === choice)!;
      return { account, resourceGroupName: resourceGroupFromAccountId(account) };
    }
  }

  return createNewSpeechResource(credential, subscription);
}

async function createNewSpeechResource(
  credential: TokenCredential,
  subscription: SubscriptionInfo,
): Promise<SelectedSpeechResource> {
  const regionChoice = await p.select({
    message: "Which Azure region should host your Speech resource?",
    options: F0_SPEECH_REGIONS.map((r) => ({ value: r.id, label: r.label, hint: r.id })),
  });
  if (p.isCancel(regionChoice)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }
  let region = regionChoice;

  const resourceGroupName = await chooseOrCreateResourceGroup(credential, subscription.subscriptionId, region);

  let skuName: "F0" | "S0" = "F0";
  const defaultAccountName = `speech-services-f0-${region}`;
  const accountNameInput = await p.text({
    message: "Name for the Speech resource",
    defaultValue: defaultAccountName,
    placeholder: defaultAccountName,
  });
  if (p.isCancel(accountNameInput)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }
  const accountName = accountNameInput || defaultAccountName;

  const providerSpinner = p.spinner();
  providerSpinner.start("Checking Microsoft.CognitiveServices is registered on this subscription");
  await ensureResourceProviderRegistered(credential, subscription.subscriptionId, "Microsoft.CognitiveServices");
  providerSpinner.stop("Microsoft.CognitiveServices is registered.");

  for (;;) {
    const spinner = p.spinner();
    spinner.start(`Creating Speech resource "${accountName}" (${skuName}) in ${region}`);
    try {
      const account = await createSpeechAccount(credential, {
        subscriptionId: subscription.subscriptionId,
        resourceGroupName,
        accountName,
        location: region,
        skuName,
      });
      spinner.stop(`Created "${accountName}".`);
      return { account, resourceGroupName };
    } catch (err) {
      spinner.stop("Creation failed.");
      const message = err instanceof Error ? err.message : String(err);

      if (skuName === "F0" && /free|f0/i.test(message)) {
        p.log.warn(
          `Azure allows only one free (F0) Speech resource per subscription per region, and one\n` +
            `already exists in "${region}". Azure says: ${message}`,
        );
        const action = await p.select({
          message: "How would you like to proceed?",
          options: [
            { value: "region", label: "Pick a different region for the free tier" },
            { value: "s0", label: `Use the paid S0 tier in ${region} instead (not free)` },
            { value: "abort", label: "Cancel setup" },
          ],
        });
        if (p.isCancel(action) || action === "abort") {
          p.cancel("Setup cancelled.");
          process.exit(1);
        }
        if (action === "s0") {
          skuName = "S0";
          continue;
        }
        const newRegion = await p.select({
          message: "Which Azure region should host your Speech resource?",
          options: F0_SPEECH_REGIONS.filter((r) => r.id !== region).map((r) => ({
            value: r.id,
            label: r.label,
            hint: r.id,
          })),
        });
        if (p.isCancel(newRegion)) {
          p.cancel("Setup cancelled.");
          process.exit(1);
        }
        region = newRegion;
        continue;
      }

      p.log.error(`Azure rejected the request: ${message}`);
      process.exit(1);
    }
  }
}

async function chooseOrCreateResourceGroup(
  credential: TokenCredential,
  subscriptionId: string,
  region: string,
): Promise<string> {
  const groups = await listResourceGroups(credential, subscriptionId);
  const defaultName = `speech-services-f0-${region}`;

  const choice = await p.select({
    message: "Which resource group should this Speech resource live in?",
    options: [
      ...groups.map((g) => ({ value: g.name ?? "", label: `${g.name} (${g.location})` })),
      { value: CREATE_NEW, label: `Create a new resource group (default: ${defaultName})` },
    ],
  });
  if (p.isCancel(choice)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }
  if (choice !== CREATE_NEW) {
    return choice;
  }

  const nameInput = await p.text({
    message: "Name for the new resource group",
    defaultValue: defaultName,
    placeholder: defaultName,
  });
  if (p.isCancel(nameInput)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }
  const name = nameInput || defaultName;

  const spinner = p.spinner();
  spinner.start(`Creating resource group "${name}"`);
  await createResourceGroup(credential, subscriptionId, name, region);
  spinner.stop(`Created resource group "${name}".`);
  return name;
}
