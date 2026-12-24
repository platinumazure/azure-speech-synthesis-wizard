import * as p from "@clack/prompts";
import open from "open";
import { createInterface } from "node:readline";

/**
 * Waits for Enter before exiting. A double-clicked executable gets its own
 * console window, which closes with the process and would take the key (or
 * the error message) with it.
 */
export async function exitWizard(code: number): Promise<never> {
  if (process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    await new Promise<void>((resolve) => {
      rl.once("close", resolve);
      rl.once("SIGINT", resolve);
      rl.question("\nPress Enter to close...", () => resolve());
    });
    rl.close();
  }
  process.exit(code);
}

/**
 * Shows a link and offers to open it. The link is printed outside of a note
 * box so that it can still be copied cleanly if the terminal wraps it.
 */
export async function offerToOpen(url: string, question: string): Promise<boolean | symbol> {
  p.log.message(url);
  const answer = await p.confirm({ message: question, initialValue: true });
  if (answer === true) {
    await open(url);
  }
  return answer;
}
