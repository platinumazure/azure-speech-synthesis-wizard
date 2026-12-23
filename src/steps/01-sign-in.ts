import type { TokenCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import { signIn } from "../lib/auth.js";

export async function stepSignIn(): Promise<TokenCredential> {
  p.log.step("Step 1: Sign in to Azure");
  return signIn();
}
