import type { TokenCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import open from "open";
import { hasAnySubscriptionHistory, listSubscriptions, type SubscriptionInfo } from "../lib/arm.js";
import { AZURE_SIGNUP_URL, SUBSCRIPTION_MANAGEMENT_URL } from "../config.js";

const POLL_INTERVAL_MS = 10_000;
const CREATE_NEW = "__create_new__";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function stepSubscription(credential: TokenCredential): Promise<SubscriptionInfo> {
  p.log.step("Step 2: Choose an Azure subscription");

  let subscriptions = await listSubscriptions(credential);

  if (subscriptions.length === 0) {
    const returningAccount = await hasAnySubscriptionHistory(credential);
    const targetUrl = returningAccount ? SUBSCRIPTION_MANAGEMENT_URL : AZURE_SIGNUP_URL;

    p.log.warn("No active Azure subscription found on your account.");
    if (returningAccount) {
      p.note(
        "Your account has used Azure before, but doesn't currently have an active (enabled)\n" +
          "subscription -- e.g. a previous one was canceled. This opens the subscriptions\n" +
          "management page, where you can add a new one.",
        "One manual step required",
      );
    } else {
      p.note(
        "Azure requires a browser sign-up (with identity/payment verification) to create your\n" +
          "first subscription -- this can't be automated. A free account gets you the F0 tier\n" +
          "used by this wizard at no cost.",
        "One manual step required",
      );
    }
    const proceed = await p.confirm({
      message: `Open ${targetUrl} in your browser now?`,
      initialValue: true,
    });
    if (p.isCancel(proceed) || !proceed) {
      p.cancel("Setup cancelled. Re-run the wizard once you have a subscription.");
      process.exit(1);
    }
    await open(targetUrl);

    const spinner = p.spinner();
    spinner.start("Waiting for your subscription to appear (this checks automatically every 10s)");
    let elapsed = 0;
    while (subscriptions.length === 0) {
      await sleep(POLL_INTERVAL_MS);
      elapsed += POLL_INTERVAL_MS;
      spinner.message(
        `Still waiting (${Math.round(elapsed / 1000)}s) -- finish signing up in your browser. Press Ctrl+C to stop.`,
      );
      subscriptions = await listSubscriptions(credential);
    }
    spinner.stop("Subscription detected!");
  }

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
    process.exit(1);
  }

  if (choice === CREATE_NEW) {
    p.note(
      "Azure doesn't offer an API for creating an additional subscription on an individual\n" +
        "(pay-as-you-go) account -- it has to be done in the browser, same as the original\n" +
        "sign-up. This opens the subscriptions management page, where you can add a new one.",
      "One manual step required",
    );
    const proceed = await p.confirm({
      message: `Open ${SUBSCRIPTION_MANAGEMENT_URL} in your browser now?`,
      initialValue: true,
    });
    if (!p.isCancel(proceed) && proceed) {
      await open(SUBSCRIPTION_MANAGEMENT_URL);
    }
    p.cancel("Once you've created the new subscription, re-run this wizard to use it.");
    process.exit(1);
  }

  return subscriptions.find((s) => s.subscriptionId === choice)!;
}
