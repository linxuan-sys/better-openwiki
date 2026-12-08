import {
  getProviderApiKeyEnvKey,
  providerRequiresApiKey,
  type OpenWikiProvider,
} from "../../config/constants.js";
import { openWikiEnvPath } from "../../config/env.js";
import type { AuthProviderId } from "../../auth/types.js";
import { isCredentialConfigured } from "./steps.js";

export function getCredentialSetupDetail(provider: OpenWikiProvider): string {
  if (!providerRequiresApiKey(provider)) {
    return "no API key required";
  }

  const apiKeyEnvKey = getProviderApiKeyEnvKey(provider);

  return isCredentialConfigured(provider)
    ? "available from environment"
    : `save ${apiKeyEnvKey} to ${openWikiEnvPath}`;
}

export function getOAuthAuthorizationStatusText({
  authProvider,
  copiedToClipboard,
}: {
  authProvider?: AuthProviderId;
  copiedToClipboard: boolean;
}): string {
  if (copiedToClipboard) {
    return "Full URL copied to clipboard. Use the link above if your terminal supports it.";
  }

  const authCommand = authProvider
    ? `openwiki auth ${authProvider}`
    : "openwiki auth <provider>";

  return `Use the terminal link above. If it is not clickable, cancel and run ${authCommand} in a plain terminal.`;
}

export function formatSecretInputDisplay(value: string): string {
  // Empty renders as nothing (just the cursor); dots for the entered length,
  // matching the non-secret inputs rather than printing a literal "empty".
  return "•".repeat(value.length);
}

export function formatTerminalHyperlink(url: string, label: string): string {
  return `\u001B]8;;${url}\u0007${label}\u001B]8;;\u0007`;
}

export function getSingleLineInputDisplayValue(
  value: string,
  maxLength: number,
): string {
  if (maxLength <= 0) {
    return "";
  }

  if (value.length <= maxLength) {
    return value;
  }

  if (maxLength <= 3) {
    return value.slice(-maxLength);
  }

  return `...${value.slice(-(maxLength - 3))}`;
}
