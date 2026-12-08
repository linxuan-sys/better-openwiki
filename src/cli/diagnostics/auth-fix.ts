import {
  getProviderApiKeyEnvKey,
  type OpenWikiProvider,
} from "../../config/constants.js";
import { getShellEnvValue } from "../../config/env.js";
import { openWikiEnvDisplayPath } from "../../config/openwiki-home.js";
import { isAuthError } from "../../platform/diagnostics.js";

/**
 * What the "How to fix" panel needs after an auth failure. Key names only, no
 * secret values: {@link AuthFix.keyFromShell} reflects only whether the failing
 * provider's API key was sourced from a shell export (which shadows saved
 * config), so the panel can tell the user to unset it.
 */
export interface AuthFix {
  /**
   * The env var that holds the failing provider's API key (e.g.
   * `ANTHROPIC_API_KEY`), or undefined when the provider has no key var.
   */
  apiKeyEnvKey: string | undefined;

  /**
   * True when {@link AuthFix.apiKeyEnvKey} is set from the shell environment
   * rather than saved config; a shell export shadows the saved `.env`, so the
   * fix is to unset it.
   */
  keyFromShell: boolean;

  /**
   * The provider whose credentials were rejected.
   */
  provider: OpenWikiProvider;
}

/**
 * The auth "how to fix" context for a failure, or undefined when it does not
 * look like an auth error. Names the failing provider's API key env var and
 * flags whether it came from the shell (a shell export shadows saved config, so
 * the fix is to unset it). Existence check only, never reads the value.
 */
export function getAuthFix(
  error: unknown,
  message: string,
  provider: OpenWikiProvider,
): AuthFix | undefined {
  if (!isAuthError(error, message)) {
    return undefined;
  }

  const apiKeyEnvKey = getProviderApiKeyEnvKey(provider);

  return {
    apiKeyEnvKey,
    keyFromShell:
      apiKeyEnvKey !== undefined &&
      getShellEnvValue(apiKeyEnvKey) !== undefined,
    provider,
  };
}

/**
 * The ordered, human-readable remediation steps for an {@link AuthFix}:
 * "unset the shadowing shell export" when relevant plus the re-enter-your-key
 * fallback.
 */
export function getAuthFixSteps(authFix: AuthFix): string[] {
  const steps: string[] = [];

  if (authFix.keyFromShell && authFix.apiKeyEnvKey) {
    steps.push(
      `${authFix.apiKeyEnvKey} came from your shell, not ${openWikiEnvDisplayPath}. ` +
        `Unset it (unset ${authFix.apiKeyEnvKey}) or fix it, then retry.`,
    );
  }

  steps.push(
    `Re-enter your key: re-run openwiki --init, or edit ${openWikiEnvDisplayPath}.`,
  );

  return steps;
}
