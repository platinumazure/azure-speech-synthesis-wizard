import * as p from "@clack/prompts";
import { exitWizard } from "./lib/terminal.js";
import { stepSignIn } from "./steps/01-sign-in.js";
import { stepSubscription } from "./steps/02-subscription.js";
import { stepSpeechResource } from "./steps/03-speech-resource.js";
import { stepOutput } from "./steps/04-output.js";

async function main(): Promise<void> {
  p.intro("Azure Speech Synthesis Wizard");
  p.log.message(
    "This sets up Microsoft's text-to-speech service (Azure Speech) for free and\n" +
      "gives you the two things apps ask for: a Key and a Region.\n\n" +
      "You'll need a Microsoft account. If you haven't used Azure (Microsoft's cloud\n" +
      "service) before, you'll also sign up in your browser, which asks for a phone\n" +
      "number and a credit or debit card.",
  );

  const credential = await stepSignIn();
  const subscription = await stepSubscription(credential);
  const speechResource = await stepSpeechResource(credential, subscription);
  await stepOutput(credential, subscription.subscriptionId, speechResource);
}

main()
  .then(() => exitWizard(0))
  .catch((err) => {
    p.log.error(
      "Something went wrong, so setup couldn't finish. Try running the wizard again.\n" +
        "If it keeps happening, share these details with whoever is helping you:",
    );
    p.log.message(err instanceof Error ? err.message : String(err));
    return exitWizard(1);
  });
