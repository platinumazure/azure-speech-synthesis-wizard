import type { TokenCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getSpeechAccountCredentials } from "../lib/arm.js";
import { tierLabel, type SelectedSpeechResource } from "./03-speech-resource.js";

export async function stepOutput(
  credential: TokenCredential,
  subscriptionId: string,
  selection: SelectedSpeechResource,
): Promise<void> {
  p.log.step("Step 4 of 4: Your Key and Region");

  // Fetch the keys and show the details most people don't need; Key and Region come last.
  const creds = await getSpeechAccountCredentials(
    credential,
    subscriptionId,
    selection.resourceGroupName,
    selection.account,
  );

  const sku = selection.account.sku?.name;

  p.note(
    [
      `Resource name:     ${creds.resourceName}`,
      `Resource group:    ${creds.resourceGroupName}`,
      `Subscription ID:   ${creds.subscriptionId}`,
      `Tier:              ${tierLabel(sku)}`,
      `Endpoint:          ${creds.endpoint}`,
      `Spare key:         ${creds.key2}`,
    ].join("\n"),
    "Other details (most people don't need these)",
  );

  // Tell free-tier users about the usage limits.
  if (sku === "F0") {
    p.log.info(
      "Free tier limits: about 500,000 characters of speech a month, 20 requests a\n" +
        "minute, one at a time. If you need more, you can switch to the paid tier on the\n" +
        "Azure website.",
    );
  }

  // Printed last and outside of a note box, so these are easy to find and copy.
  p.log.success("Your speech service is ready. Copy these two values into your app:");
  p.log.message(`Key:     ${creds.key1}\nRegion:  ${creds.region}`);
  p.log.warn(
    "Your Key works like a password. Don't share it or show it on stream.\n" +
      "Some apps call it a \"Subscription Key\" (it isn't the Subscription ID). If an\n" +
      "app asks for an \"Endpoint\", use the one under Other details.",
  );

  // Optionally save a copy of the credentials as JSON.
  const shouldSave = await p.confirm({
    message: "Save a backup copy on this computer, so you can look these up later?",
    initialValue: true,
  });
  if (!p.isCancel(shouldSave) && shouldSave) {
    // Resolved to a full path so the user can find it; it's in the current working directory.
    // Pretty-printed with 2-space indents.
    const path = resolve("azure-speech-credentials.json");
    await writeFile(path, JSON.stringify(creds, null, 2) + "\n", "utf8");
    p.log.warn("Saved to the file below. It contains your keys, so don't share or upload it.");
    p.log.message(path);
  }

  p.outro("All set!");
}
