import * as p from "@clack/prompts";
import { stepSignIn } from "./steps/01-sign-in.js";
import { stepSubscription } from "./steps/02-subscription.js";
import { stepSpeechResource } from "./steps/03-speech-resource.js";
import { stepOutput } from "./steps/04-output.js";

async function main(): Promise<void> {
  p.intro("Azure Speech Synthesis Wizard");
  p.log.message(
    "This sets up a free (F0) Azure Speech resource and gives you the key/region any\n" +
      "text-to-speech integration needs -- no prior Azure experience required.",
  );

  const credential = await stepSignIn();
  const subscription = await stepSubscription(credential);
  const speechResource = await stepSpeechResource(credential, subscription);
  await stepOutput(credential, subscription.subscriptionId, speechResource);
}

main().catch((err) => {
  p.log.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
