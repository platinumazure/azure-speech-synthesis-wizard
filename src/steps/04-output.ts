import type { TokenCredential } from "@azure/identity";
import * as p from "@clack/prompts";
import { writeFile } from "node:fs/promises";
import { getSpeechAccountCredentials } from "../lib/arm.js";
import type { SelectedSpeechResource } from "./03-speech-resource.js";

export async function stepOutput(
  credential: TokenCredential,
  subscriptionId: string,
  selection: SelectedSpeechResource,
): Promise<void> {
  p.log.step("Step 4: Your Speech resource credentials");

  const creds = await getSpeechAccountCredentials(
    credential,
    subscriptionId,
    selection.resourceGroupName,
    selection.account,
  );

  const sku = selection.account.sku?.name ?? "unknown";

  p.note(
    [
      `Resource name:     ${creds.resourceName}`,
      `Resource group:    ${creds.resourceGroupName}`,
      `Subscription ID:   ${creds.subscriptionId}`,
      `SKU:               ${sku}`,
      `Region:            ${creds.region}`,
      `Endpoint:          ${creds.endpoint}`,
      `Key 1:             ${creds.key1}`,
      `Key 2:             ${creds.key2}`,
    ].join("\n"),
    "Your Speech resource is ready",
  );

  p.note(
    "Most integrations only need two values:\n" +
      `  Subscription Key:  ${creds.key1}\n` +
      `  Region:            ${creds.region}\n\n` +
      "For example, Mix It Up's Azure Speech integration asks for exactly these two fields.\n" +
      "Some integrations instead want the full endpoint URL shown above -- use whichever your\n" +
      "tool's docs ask for; they both point at the same resource.",
    "For your integration (e.g. Mix It Up)",
  );

  if (sku === "F0") {
    p.log.warn(
      "Free tier (F0) limits: 0.5M text-to-speech characters/month, 20 requests per 60 seconds,\n" +
        "1 concurrent request. These limits are fixed and can't be raised -- upgrade the resource\n" +
        "to S0 in the Azure portal if you outgrow them.",
    );
  }

  p.note(
    "You already have everything you need shown above to enter into your integration -- saving\n" +
      "a copy here is optional. It just means that if you ever need to look up the key/region\n" +
      "again later, you can open this file yourself and read the values instead of signing in\n" +
      "and running this wizard again (e.g. setting up a second tool, reinstalling Mix It Up, or\n" +
      "switching PCs). This wizard won't read the file back in or use it automatically.",
    "About saving a backup file",
  );

  const shouldSave = await p.confirm({
    message: "Save a backup copy to azure-speech-credentials.json on this computer?",
    initialValue: true,
  });
  if (!p.isCancel(shouldSave) && shouldSave) {
    const path = "azure-speech-credentials.json";
    await writeFile(path, JSON.stringify(creds, null, 2) + "\n", "utf8");
    p.log.warn(
      `Saved to ${path}. Treat this file like a password -- anyone who gets it can use your Speech\n` +
        "resource, so don't share it, email it, or upload it anywhere (including to version control).",
    );
  }

  p.outro("All set! Your Azure Speech resource is ready to use.");
}
