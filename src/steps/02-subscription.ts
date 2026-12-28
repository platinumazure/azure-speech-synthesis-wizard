import type { TokenCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import { hasAnySubscriptionHistory, listSubscriptions, type SubscriptionInfo } from "../lib/arm.js";
import { AZURE_SIGNUP_URL, SUBSCRIPTION_MANAGEMENT_URL } from "../config.js";
import { exitWizard, offerToOpen } from "../lib/terminal.js";

const POLL_INTERVAL_MS = 10_000;
// Sentinel menu value that can't collide with a real subscription ID.
const CREATE_NEW = "__create_new__";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function stepSubscription(credential: TokenCredential): Promise<SubscriptionInfo> {
  p.log.step("Step 2 of 4: Choose an Azure subscription");
  p.log.message(
    "In Azure, a \"subscription\" is the account your services are billed under.\n" +
      "It doesn't mean you're paying a monthly fee.",
  );

  let subscriptions = await listSubscriptions(credential);

  // No usable subscription: send the user to the right portal page, then wait for one.
  if (subscriptions.length === 0) {
    const returningAccount = await hasAnySubscriptionHistory(credential);
    const targetUrl = returningAccount ? SUBSCRIPTION_MANAGEMENT_URL : AZURE_SIGNUP_URL;

    p.log.warn("Your account doesn't have an active Azure subscription.");
    if (returningAccount) {
      p.note(
        "You've used Azure before, but no subscription is active right now. On the page\n" +
          "below, upgrade your old one to \"pay-as-you-go\" (for example, if a free trial\n" +
          "ended) or add a new one.",
        "One step to do in your browser",
      );
    } else {
      p.note(
        "Sign up in your browser. It asks for a phone number and a credit or debit card\n" +
          "to confirm who you are.\n\n" +
          "Microsoft's free trial ends after 30 days. To keep your key working after\n" +
          "that, upgrade to \"pay-as-you-go\" on the Azure website. The free speech\n" +
          "tier this wizard uses stays free.",
        "One step to do in your browser",
      );
    }
    // Ask before opening the browser; declining ends the wizard.
    const opened = await offerToOpen(targetUrl, "Open this page in your browser now?");
    if (opened !== true) {
      p.cancel("Setup cancelled. Run this wizard again once you have a subscription.");
      return exitWizard(1);
    }

    const spinner = p.spinner();
    spinner.start("Waiting for your subscription (checks every 10 seconds)");
    let elapsed = 0;
    // No timeout: keep polling until a subscription shows up or the user presses Ctrl+C.
    while (subscriptions.length === 0) {
      await sleep(POLL_INTERVAL_MS);
      elapsed += POLL_INTERVAL_MS;
      spinner.message(
        `Still waiting (${Math.round(elapsed / 1000)}s). Finish in your browser, or press Ctrl+C to stop.`,
      );
      subscriptions = await listSubscriptions(credential);
    }
    spinner.stop("Found your subscription!");
  }

  // Let the user pick a subscription, or choose to create another one.
  const choice = await p.select({
    message: "Which Azure subscription should this wizard use?",
    options: [
      ...subscriptions.map((s) => ({
        value: s.subscriptionId,
        label: s.displayName,
        hint: s.subscriptionId,
      })),
      { value: CREATE_NEW, label: "Create a new subscription" },
    ],
  });
  if (p.isCancel(choice)) {
    p.cancel("Setup cancelled.");
    return exitWizard(1);
  }

  // Creating another subscription is manual, so open the portal and exit.
  if (choice === CREATE_NEW) {
    p.note(
      "This has to be done on the Azure website. Add the subscription on the page\n" +
        "below, then run this wizard again.",
      "One step to do in your browser",
    );
    await offerToOpen(SUBSCRIPTION_MANAGEMENT_URL, "Open this page in your browser now?");
    p.cancel("Run this wizard again once you've added the subscription.");
    return exitWizard(1);
  }

  return subscriptions.find((s) => s.subscriptionId === choice)!;
}
