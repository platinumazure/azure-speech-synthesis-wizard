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
      "You'll need a Microsoft account (we can help if you don't have one). If you\n" +
      "haven't used Azure (Microsoft's cloud service) before, you'll also sign up in\n" +
      "your browser, which asks for a phone number and a credit or debit card.\n\n" +
      "A card is required even though this wizard uses the free tier. You won't be\n" +
      "charged for the free tier. Microsoft uses the card to confirm who you are, and\n" +
      "may place a small temporary hold on it.",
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
