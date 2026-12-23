import type { TokenCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import open from "open";
import { listSubscriptions, type SubscriptionInfo } from "../lib/arm.js";
import { AZURE_SIGNUP_URL } from "../config.js";

const POLL_INTERVAL_MS = 10_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function stepSubscription(credential: TokenCredential): Promise<SubscriptionInfo> {
  p.log.step("Step 2: Choose an Azure subscription");

  let subscriptions = await listSubscriptions(credential);

  if (subscriptions.length === 0) {
    p.log.warn("No Azure subscription found on your account yet.");
    p.note(
      "Azure requires a browser sign-up (with identity/payment verification) to create your\n" +
        "first subscription -- this can't be automated. A free account gets you the F0 tier\n" +
        "used by this wizard at no cost.",
      "One manual step required",
    );
    const proceed = await p.confirm({
      message: `Open ${AZURE_SIGNUP_URL} in your browser now?`,
      initialValue: true,
    });
    if (p.isCancel(proceed) || !proceed) {
      p.cancel("Setup cancelled. Re-run the wizard once you have a subscription.");
      process.exit(1);
    }
    await open(AZURE_SIGNUP_URL);

    const spinner = p.spinner();
    spinner.start("Waiting for your new subscription to appear (this checks automatically every 10s)");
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

  if (subscriptions.length === 1) {
    const only = subscriptions[0]!;
    p.log.info(`Using subscription "${only.displayName}".`);
    return only;
  }

  const choice = await p.select({
    message: "Multiple subscriptions found -- which one should this wizard use?",
    options: subscriptions.map((s) => ({
      value: s.subscriptionId,
      label: s.displayName,
      hint: s.subscriptionId,
    })),
  });
  if (p.isCancel(choice)) {
    p.cancel("Setup cancelled.");
    process.exit(1);
  }
  return subscriptions.find((s) => s.subscriptionId === choice)!;
}
