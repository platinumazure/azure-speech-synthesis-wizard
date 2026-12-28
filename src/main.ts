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
      "Prerequisites:\n\n" +
      "• A Microsoft account (we can help if you don't have one)\n" +
      "• An Azure account (Azure is Microsoft's cloud service). If you don't have one,\n" +
      "  you'll sign up in your browser, which asks for:\n" +
      "    - A phone number\n" +
      "    - A credit or debit card. This is required even though this wizard uses the\n" +
      "      free tier. You won't be charged for the free tier. Microsoft uses the card\n" +
      "      to confirm who you are, and may place a small temporary hold on it.",
  );

  // Run the four wizard steps in order, each feeding its result to the next.
  const credential = await stepSignIn();
  const subscription = await stepSubscription(credential);
  const speechResource = await stepSpeechResource(credential, subscription);
  await stepOutput(credential, subscription.subscriptionId, speechResource);
}

// Every path ends in exitWizard so the window stays open until the user has read it.
// Uncaught errors are shown as a message rather than a stack trace.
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
