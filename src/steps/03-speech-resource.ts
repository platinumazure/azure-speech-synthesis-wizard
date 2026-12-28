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
import { exitWizard } from "../lib/terminal.js";

export interface SelectedSpeechResource {
  account: Account;
  resourceGroupName: string;
}

// Sentinel menu value meaning "create one" instead of picking an existing item.
const CREATE_NEW = "__create_new__";

export function tierLabel(sku: string | undefined): string {
  if (sku === "F0") return "free tier";
  if (sku === "S0") return "paid tier";
  return sku ?? "unknown tier";
}

export async function stepSpeechResource(
  credential: TokenCredential,
  subscription: SubscriptionInfo,
): Promise<SelectedSpeechResource> {
  p.log.step("Step 3 of 4: Set up your speech service");
  p.log.message("Azure calls this a \"Speech resource\". It's what your Key belongs to.");

  const existing = await listSpeechAccounts(credential, subscription.subscriptionId);

  // Offer to reuse an existing Speech resource before creating another.
  if (existing.length > 0) {
    const choice = await p.select({
      message: "You already have a speech service. Use it, or create a new one?",
      options: [
        ...existing.map((a) => ({
          value: a.id ?? a.name ?? "",
          label: `${a.name} (${tierLabel(a.sku?.name)}, ${a.location})`,
        })),
        { value: CREATE_NEW, label: "Create a new speech service" },
      ],
    });
    if (p.isCancel(choice)) {
      p.cancel("Setup cancelled.");
      return exitWizard(1);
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
  // Gather the region, resource group and name for the new resource.
  const regionChoice = await p.select({
    message: "Which region (server location) is closest to you?",
    options: F0_SPEECH_REGIONS.map((r) => ({ value: r.id, label: r.label, hint: r.id })),
  });
  if (p.isCancel(regionChoice)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }
  let region = regionChoice;

  const resourceGroupName = await chooseOrCreateResourceGroup(credential, subscription.subscriptionId, region);

  // Start on the free tier; only changes if the user opts into paid S0 below.
  let skuName: "F0" | "S0" = "F0";
  const defaultAccountName = `speech-services-f0-${region}`;
  const accountNameInput = await p.text({
    message: "Name your speech service (press Enter to keep the suggested name)",
    defaultValue: defaultAccountName,
    placeholder: defaultAccountName,
  });
  if (p.isCancel(accountNameInput)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }
  const accountName = accountNameInput || defaultAccountName;

  // The subscription must be registered for Cognitive Services before creation can work.
  const providerSpinner = p.spinner();
  providerSpinner.start("Getting your account ready for speech (this can take a minute)");
  await ensureResourceProviderRegistered(credential, subscription.subscriptionId, "Microsoft.CognitiveServices");
  providerSpinner.stop("Your account is ready.");

  // Try to create the resource, retrying with a new tier or region if the free
  // tier is unavailable. Success returns; cancelling or other errors exit.
  for (;;) {
    const spinner = p.spinner();
    spinner.start(`Creating "${accountName}" (${tierLabel(skuName)}) in ${region}`);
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
          `Azure wouldn't create a free speech service in "${region}". This usually means you\n` +
            "already have one there (only one is allowed per region).",
        );
        p.log.message(`Details from Azure: ${message}`);
        const action = await p.select({
          message: "What would you like to do?",
          options: [
            { value: "region", label: "Try the free tier in a different region" },
            { value: "s0", label: `Use the paid tier in ${region} (you will be charged)` },
            { value: "abort", label: "Cancel setup" },
          ],
        });
        if (p.isCancel(action) || action === "abort") {
          p.cancel("Setup cancelled.");
          return exitWizard(1);
        }
        if (action === "s0") {
          skuName = "S0";
          continue;
        }
        // Offer every region except the one that just failed. The resource group
        // chosen earlier is kept, even if it's in a different region.
        const newRegion = await p.select({
          message: "Which region (server location) is closest to you?",
          options: F0_SPEECH_REGIONS.filter((r) => r.id !== region).map((r) => ({
            value: r.id,
            label: r.label,
            hint: r.id,
          })),
        });
        if (p.isCancel(newRegion)) {
          p.cancel("Setup cancelled.");
          return exitWizard(1);
        }
        region = newRegion;
        continue;
      }

      p.log.error("Azure couldn't create your speech service. Try running the wizard again.");
      p.log.message(`Details from Azure: ${message}`);
      return exitWizard(1);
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
    message: "Azure sorts services into folders called \"resource groups\". Which one should this go in?",
    options: [
      ...groups.map((g) => ({ value: g.name ?? "", label: `${g.name} (${g.location})` })),
      { value: CREATE_NEW, label: "Create a new one (choose this if unsure)" },
    ],
  });
  if (p.isCancel(choice)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }
  if (choice !== CREATE_NEW) {
    return choice;
  }

  // `defaultValue` is used if the user just presses Enter; `placeholder` only displays it.
  const nameInput = await p.text({
    message: "Name the folder (press Enter to keep the suggested name)",
    defaultValue: defaultName,
    placeholder: defaultName,
  });
  if (p.isCancel(nameInput)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }
  const name = nameInput || defaultName;

  const spinner = p.spinner();
  spinner.start(`Creating folder "${name}"`);
  await createResourceGroup(credential, subscriptionId, name, region);
  spinner.stop(`Created folder "${name}".`);
  return name;
}
