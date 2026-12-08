import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import type { OpenWikiCommand } from "../../agent/types.js";
import {
  getProviderApiKeyEnvKey,
  getProviderConfig,
  getProviderCredentialHint,
  getProviderLabel,
  isValidModelId,
  normalizeModelId,
  normalizeProvider,
  OPENWIKI_REASONING_EFFORT_ENV_KEY,
  type OpenWikiProvider,
} from "../../config/constants.js";
import {
  getReasoningCapability,
  isReasoningEffort,
  type ReasoningEffort,
} from "../../config/reasoning.js";
import { saveOpenWikiEnv } from "../../config/env.js";
import {
  applyRawInputValue,
  deleteAtInputCursor,
  deleteBeforeInputCursor,
  isEscapeInput,
  isRawBackspaceInput,
  moveInputCursor,
} from "../input/cursor.js";
import {
  getCurrentModelOptionIndex,
  getCurrentReasoningEffortOptionIndex,
  getCurrentProviderOptionIndex,
  getModelMenuOptions,
  getProviderMenuQuery,
  getReasoningEffortMenuOptions,
  isMenuDownInput,
  isMenuUpInput,
  moveMenuSelection,
  parseSlashInput,
  slashCommandOptions,
  syncMenuStateForInput,
} from "../input/menu.js";
import { formatSecretInputSummary } from "../input/secret.js";
import { SETUP_LIST_WINDOW_SIZE } from "../../setup/credentials/constants.js";
import {
  getListWindowStart,
  getProviderListRows,
} from "../../setup/credentials/list.js";
import type {
  ChatInputMenuState,
  ChatInputState,
  SecretInputMode,
  SlashCommandOption,
} from "../input/types.js";
import { formatCwd } from "../format.js";
import { formatRunCompletionTitle } from "../run-log/summary.js";
import { InputCursor, MenuRow, PromptBlock } from "./primitives.js";
import { CompletedRunDetails } from "./run-view.js";
import type { CompletedRun } from "./types.js";

/**
 * The scrollback of completed runs: each run's prompt, status line, and log.
 */
export function ChatHistory({ runs }: { runs: CompletedRun[] }) {
  if (runs.length === 0) {
    return null;
  }

  return (
    <Box flexDirection="column">
      {runs.map((run) => (
        <Box flexDirection="column" key={run.id} marginBottom={1}>
          {run.message ? <PromptBlock message={run.message} /> : null}
          <Text>
            <Text color="green">✓ </Text>
            <Text bold>
              {formatRunCompletionTitle(run.command, run.log, run.durationMs)}
            </Text>{" "}
            <Text color="gray">
              · {run.result.model}
              {run.reasoningEffort ? ` (effort: ${run.reasoningEffort})` : ""}
            </Text>
          </Text>
          <Box flexDirection="column" marginLeft={2} marginTop={1}>
            {run.log.length > 0 ? (
              <CompletedRunDetails command="chat" log={run.log} />
            ) : (
              <Text color="gray">No assistant output captured.</Text>
            )}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/**
 * Props for the interactive chat prompt.
 */
interface ChatInputProps {
  currentModelId: string;
  currentProvider: OpenWikiProvider;
  currentReasoningEffort: string | null;
  onClear: () => void;
  onCommandRun: (
    command: Extract<OpenWikiCommand, "init" | "update">,
    message: string | null,
  ) => void;
  onModelSelect: (
    modelId: string,
    provider?: OpenWikiProvider,
  ) => Promise<void>;
  onCredentialSaved?: (provider: OpenWikiProvider) => void;
  onReasoningEffortSelect: (
    effort: ReasoningEffort | null,
  ) => Promise<ReasoningEffortSelectionResult | void>;
  onSubmit: (message: string) => void;
}

/**
 * The effective result of changing the saved reasoning-effort preference.
 * A shell export intentionally takes precedence over the saved config, so the
 * interactive UI must explain when a saved choice will apply only in a future
 * shell where that export is absent.
 */
export type ReasoningEffortSelectionResult = {
  isShadowedByShell: boolean;
};

/**
 * The interactive follow-up prompt: handles keystrokes, the slash-command menu,
 * and masked credential entry. Secret values are never echoed; only a masked
 * length summary is shown, and keys are persisted via saveOpenWikiEnv.
 */
export function ChatInput({
  currentModelId,
  currentProvider,
  currentReasoningEffort,
  onClear,
  onCommandRun,
  onCredentialSaved,
  onModelSelect,
  onReasoningEffortSelect,
  onSubmit,
}: ChatInputProps) {
  const [inputState, setInputState] = useState<ChatInputState>({
    cursorPosition: 0,
    value: "",
  });
  const [menuState, setMenuState] = useState<ChatInputMenuState>({
    kind: "none",
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [secretInputMode, setSecretInputMode] =
    useState<SecretInputMode | null>(null);
  const input = inputState.value;
  const cursorPosition = inputState.cursorPosition;

  useEffect(() => {
    if (secretInputMode !== null) {
      return;
    }

    setMenuState((currentState) =>
      syncMenuStateForInput(
        input,
        currentState,
        currentModelId,
        currentProvider,
        currentReasoningEffort,
      ),
    );
  }, [
    currentModelId,
    currentProvider,
    currentReasoningEffort,
    input,
    secretInputMode,
  ]);

  useInput((inputValue, key) => {
    if (isSaving) {
      return;
    }

    if (secretInputMode !== null) {
      if (isEscapeInput(inputValue, key)) {
        resetInput();
        setSecretInputMode(null);
        setNotice("Credential update canceled.");
        return;
      }

      if (key.return) {
        void saveSecretInput();
        return;
      }

      if (key.backspace || isRawBackspaceInput(inputValue)) {
        setInputState(deleteBeforeInputCursor);
        return;
      }

      if (key.delete) {
        setInputState(
          inputValue.length === 0
            ? deleteBeforeInputCursor
            : deleteAtInputCursor,
        );
        return;
      }

      if (inputValue && !key.ctrl && !key.meta) {
        setError(null);
        setNotice(null);
        setInputState((state) => applyRawInputValue(state, inputValue));
      }

      return;
    }

    if (isMenuUpInput(inputValue, key) && menuState.kind !== "none") {
      setMenuState((state) =>
        moveMenuSelection(
          state,
          -1,
          currentModelId,
          currentProvider,
          getProviderMenuQuery(input),
        ),
      );
      return;
    }

    if (isMenuDownInput(inputValue, key) && menuState.kind !== "none") {
      setMenuState((state) =>
        moveMenuSelection(
          state,
          1,
          currentModelId,
          currentProvider,
          getProviderMenuQuery(input),
        ),
      );
      return;
    }

    if (key.return) {
      void submitInput();
      return;
    }

    if (isEscapeInput(inputValue, key) && menuState.kind !== "none") {
      resetInput();
      return;
    }

    if (key.leftArrow) {
      setInputState((state) => moveInputCursor(state, -1));
      return;
    }

    if (key.rightArrow) {
      setInputState((state) => moveInputCursor(state, 1));
      return;
    }

    if ((key.ctrl && inputValue === "a") || inputValue === "\u0001") {
      setInputState((state) => ({
        ...state,
        cursorPosition: 0,
      }));
      return;
    }

    if ((key.ctrl && inputValue === "e") || inputValue === "\u0005") {
      setInputState((state) => ({
        ...state,
        cursorPosition: state.value.length,
      }));
      return;
    }

    if (key.backspace || isRawBackspaceInput(inputValue)) {
      setInputState(deleteBeforeInputCursor);
      return;
    }

    if (key.delete) {
      setInputState(
        inputValue.length === 0 ? deleteBeforeInputCursor : deleteAtInputCursor,
      );
      return;
    }

    if (inputValue && !key.ctrl && !key.meta) {
      setError(null);
      setNotice(null);
      setInputState((state) => applyRawInputValue(state, inputValue));
    }
  });

  async function submitInput() {
    const message = input.trim();

    if (message.length === 0) {
      setError("Enter a follow-up message.");
      return;
    }

    if (message.startsWith("/")) {
      await submitSlashInput(message);
      return;
    }

    resetInput();
    onSubmit(message);
  }

  async function submitSlashInput(message: string) {
    if (message === "/" && menuState.kind === "commands") {
      await runSlashCommand(slashCommandOptions[menuState.selectedIndex]);
      return;
    }

    if (message === "/model" && menuState.kind === "model") {
      await selectModelMenuOption(menuState.selectedIndex);
      return;
    }

    if (message === "/effort" && menuState.kind === "effort") {
      if (
        getReasoningEffortMenuOptions(currentProvider, currentModelId)
          .length === 0
      ) {
        setError(
          `Reasoning effort is not supported for ${getProviderLabel(currentProvider)} model ${currentModelId}.`,
        );
        return;
      }
      await selectReasoningEffortMenuOption(menuState.selectedIndex);
      return;
    }

    if (message.startsWith("/provider") && menuState.kind === "provider") {
      selectProviderMenuOption(menuState.selectedIndex);
      return;
    }

    const parsedCommand = parseSlashInput(message);

    if (parsedCommand === null) {
      setError(`Unknown command: ${message}`);
      return;
    }

    await runSlashCommand(
      parsedCommand.option,
      parsedCommand.args.length > 0 ? parsedCommand.args : null,
    );
  }

  async function runSlashCommand(
    option: SlashCommandOption | undefined,
    args: string | null = null,
  ) {
    if (!option) {
      setError("Select a slash command.");
      return;
    }

    if (option.id === "model") {
      if (args && args.length > 0) {
        await saveModelSelection(args);
        return;
      }

      if (getModelMenuOptions().length === 0) {
        setError(null);
        setNotice("No provider credentials stored. Use /provider first.");
        setInputValue("/model");
        return;
      }

      setError(null);
      setNotice("Choose a model, or type /model <model-id>.");
      setInputValue("/model");
      setMenuState({
        kind: "model",
        selectedIndex: getCurrentModelOptionIndex(
          currentModelId,
          currentProvider,
        ),
      });
      return;
    }

    if (option.id === "effort") {
      if (args && args.length > 0) {
        await saveReasoningEffortSelection(args);
        return;
      }

      const effortOptions = getReasoningEffortMenuOptions(
        currentProvider,
        currentModelId,
      );
      if (effortOptions.length === 0) {
        setError(
          `Reasoning effort is not supported for ${getProviderLabel(currentProvider)} model ${currentModelId}.`,
        );
        return;
      }

      setError(null);
      setNotice("Choose a reasoning effort, or type /effort <value|default>.");
      setInputValue("/effort");
      setMenuState({
        kind: "effort",
        selectedIndex: getCurrentReasoningEffortOptionIndex(
          currentProvider,
          currentModelId,
          currentReasoningEffort,
        ),
      });
      return;
    }

    if (option.id === "provider") {
      if (args && args.length > 0) {
        const provider = normalizeProvider(args);
        if (provider === null) {
          setError("Enter a valid provider id (pick one from /provider).");
          return;
        }
        openApiKeyPrompt(provider);
        return;
      }

      setError(null);
      setNotice("Choose a provider, or type /provider <provider-id>.");
      setInputValue("/provider");
      setMenuState({
        kind: "provider",
        selectedIndex: getCurrentProviderOptionIndex(currentProvider),
      });
      return;
    }

    if (option.id === "api-key") {
      if (args && args.length > 0) {
        setError(
          "Use the masked prompt for API keys; do not pass keys inline.",
        );
        return;
      }

      openApiKeyPrompt(currentProvider);
      return;
    }

    if (option.id === "langsmith-key") {
      if (args && args.length > 0) {
        setError(
          "Use the masked prompt for LangSmith keys; do not pass keys inline.",
        );
        return;
      }

      setError(null);
      setNotice("Paste your LangSmith API key, or press Enter empty to clear.");
      setSecretInputMode({
        envKey: "LANGSMITH_API_KEY",
        kind: "langsmith-key",
        label: "LangSmith API key",
      });
      setInputState({ cursorPosition: 0, value: "" });
      setMenuState({ kind: "none" });
      return;
    }

    if (option.id === "init" || option.id === "update") {
      resetInput();
      onCommandRun(option.id, args);
      return;
    }

    if (option.id === "clear") {
      resetInput();
      onClear();
      setNotice("Started a new chat thread.");
      return;
    }

    if (option.id === "help") {
      resetInput();
      setNotice(
        "Slash commands: /provider, /model, /effort, /api-key, /langsmith-key, /init, /update, /clear, /help, /exit. Use arrows to select.",
      );
      return;
    }

    resetInput();
    onSubmit("/exit");
  }

  async function selectModelMenuOption(selectedIndex: number) {
    const option = getModelMenuOptions()[selectedIndex];

    if (!option) {
      setError("Select a model.");
      return;
    }

    if (option.kind === "custom") {
      setError(null);
      setNotice("Type a custom model ID after /model.");
      setInputValue("/model ");
      return;
    }

    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      await onModelSelect(option.modelId, option.provider);
      resetInput();
      setNotice("Choose a reasoning effort, or type /effort <value|default>.");
      setInputValue("/effort");
      setMenuState({
        kind: "effort",
        selectedIndex: getCurrentReasoningEffortOptionIndex(
          option.provider,
          option.modelId,
          currentReasoningEffort,
        ),
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to save model selection.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function selectReasoningEffortMenuOption(selectedIndex: number) {
    const option = getReasoningEffortMenuOptions(
      currentProvider,
      currentModelId,
    )[selectedIndex];

    if (!option) {
      setError("Select a reasoning effort.");
      return;
    }

    await saveReasoningEffortSelection(
      option.kind === "default" ? "default" : option.effort,
    );
  }

  async function saveModelSelection(rawModelId: string) {
    const modelId = normalizeModelId(rawModelId);

    if (!isValidModelId(modelId)) {
      setError("Enter a valid model ID.");
      return;
    }

    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      await onModelSelect(modelId);
      resetInput();
      setNotice(`Model switched to ${modelId}.`);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to save model selection.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function saveReasoningEffortSelection(rawEffort: string) {
    const normalizedEffort = rawEffort.trim().toLowerCase();
    const effort =
      normalizedEffort === "default" || normalizedEffort === "provider-default"
        ? null
        : isReasoningEffort(normalizedEffort)
          ? normalizedEffort
          : undefined;

    if (effort === undefined) {
      setError("Enter a supported effort value, or use /effort default.");
      return;
    }

    const capability = getReasoningCapability(currentProvider, currentModelId);
    if (!capability) {
      setError(
        `Reasoning effort is not supported for ${getProviderLabel(currentProvider)} model ${currentModelId}.`,
      );
      return;
    }

    if (effort !== null && !capability.values.includes(effort)) {
      setError(
        `Unsupported reasoning effort "${effort}". Available values: ${capability.values.join(", ")}.`,
      );
      return;
    }

    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      const result = await onReasoningEffortSelect(effort);
      resetInput();
      if (result?.isShadowedByShell) {
        setNotice(
          `Reasoning effort saved as ${effort ?? "provider default"}, but this session uses the shell value. Unset ${OPENWIKI_REASONING_EFFORT_ENV_KEY} to use the saved setting.`,
        );
      } else {
        setNotice(
          effort === null
            ? "Reasoning effort reset to provider default."
            : `Reasoning effort set to ${effort}.`,
        );
      }
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to save reasoning effort.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function selectProviderMenuOption(selectedIndex: number) {
    const provider = getProviderListRows(getProviderMenuQuery(input))[
      selectedIndex
    ]?.id;

    if (!provider) {
      setError("Select a provider.");
      return;
    }

    openApiKeyPrompt(provider);
  }

  function openApiKeyPrompt(provider: OpenWikiProvider) {
    const apiKeyEnvKey = getProviderApiKeyEnvKey(provider);

    if (!apiKeyEnvKey) {
      const hint = getProviderCredentialHint(provider);
      resetInput();
      setNotice(
        `${getProviderLabel(provider)} needs no API key.${hint ? ` ${hint}` : ""}`,
      );
      return;
    }

    setError(null);
    setNotice(`Paste your ${getProviderLabel(provider)} API key.`);
    setSecretInputMode({
      envKey: apiKeyEnvKey,
      kind: "api-key",
      label: `${getProviderLabel(provider)} API key`,
      provider,
    });
    setInputState({ cursorPosition: 0, value: "" });
    setMenuState({ kind: "none" });
  }

  async function saveSecretInput() {
    if (secretInputMode === null) {
      return;
    }

    const nextValue = input.trim();
    if (
      (secretInputMode.kind === "api-key" ||
        secretInputMode.kind === "base-url") &&
      nextValue.length === 0
    ) {
      setError(`${secretInputMode.envKey} is required.`);
      return;
    }

    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      if (secretInputMode.kind === "langsmith-key") {
        await saveOpenWikiEnv({
          LANGCHAIN_PROJECT: nextValue.length > 0 ? "openwiki" : "",
          LANGCHAIN_TRACING_V2: nextValue.length > 0 ? "true" : "false",
          LANGSMITH_API_KEY: nextValue,
        });
      } else {
        await saveOpenWikiEnv({
          [secretInputMode.envKey]: nextValue,
        });
      }

      const savedMode = secretInputMode;
      const savedProvider = savedMode.provider;
      const savedConfig = savedProvider
        ? getProviderConfig(savedProvider)
        : undefined;
      const baseUrlEnvKey = savedConfig?.baseUrlEnvKey;
      resetInput();
      setSecretInputMode(null);
      if (
        savedMode.kind === "api-key" &&
        savedProvider &&
        savedConfig &&
        !savedConfig.baseURL &&
        baseUrlEnvKey &&
        !process.env[baseUrlEnvKey]?.trim()
      ) {
        setNotice(`Paste the ${getProviderLabel(savedProvider)} base URL.`);
        setSecretInputMode({
          envKey: baseUrlEnvKey,
          kind: "base-url",
          label: `${getProviderLabel(savedProvider)} base URL`,
          provider: savedProvider,
        });
        setInputState({ cursorPosition: 0, value: "" });
        return;
      }
      if (savedProvider) {
        onCredentialSaved?.(savedProvider);
      }
      setNotice(`${savedMode.label} saved.`);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to save credential.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function resetInput() {
    setInputState({ cursorPosition: 0, value: "" });
    setMenuState({ kind: "none" });
    setError(null);
  }

  function setInputValue(value: string) {
    setInputState({
      cursorPosition: value.length,
      value,
    });
  }

  const beforeCursor = input.slice(0, cursorPosition);
  const afterCursor = input.slice(cursorPosition);

  return (
    <Box flexDirection="column" marginTop={1}>
      <Box borderStyle="single" borderColor="blue" paddingX={1}>
        <Text>
          <Text color="blue">{">"}</Text>{" "}
          {secretInputMode !== null ? (
            <>
              <Text color="gray">{secretInputMode.envKey}=</Text>
              <Text color="yellow">{formatSecretInputSummary(input)}</Text>
            </>
          ) : input.length > 0 ? (
            <>
              {beforeCursor}
              <InputCursor />
              {afterCursor}
            </>
          ) : (
            <>
              <InputCursor />
              <Text color="gray"> Ask a follow-up...</Text>
            </>
          )}
        </Text>
      </Box>
      <Text>
        <Text color="gray">
          {secretInputMode !== null
            ? "enter to save - esc to cancel - input is masked"
            : `enter to send - / for commands - /exit to quit - cwd ${formatCwd(
                process.cwd(),
              )}`}
        </Text>
      </Text>
      {secretInputMode !== null ? (
        <Box flexDirection="column" marginTop={1}>
          <Text color="gray">{secretInputMode.label}</Text>
          <Text>
            Saving to <Text color="cyan">{secretInputMode.envKey}</Text>
          </Text>
          {secretInputMode.kind === "langsmith-key" ? (
            <Text color="gray">Press Enter empty to clear LangSmith.</Text>
          ) : null}
        </Box>
      ) : menuState.kind !== "none" ? (
        <SlashMenu
          currentModelId={currentModelId}
          currentProvider={currentProvider}
          currentReasoningEffort={currentReasoningEffort}
          input={input}
          menuState={menuState}
        />
      ) : null}
      {notice ? <Text color="green">{notice}</Text> : null}
      {isSaving ? <Text color="gray">Saving selection...</Text> : null}
      {error ? <Text color="red">{error}</Text> : null}
    </Box>
  );
}

/**
 * The slash-command popup: renders the model, provider, or command menu with
 * the current selection highlighted.
 */
export function SlashMenu({
  currentModelId,
  currentProvider,
  currentReasoningEffort,
  input,
  menuState,
}: {
  currentModelId: string;
  currentProvider: OpenWikiProvider;
  currentReasoningEffort: string | null;
  input: string;
  menuState: Exclude<ChatInputMenuState, { kind: "none" }>;
}) {
  if (menuState.kind === "model") {
    const modelOptions = getModelMenuOptions();
    const start = getListWindowStart(
      menuState.selectedIndex,
      modelOptions.length,
      SETUP_LIST_WINDOW_SIZE,
    );

    return (
      <Box flexDirection="column" marginTop={1}>
        <Text color="gray">Models grouped by provider</Text>
        {modelOptions
          .slice(start, start + SETUP_LIST_WINDOW_SIZE)
          .map((option, offset) => (
            <MenuRow
              description={
                option.kind === "model" &&
                option.modelId === currentModelId &&
                option.provider === currentProvider
                  ? "current"
                  : option.kind === "custom"
                    ? "type /model <model-id>"
                    : option.providerLabel
              }
              isSelected={start + offset === menuState.selectedIndex}
              key={`${option.kind}-${option.label}-${option.kind === "model" ? option.provider : ""}`}
              label={option.label}
            />
          ))}
        {modelOptions.length > SETUP_LIST_WINDOW_SIZE ? (
          <Text color="gray">
            Showing {start + 1}-
            {Math.min(start + SETUP_LIST_WINDOW_SIZE, modelOptions.length)} of{" "}
            {modelOptions.length}
          </Text>
        ) : null}
        {input.startsWith("/model ") ? (
          <Text color="gray">Press enter to save the custom model ID.</Text>
        ) : (
          <Text color="gray">Use arrows, enter to select, esc to cancel.</Text>
        )}
      </Box>
    );
  }

  if (menuState.kind === "effort") {
    const effortOptions = getReasoningEffortMenuOptions(
      currentProvider,
      currentModelId,
    );

    return (
      <Box flexDirection="column" marginTop={1}>
        <Text color="gray">
          Reasoning effort for {getProviderLabel(currentProvider)}{" "}
          {currentModelId}
        </Text>
        {effortOptions.map((option, index) => (
          <MenuRow
            description={
              (option.kind === "default" && currentReasoningEffort === null) ||
              (option.kind === "effort" &&
                option.effort === currentReasoningEffort)
                ? "current"
                : option.kind === "default"
                  ? "clears the saved setting"
                  : ""
            }
            isSelected={index === menuState.selectedIndex}
            key={option.label}
            label={option.label}
          />
        ))}
        {input.startsWith("/effort ") ? (
          <Text color="gray">
            Press enter to save a value, or type /effort default.
          </Text>
        ) : (
          <Text color="gray">Use arrows, enter to select, esc to cancel.</Text>
        )}
      </Box>
    );
  }

  if (menuState.kind === "provider") {
    const query = getProviderMenuQuery(input);
    const rows = getProviderListRows(query);
    const start = getListWindowStart(
      menuState.selectedIndex,
      rows.length,
      SETUP_LIST_WINDOW_SIZE,
    );

    return (
      <Box flexDirection="column" marginTop={1}>
        <Text color="gray">
          Providers{query ? ` — filter: ${query} (${rows.length} matches)` : ""}
        </Text>
        {rows.length === 0 ? (
          <Text color="gray">
            No matches. Press Backspace to widen the filter.
          </Text>
        ) : (
          rows
            .slice(start, start + SETUP_LIST_WINDOW_SIZE)
            .map((row, offset) => (
              <MenuRow
                description=""
                isSelected={start + offset === menuState.selectedIndex}
                key={row.id}
                label={row.label}
              />
            ))
        )}
        {rows.length > SETUP_LIST_WINDOW_SIZE ? (
          <Text color="gray">
            Showing {start + 1}-
            {Math.min(start + SETUP_LIST_WINDOW_SIZE, rows.length)} of{" "}
            {rows.length}
          </Text>
        ) : null}
        <Text color="gray">
          Type to filter, arrows to move, enter to select, esc to cancel.
        </Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" marginTop={1}>
      <Text color="gray">Commands</Text>
      {slashCommandOptions.map((option, index) => (
        <MenuRow
          description={option.description}
          isSelected={index === menuState.selectedIndex}
          key={option.id}
          label={option.label}
        />
      ))}
      <Text color="gray">Use arrows, enter to select, esc to cancel.</Text>
    </Box>
  );
}
