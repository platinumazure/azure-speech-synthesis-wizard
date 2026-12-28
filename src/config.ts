/**
 * Entra ID app registration used for sign-in. Multi-tenant public client,
 * "Accounts in any organizational directory and personal Microsoft accounts",
 * with "Allow public client flows" enabled and a loopback redirect URI
 * (http://localhost) for interactive auth, plus device-code as a fallback.
 * See the project README for the one-time registration steps.
 */
export const ENTRA_CLIENT_ID = process.env.AZURE_SPEECH_WIZARD_CLIENT_ID ?? "b7293866-6319-4ec6-bb27-2c268c35da16";

// Permission requested at sign-in: call Azure Resource Manager (ARM) as the user.
export const ARM_SCOPE = "https://management.azure.com/user_impersonation";

export const MICROSOFT_SIGNUP_URL = "https://signup.live.com";

export const AZURE_SIGNUP_URL = "https://azure.microsoft.com/free";

export const SUBSCRIPTION_MANAGEMENT_URL = "https://portal.azure.com/#view/Microsoft_Azure_Billing/SubscriptionsBlade";

export const APP_NAME = "Azure Speech Synthesis Wizard";
