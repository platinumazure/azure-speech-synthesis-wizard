# Azure Speech Synthesis Wizard

This wizard sets up Microsoft's text-to-speech service (Azure Speech) on the free
tier and gives you the two things apps such as Mix It Up ask for: a **Key** and a
**Region**. You don't need any Azure experience or extra tools.

## Before you start

You'll need:

- **A Microsoft account.** If you don't have one, the wizard helps you create it.
- **An Azure account.** Azure is Microsoft's cloud service. Signing up asks for a
  phone number and a credit or debit card, even for the free tier. Microsoft uses
  the card to confirm who you are and may place a small temporary hold on it.

::: warning Azure's free trial ends after 30 days
To keep your key working after that, upgrade to "pay-as-you-go" on the Azure
website. The free speech tier stays free.
:::

## Download and run

Download the file for your computer from the
[releases page](https://github.com/platinumazure/azure-speech-synthesis-wizard/releases).

| Your computer | File |
| --- | --- |
| Windows (x64) | `azure-speech-wizard-win-x64.exe` |
| Windows (Arm64) | `azure-speech-wizard-win-arm64.exe` |
| Mac with Apple silicon (Arm64) | `azure-speech-wizard-macos-arm64` |
| Mac with an Intel processor (x64) | `azure-speech-wizard-macos-x64` |
| Linux (x64) | `azure-speech-wizard-linux-x64` |
| Linux (Arm64) | `azure-speech-wizard-linux-arm64` |

The downloads aren't signed by a verified publisher, so your computer may warn you.

- **Windows:** double-click the file. If you see "Windows protected your PC",
  choose **More info**, then **Run anyway**.
- **Mac:** in Terminal, go to the folder with the file, then run
  `chmod +x azure-speech-wizard-macos-arm64` followed by
  `./azure-speech-wizard-macos-arm64`. If macOS blocks it, open **System
  Settings > Privacy & Security** and choose **Open Anyway**. On an Intel Mac,
  use `macos-x64` in place of `macos-arm64`.
- **Linux:** in a terminal, run `chmod +x azure-speech-wizard-linux-x64`, then
  `./azure-speech-wizard-linux-x64`. On Arm64, use `linux-arm64` in place of
  `linux-x64`.

## What the wizard does

Use the arrow keys to choose an option and press Enter to confirm it.

1. **Sign in.** Your browser opens so you can sign in and give the wizard
   permission to set up the service. An "unverified" publisher warning is expected.
2. **Choose a subscription.** In Azure, a subscription is the account services are
   billed under. It doesn't mean you're paying a monthly fee.
3. **Set up your speech service.** Use one you already have, or create one. Pick
   the region closest to you. If unsure about other questions, keep the suggestion.
4. **Get your Key and Region.** Copy both into your app.

### Signing in with a personal account

If you use a personal account (such as Outlook, Hotmail or Gmail), you'll sign in
twice. First, the wizard asks for your **Tenant ID**, which you copy from the Azure
website. It identifies your space in Azure and isn't a password. Then your browser
opens again so you can give the wizard permission.

### Work or school accounts

If you're told an administrator must approve the wizard, ask your IT team.

## Keep your key safe

Your Key works like a password. Don't share it or show it on stream.

The wizard can save a backup copy to `azure-speech-credentials.json`. That file
contains your keys, so don't share or upload it.

The wizard also remembers your sign-in in a folder named `.azure-speech-wizard` in
your home folder. It isn't encrypted, so treat it like a password file. Delete it
to sign out, for example on a shared computer.

## Free tier limits

- About 500,000 characters of speech a month
- 20 requests a minute
- One request at a time
- One free speech service per region in each subscription

If you need more, you can switch to the paid tier on the Azure website.

## Getting help

If something goes wrong, run the wizard again. If it keeps happening,
[open an issue](https://github.com/platinumazure/azure-speech-synthesis-wizard/issues)
with the error details. Never include your Key.
