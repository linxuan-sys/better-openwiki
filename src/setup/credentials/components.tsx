import type React from "react";
import { Box, Text } from "ink";
import { openWikiEnvDisplayPath } from "../../config/openwiki-home.js";
import {
  DEFAULT_PROVIDER,
  getDefaultModelId,
  getProviderApiKeyEnvKey,
  getProviderBaseUrlEnvKey,
  getProviderLabel,
  OPENWIKI_MODEL_ID_ENV_KEY,
  type OpenWikiProvider,
} from "../../config/constants.js";
import type { AuthProviderId } from "../../auth/types.js";
import type { OpenWikiRunMode } from "../../cli/commands.js";
import { validateCronExpression } from "../../scheduling/schedules.js";
import type { OpenWikiOnboardingConfig } from "../onboarding.js";
import {
  getApiKeyFieldLabel,
  getConfigModeName,
  getConnectedSourceCount,
  getCronFields,
  getFinalOptionLabel,
  getLangsmithRegionLabel,
  type ReasoningEffortSelectionOption,
  getProviderArticle,
  getSourceDescriptionPrompt,
  getSourceInstanceCount,
  getSourceInstances,
  getSourceMenuLabel,
  isCodeMode,
} from "./steps.js";
import {
  formatSecretInputDisplay,
  formatTerminalHyperlink,
  getOAuthAuthorizationStatusText,
  getSingleLineInputDisplayValue,
} from "./format.js";
import {
  CODE_REPO_OPTIONS,
  CRON_FIELD_LABELS,
  CRON_MODE_OPTIONS,
  FINAL_OPTIONS,
  LANGSMITH_REGION_OPTIONS,
  ONBOARDING_TEMPLATES,
  POWER_MODE_OPTIONS,
  RUN_MODE_OPTIONS,
  SETUP_LIST_WINDOW_SIZE,
  SOURCE_CONTINUE_OPTIONS,
  STEP_COLOR,
  STEP_GLYPH,
} from "./constants.js";
import {
  getListWindowStart,
  getModelListRows,
  getProviderListRows,
  type SetupListRow,
} from "./list.js";
import type {
  LangsmithWorkspaceDraft,
  PromptStep,
  SetupStepState,
  SourceSetupOption,
  SourceSetupState,
} from "./types.js";

export function Prompt({
  codeRepoPathInput,
  codeRepoRoot,
  codeRepoSelectionIndex,
  cronFieldSelectionIndex,
  cronModeSelectionIndex,
  finalSelectionIndex,
  input,
  inputDisplayWidth,
  isCustomModelInput,
  langsmithDraft,
  langsmithRegionSelectionIndex,
  langsmithWorkspaceSelectionIndex,
  langsmithWorkspaces,
  modelSelectionIndex,
  reasoningEffortOptions = [],
  reasoningEffortSelectionIndex = 0,
  onboardingConfig,
  powerModeSelectionIndex,
  provider,
  providerSelectionIndex,
  runModeSelectionIndex,
  secretInputIndex,
  selectedMode,
  selectedSource,
  sourceOptions,
  sourceContinueSelectionIndex,
  sourceDescriptionSelectionIndex,
  sourceSelectionIndex,
  sourceState,
  step,
  suggestedCronDescription,
  suggestedCronExpression,
  templateSelectionIndex,
}: {
  codeRepoPathInput: string;
  codeRepoRoot: string;
  codeRepoSelectionIndex: number;
  cronFieldSelectionIndex: number;
  cronModeSelectionIndex: number;
  finalSelectionIndex: number;
  input: string;
  inputDisplayWidth: number;
  isCustomModelInput: boolean;
  langsmithDraft: LangsmithWorkspaceDraft | null;
  langsmithRegionSelectionIndex: number;
  langsmithWorkspaceSelectionIndex: number;
  langsmithWorkspaces: LangsmithWorkspaceDraft[];
  modelSelectionIndex: number;
  reasoningEffortOptions?: readonly ReasoningEffortSelectionOption[];
  reasoningEffortSelectionIndex?: number;
  onboardingConfig: OpenWikiOnboardingConfig;
  powerModeSelectionIndex: number;
  provider: OpenWikiProvider;
  providerSelectionIndex: number;
  runModeSelectionIndex: number;
  secretInputIndex: number;
  selectedMode: OpenWikiRunMode;
  selectedSource: SourceSetupOption;
  sourceOptions: readonly SourceSetupOption[];
  sourceContinueSelectionIndex: number;
  sourceDescriptionSelectionIndex: number;
  sourceSelectionIndex: number;
  sourceState: SourceSetupState;
  step: PromptStep;
  suggestedCronDescription: string;
  suggestedCronExpression: string;
  templateSelectionIndex: number;
}) {
  if (step === "run-mode") {
    const selectedMode =
      RUN_MODE_OPTIONS[runModeSelectionIndex] ?? RUN_MODE_OPTIONS[0];

    return (
      <Box flexDirection="column">
        <Text>Choose what OpenWiki should initialize.</Text>
        {RUN_MODE_OPTIONS.map((option, index) => (
          <Text key={option.id}>
            <SelectionMarker isSelected={index === runModeSelectionIndex} />{" "}
            {option.name} <Text color="gray">({option.id})</Text>
          </Text>
        ))}
        <Box flexDirection="column" marginTop={1}>
          <Text bold>{selectedMode.name}</Text>
          <Text color="gray">{selectedMode.description}</Text>
        </Box>
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "provider") {
    const rows = getProviderListRows(input);

    return (
      <Box flexDirection="column">
        <Text>Choose a model provider.</Text>
        <SetupListWindow
          query={input}
          rows={rows}
          selectedIndex={providerSelectionIndex}
          renderRow={(row, index) => (
            <Text key={row.id}>
              <SelectionMarker isSelected={index === providerSelectionIndex} />{" "}
              {row.label}
              <Text color="gray"> ({row.id})</Text>
              {row.id === DEFAULT_PROVIDER ? (
                <Text color="gray"> default</Text>
              ) : null}
            </Text>
          )}
        />
      </Box>
    );
  }

  if (step === "api-key") {
    return (
      <Box flexDirection="column">
        <Text>Paste your {getApiKeyFieldLabel(provider)}.</Text>
        <BorderedInput
          maxDisplayWidth={inputDisplayWidth}
          marginTop={1}
          prefix={`${getProviderApiKeyEnvKey(provider)}=`}
          secret
          value={input}
        />
        <Text color="gray">Press Enter to save it.</Text>
      </Box>
    );
  }

  if (step === "base-url") {
    return (
      <Box flexDirection="column">
        <Text>Enter the {getProviderLabel(provider)} base URL.</Text>
        <Text>
          <Text color="gray">$</Text> {getProviderBaseUrlEnvKey(provider)}={" "}
          <Text color="yellow">{input}</Text>
        </Text>
        <Text color="gray">
          For example an OpenAI-compatible gateway endpoint (such as a LiteLLM
          gateway). Press Enter to save it.
        </Text>
      </Box>
    );
  }

  if (step === "model") {
    if (isCustomModelInput) {
      return (
        <Box flexDirection="column">
          <Text>Paste a custom model ID.</Text>
          <BorderedInput
            maxDisplayWidth={inputDisplayWidth}
            marginTop={1}
            prefix={`${OPENWIKI_MODEL_ID_ENV_KEY}=`}
            value={input}
          />
          <Text color="gray">Press Enter to save it.</Text>
        </Box>
      );
    }

    const rows = getModelListRows(provider, input);

    return (
      <Box flexDirection="column">
        <Text>
          Choose {getProviderArticle(provider)} {getProviderLabel(provider)}{" "}
          model.
        </Text>
        <SetupListWindow
          query={input}
          rows={rows}
          selectedIndex={modelSelectionIndex}
          renderRow={(row, index) => (
            <Text key={row.id}>
              <SelectionMarker isSelected={index === modelSelectionIndex} />{" "}
              {row.label}
              {row.id === "custom" ? null : <Text color="gray"> {row.id}</Text>}
              {row.id === getDefaultModelId(provider) ? (
                <Text color="gray"> default</Text>
              ) : null}
            </Text>
          )}
        />
      </Box>
    );
  }

  if (step === "reasoning-effort") {
    return (
      <Box flexDirection="column">
        <Text>Choose the reasoning effort for this model.</Text>
        {reasoningEffortOptions.map((option, index) => (
          <Text key={option.value || "provider-default"}>
            <SelectionMarker
              isSelected={index === reasoningEffortSelectionIndex}
            />{" "}
            {option.label}
            {option.value === "" ? (
              <Text color="gray"> preserves the provider setting</Text>
            ) : null}
          </Text>
        ))}
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "langsmith") {
    return (
      <Box flexDirection="column">
        <Text>Optional: paste a LangSmith API key for tracing.</Text>
        <BorderedInput
          maxDisplayWidth={inputDisplayWidth}
          marginTop={1}
          prefix="LANGSMITH_API_KEY optional="
          secret
          value={input}
        />
        <Text color="gray">Press Enter with an empty value to skip.</Text>
      </Box>
    );
  }

  if (step === "template") {
    const selectedTemplate =
      ONBOARDING_TEMPLATES[templateSelectionIndex] ?? ONBOARDING_TEMPLATES[0];

    return (
      <Box flexDirection="column">
        <Text>Choose how OpenWiki should run.</Text>
        {ONBOARDING_TEMPLATES.map((template, index) => (
          <Text key={template.id}>
            <SelectionMarker isSelected={index === templateSelectionIndex} />{" "}
            {template.name}
          </Text>
        ))}
        <Box flexDirection="column" marginTop={1}>
          <Text bold>{selectedTemplate.name}</Text>
          <Text color="gray">{selectedTemplate.description}</Text>
          {selectedTemplate.suggestedSources.length > 0 ? (
            <Text color="gray">
              Suggested sources: {selectedTemplate.suggestedSources.join(", ")}
            </Text>
          ) : (
            <Text color="gray">Start from a blank wiki brief.</Text>
          )}
        </Box>
        <Text color="gray">
          Press Enter, then edit the brief on the next step.
        </Text>
      </Box>
    );
  }

  if (step === "wiki-goal") {
    return (
      <Box flexDirection="column">
        <Text>Customize what this wiki should understand.</Text>
        {getConfigModeName(onboardingConfig) ? (
          <Text color="gray">Mode: {getConfigModeName(onboardingConfig)}</Text>
        ) : null}
        <Text color="gray">
          Edit the brief below. Keep what is useful, delete what is not.
        </Text>
        <Box flexDirection="column" marginTop={1}>
          <Text bold>Edit wiki brief</Text>
          <BorderedMultilineInput
            maxDisplayWidth={inputDisplayWidth}
            value={input}
          />
        </Box>
        <Text color="gray">Press Enter to continue.</Text>
      </Box>
    );
  }

  if (step === "code-repo-confirm") {
    return (
      <Box flexDirection="column">
        <Text>Use this repository?</Text>
        <Box marginTop={1}>
          <Text color="cyan">{codeRepoRoot}</Text>
        </Box>
        <Text color="gray">
          OpenWiki will run in this directory and write the initial openwiki/
          folder there.
        </Text>
        <Box flexDirection="column" marginTop={1}>
          {CODE_REPO_OPTIONS.map((option, index) => (
            <Text key={option}>
              <SelectionMarker isSelected={index === codeRepoSelectionIndex} />{" "}
              {option}
            </Text>
          ))}
        </Box>
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "code-repo-path") {
    return (
      <Box flexDirection="column">
        <Text>Choose the repository directory.</Text>
        <Text color="gray">
          Enter an existing directory. OpenWiki will write openwiki/ there.
        </Text>
        <BorderedInput
          maxDisplayWidth={inputDisplayWidth}
          marginTop={1}
          prefix="path="
          value={codeRepoPathInput}
        />
        <Text color="gray">Press Enter to confirm this path.</Text>
      </Box>
    );
  }

  if (step === "source-menu") {
    // LangSmith workspaces live in state until setup completes (not onboarding
    // source instances), so count them here for the menu's configured display.
    const langsmithWorkspaceCount = sourceOptions.some(
      (source) => source.id === "langsmith",
    )
      ? langsmithWorkspaces.length
      : 0;
    const configuredCount =
      getConnectedSourceCount(onboardingConfig, sourceOptions) +
      langsmithWorkspaceCount;

    return (
      <Box flexDirection="column">
        <Text>Configure sources for this mode.</Text>
        {sourceOptions.map((source, index) => {
          const isLangsmith = source.id === "langsmith";
          const sourceInstances = getSourceInstances(
            onboardingConfig,
            source.id,
          );
          const count = isLangsmith
            ? langsmithWorkspaces.length
            : sourceInstances.length;
          return (
            <Box flexDirection="column" key={source.id}>
              <Text>
                <SelectionMarker isSelected={index === sourceSelectionIndex} />{" "}
                {getSourceMenuLabel(source, count)}{" "}
                <SourceConnectionStatus
                  count={count}
                  isConfigured={count > 0}
                />
              </Text>
              {isLangsmith
                ? langsmithWorkspaces.map((workspace) => (
                    <Text color="gray" key={workspace.apiKeyEnv}>
                      {"  "}- {getLangsmithRegionLabel(workspace.region)}:{" "}
                      {workspace.projects.join(", ")}
                    </Text>
                  ))
                : sourceInstances.map((sourceInstance) => (
                    <Text color="gray" key={sourceInstance.id}>
                      {"  "}- {sourceInstance.name ?? sourceInstance.id}{" "}
                      <Text color="gray">({sourceInstance.id})</Text>
                    </Text>
                  ))}
            </Box>
          );
        })}
        <Box flexDirection="column" marginTop={1}>
          <Text color="gray">Next</Text>
          <Text>
            <SelectionMarker
              isSelected={sourceSelectionIndex === sourceOptions.length}
            />{" "}
            Continue{" "}
            {configuredCount === 0 ? (
              <Text color="gray">(no sources configured)</Text>
            ) : null}
          </Text>
        </Box>
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "source-path") {
    return (
      <Box flexDirection="column">
        <Text>Choose the local Git repository directory.</Text>
        <Text color="gray">
          Default is the directory where you started OpenWiki. Edit it to use a
          different checkout.
        </Text>
        <BorderedInput
          maxDisplayWidth={inputDisplayWidth}
          marginTop={1}
          prefix="path="
          value={input}
        />
        <Text color="gray">Press Enter to save this source.</Text>
      </Box>
    );
  }

  if (step === "source-secret") {
    const secretInput = selectedSource.secretInputs[secretInputIndex];
    return (
      <Box flexDirection="column">
        <Text>{selectedSource.displayName} setup</Text>
        {selectedSource.instructions.map((instruction, index) => (
          <Text key={instruction}>
            {index + 1}. {instruction}
          </Text>
        ))}
        {secretInput ? (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Enter credential</Text>
            <BorderedInput
              maxDisplayWidth={inputDisplayWidth}
              prefix={`${secretInput.envKey}${
                secretInput.optional ? " optional" : ""
              }=`}
              secret
              value={input}
            />
            <Text color="gray">
              {secretInput.optional
                ? "Press Enter with an empty value to skip."
                : "Press Enter to save this value."}
            </Text>
          </Box>
        ) : null}
      </Box>
    );
  }

  if (step === "source-auth") {
    return (
      <Box flexDirection="column">
        <Text>{selectedSource.displayName} authorization</Text>
        {sourceState.authUrl ? (
          <OAuthAuthorizationLink
            authProvider={selectedSource.authProvider}
            copiedToClipboard={Boolean(sourceState.copiedAuthUrlToClipboard)}
            url={sourceState.authUrl}
          />
        ) : (
          <Text color="gray">
            Press Enter to open the authorization URL and wait for the callback.
          </Text>
        )}
      </Box>
    );
  }

  if (step === "source-description") {
    return (
      <Box flexDirection="column">
        <Text>{getSourceDescriptionPrompt(selectedSource)}</Text>
        <Text color="gray">
          Choose an example description, or write your own.
        </Text>
        {selectedSource.examples.map((example, index) => (
          <Text key={example}>
            <SelectionMarker
              isSelected={index === sourceDescriptionSelectionIndex}
            />{" "}
            {example}
          </Text>
        ))}
        <Text>
          <SelectionMarker
            isSelected={
              sourceDescriptionSelectionIndex >= selectedSource.examples.length
            }
          />{" "}
          Custom description
        </Text>
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "source-description-custom") {
    return (
      <Box flexDirection="column">
        <Text>{getSourceDescriptionPrompt(selectedSource)}</Text>
        <Text color="gray">
          Type what OpenWiki should focus on for this source.
        </Text>
        <BorderedMultilineInput
          maxDisplayWidth={inputDisplayWidth}
          marginTop={1}
          value={input}
        />
        <Text color="gray">Optional. Press Enter to continue.</Text>
      </Box>
    );
  }

  if (step === "source-langsmith-workspaces") {
    const workspaceCount = langsmithWorkspaces.length;
    return (
      <Box flexDirection="column">
        <Text>LangSmith workspaces to document.</Text>
        <Text color="gray">
          A LangSmith key is region-bound, so each workspace has its own region
          and key. Select one to edit (clear its projects to remove it).
        </Text>
        {langsmithWorkspaces.map((workspace, index) => (
          <Text key={workspace.apiKeyEnv}>
            <SelectionMarker
              isSelected={index === langsmithWorkspaceSelectionIndex}
            />{" "}
            {getLangsmithRegionLabel(workspace.region)}:{" "}
            {workspace.projects.join(", ")}
          </Text>
        ))}
        <Box flexDirection="column" marginTop={1}>
          <Text>
            <SelectionMarker
              isSelected={langsmithWorkspaceSelectionIndex === workspaceCount}
            />{" "}
            Add a workspace
          </Text>
          <Text>
            <SelectionMarker
              isSelected={
                langsmithWorkspaceSelectionIndex === workspaceCount + 1
              }
            />{" "}
            Done
          </Text>
        </Box>
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "source-langsmith-key") {
    const apiKeyEnv = langsmithDraft?.apiKeyEnv ?? "OPENWIKI_LANGSMITH_API_KEY";
    return (
      <Box flexDirection="column">
        <Text>LangSmith API key for this workspace.</Text>
        <Text color="gray">
          The connector&apos;s own read key (not your app&apos;s tracing key).
          Saved to {openWikiEnvDisplayPath} as {apiKeyEnv}, never committed.
        </Text>
        <BorderedInput
          maxDisplayWidth={inputDisplayWidth}
          marginTop={1}
          prefix={`${apiKeyEnv}=`}
          secret
          value={input}
        />
        <Text color="gray">
          Press Enter to confirm (empty keeps the saved key).
        </Text>
      </Box>
    );
  }

  if (step === "source-langsmith-projects") {
    return (
      <Box flexDirection="column">
        <Text>Which projects should this wiki document in this workspace?</Text>
        <Text color="gray">
          Comma-separated project names (as in LANGCHAIN_PROJECT). Written to
          openwiki/.langsmith.json.
        </Text>
        <BorderedMultilineInput
          maxDisplayWidth={inputDisplayWidth}
          marginTop={1}
          value={input}
        />
        <Text color="gray">Press Enter to confirm.</Text>
      </Box>
    );
  }

  if (step === "source-langsmith-region") {
    const selectedRegion =
      LANGSMITH_REGION_OPTIONS[langsmithRegionSelectionIndex] ??
      LANGSMITH_REGION_OPTIONS[0];

    return (
      <Box flexDirection="column">
        <Text>Which LangSmith region is this workspace in?</Text>
        {LANGSMITH_REGION_OPTIONS.map((option, index) => (
          <Text key={option.id}>
            <SelectionMarker
              isSelected={index === langsmithRegionSelectionIndex}
            />{" "}
            {option.name} <Text color="gray">({option.host})</Text>
          </Text>
        ))}
        <Box flexDirection="column" marginTop={1}>
          <Text color="gray">{selectedRegion.description}</Text>
        </Box>
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "global-cron-mode") {
    return (
      <Box flexDirection="column">
        <Text>
          {isCodeMode(onboardingConfig)
            ? "When should GitHub Actions refresh this code wiki?"
            : "When should OpenWiki run all ingestion?"}
        </Text>
        <Text color="gray">
          {isCodeMode(onboardingConfig)
            ? "OpenWiki will write a scheduled GitHub Actions workflow for this repository."
            : "All configured sources run sequentially at this time."}
        </Text>
        <Text color="gray">Suggested: {suggestedCronDescription}</Text>
        {CRON_MODE_OPTIONS.map((option, index) => (
          <Text key={option}>
            <SelectionMarker isSelected={index === cronModeSelectionIndex} />{" "}
            {option}
          </Text>
        ))}
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "global-cron-custom") {
    const validation = validateCronExpression(input);
    return (
      <Box flexDirection="column">
        <Text>
          {isCodeMode(onboardingConfig)
            ? "Enter one GitHub Actions cron schedule for this code wiki."
            : "Enter one cron schedule for all ingestion."}
        </Text>
        <SegmentedCronInput
          activeFieldIndex={cronFieldSelectionIndex}
          expression={input}
          fallbackExpression={suggestedCronExpression}
          maxDisplayWidth={inputDisplayWidth}
        />
        {input ? (
          <Text color={validation.valid ? "cyan" : "red"}>
            {validation.valid ? validation.description : validation.error}
          </Text>
        ) : (
          <Text color="gray">Example: 0 2 * * *</Text>
        )}
        <Text color="gray">
          Type in each field. Use right/left arrows or Tab to move; spaces also
          move fields.
        </Text>
        <Text color="gray">Press Enter to save a valid schedule.</Text>
      </Box>
    );
  }

  if (step === "global-power-mode") {
    return (
      <Box flexDirection="column">
        <Text>Keep your Mac awake for scheduled refreshes?</Text>
        <Text color="gray">
          OpenWiki can use macOS pmset to wake 2 minutes before the shared
          ingestion schedule and sleep 30 minutes after it.
        </Text>
        {sourceState.savedScheduleWarning ? (
          <Text color="yellow">{sourceState.savedScheduleWarning}</Text>
        ) : null}
        <Box flexDirection="column" marginTop={1}>
          {POWER_MODE_OPTIONS.map((option, index) => (
            <Text key={option}>
              <SelectionMarker isSelected={index === powerModeSelectionIndex} />{" "}
              {option}
            </Text>
          ))}
        </Box>
        <Text color="gray">
          macOS has one global repeat power schedule. Setting this can replace
          an existing pmset repeat wake/sleep schedule.
        </Text>
      </Box>
    );
  }

  if (step === "source-confirm-continue") {
    const missingSources = sourceOptions.filter(
      (source) => getSourceInstanceCount(onboardingConfig, source.id) === 0,
    );
    return (
      <Box flexDirection="column">
        <Text>Some sources for this mode are not configured yet.</Text>
        {missingSources.map((source) => (
          <Text color="gray" key={source.id}>
            - {source.displayName}
          </Text>
        ))}
        <Box flexDirection="column" marginTop={1}>
          {SOURCE_CONTINUE_OPTIONS.map((option, index) => (
            <Text key={option}>
              <SelectionMarker
                isSelected={index === sourceContinueSelectionIndex}
              />{" "}
              {option}
            </Text>
          ))}
        </Box>
        <Text color="gray">Use up/down arrows, then press Enter.</Text>
      </Box>
    );
  }

  if (step === "final") {
    return (
      <Box flexDirection="column">
        <Text>Setup is complete.</Text>
        {FINAL_OPTIONS.map((option, index) => {
          const label = getFinalOptionLabel(option, selectedMode);
          return (
            <Text key={option}>
              <SelectionMarker isSelected={index === finalSelectionIndex} />{" "}
              {label}
            </Text>
          );
        })}
        <Text color="gray">
          {selectedMode === "code"
            ? "Run now writes the initial openwiki/ directory. Open chat skips the initial run."
            : "Run now executes one source-specific ingestion and wiki update per configured source. Run later opens chat so you can start ingestion when you are ready."}
        </Text>
      </Box>
    );
  }

  return null;
}

export function SetupHeader() {
  return (
    <Box
      borderStyle="round"
      borderColor="cyan"
      flexDirection="column"
      marginBottom={1}
      paddingX={1}
    >
      <Text>
        <Text bold color="cyan">
          OpenWiki
        </Text>{" "}
        <Text color="gray">first-run setup</Text>
      </Text>
      <Text>Configure the model, wiki scope, and sources.</Text>
    </Box>
  );
}

export function SetupStep({
  detail,
  label,
  state,
}: {
  detail: string;
  label: string;
  state: SetupStepState;
}) {
  return (
    <Text>
      <Text color={STEP_COLOR[state]}>{STEP_GLYPH[state]}</Text>{" "}
      <Text bold={state === "current" || state === "done"}>
        {label.padEnd(16)}
      </Text>{" "}
      <Text color="gray">{detail}</Text>
    </Text>
  );
}

export function SetupPanel({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <Box
      borderStyle="single"
      borderColor="gray"
      flexDirection="column"
      marginTop={1}
      paddingX={1}
    >
      <Text bold color="cyan">
        {title}
      </Text>
      {children}
    </Box>
  );
}

export function SelectionMarker({ isSelected }: { isSelected: boolean }) {
  return (
    <Text color={isSelected ? "cyan" : "gray"}>{isSelected ? ">" : " "}</Text>
  );
}

/**
 * Renders only the visible window of a filtered setup list, so a catalog-sized
 * provider list (or a provider with hundreds of models) never floods the panel.
 * The caller supplies the row markup; the window maths and the empty/scroll
 * hints live here once for both the provider and model steps.
 */
function SetupListWindow({
  query,
  renderRow,
  rows,
  selectedIndex,
}: {
  query: string;
  renderRow: (row: SetupListRow, index: number) => React.ReactNode;
  rows: readonly SetupListRow[];
  selectedIndex: number;
}) {
  const windowStart = getListWindowStart(
    selectedIndex,
    rows.length,
    SETUP_LIST_WINDOW_SIZE,
  );
  const visibleRows = rows.slice(
    windowStart,
    windowStart + SETUP_LIST_WINDOW_SIZE,
  );
  // The custom entry is pinned, so a query that matches nothing still leaves one
  // row on screen. Report that honestly instead of pretending it matched.
  const onlyPinnedRows =
    query.trim().length > 0 && rows.every((row) => row.pinned);

  return (
    <Box flexDirection="column">
      <Text color="gray">
        Filter: {query || "(type to filter)"} — {rows.length}{" "}
        {rows.length === 1 ? "match" : "matches"}
      </Text>
      {rows.length === 0 || onlyPinnedRows ? (
        <Text color="gray">
          No matches{query.trim() ? ` for "${query.trim()}"` : ""}. Press
          Backspace to widen the filter.
        </Text>
      ) : null}
      {visibleRows.map((row, offset) => renderRow(row, windowStart + offset))}
      {rows.length > SETUP_LIST_WINDOW_SIZE ? (
        <Text color="gray">
          Showing {windowStart + 1}-
          {Math.min(windowStart + SETUP_LIST_WINDOW_SIZE, rows.length)} of{" "}
          {rows.length}
        </Text>
      ) : null}
      <Text color="gray">
        Type to filter, use up/down arrows, then press Enter.
      </Text>
    </Box>
  );
}

export function SourceConnectionStatus({
  count,
  isConfigured,
}: {
  count: number;
  isConfigured: boolean;
}) {
  return (
    <Text color={isConfigured ? "green" : "gray"}>
      {isConfigured
        ? `[configured${count > 1 ? ` x${count}` : ""}]`
        : "[not configured]"}
    </Text>
  );
}

export function OAuthAuthorizationLink({
  authProvider,
  copiedToClipboard,
  url,
}: {
  authProvider?: AuthProviderId;
  copiedToClipboard: boolean;
  url: string;
}) {
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text>
        <Text color="cyan" underline>
          {formatTerminalHyperlink(url, "Open authorization URL")}
        </Text>
      </Text>
      <Text color={copiedToClipboard ? "green" : "gray"}>
        {getOAuthAuthorizationStatusText({
          authProvider,
          copiedToClipboard,
        })}
      </Text>
    </Box>
  );
}

export function BorderedInput({
  borderColor = "cyan",
  maxDisplayWidth,
  marginTop,
  prefix,
  secret = false,
  showCursor = true,
  value,
}: {
  borderColor?: "cyan" | "gray";
  maxDisplayWidth: number;
  marginTop?: number;
  prefix?: string;
  secret?: boolean;
  showCursor?: boolean;
  value: string;
}) {
  const prompt = prefix ? "$ " : "> ";
  const prefixText = prefix ? `${prefix} ` : "";
  const valueDisplayWidth = Math.max(
    1,
    maxDisplayWidth - prompt.length - prefixText.length - (showCursor ? 1 : 0),
  );

  return (
    <Box
      borderStyle="single"
      borderColor={borderColor}
      marginTop={marginTop}
      paddingX={1}
      width={maxDisplayWidth + 4}
    >
      <Text wrap="truncate">
        <Text color="gray">{prompt}</Text>
        {prefixText ? <Text color="gray">{prefixText}</Text> : null}
        <InputValueWithCursor
          maxDisplayWidth={valueDisplayWidth}
          secret={secret}
          showCursor={showCursor}
          value={value}
        />
      </Text>
    </Box>
  );
}

export function BorderedMultilineInput({
  borderColor = "cyan",
  maxDisplayWidth,
  marginTop,
  showCursor = true,
  value,
}: {
  borderColor?: "cyan" | "gray";
  maxDisplayWidth: number;
  marginTop?: number;
  showCursor?: boolean;
  value: string;
}) {
  return (
    <Box
      borderStyle="single"
      borderColor={borderColor}
      flexDirection="column"
      marginTop={marginTop}
      paddingX={1}
      width={maxDisplayWidth + 4}
    >
      <Text wrap="wrap">
        <Text color="gray">&gt; </Text>
        {value ? <Text color="yellow">{value}</Text> : null}
        {showCursor ? <Text inverse> </Text> : null}
      </Text>
    </Box>
  );
}

export function InputValueWithCursor({
  maxDisplayWidth,
  secret = false,
  showCursor = true,
  value,
}: {
  maxDisplayWidth: number;
  secret?: boolean;
  showCursor?: boolean;
  value: string;
}) {
  if (secret) {
    const displayValue = getSingleLineInputDisplayValue(
      formatSecretInputDisplay(value),
      maxDisplayWidth,
    );

    return (
      <>
        <Text color={value.length > 0 ? "yellow" : "gray"}>{displayValue}</Text>
        {showCursor ? <Text inverse> </Text> : null}
      </>
    );
  }

  const displayValue = getSingleLineInputDisplayValue(value, maxDisplayWidth);

  return (
    <>
      {displayValue ? <Text color="yellow">{displayValue}</Text> : null}
      {showCursor ? <Text inverse> </Text> : null}
    </>
  );
}

export function SegmentedCronInput({
  activeFieldIndex,
  expression,
  fallbackExpression,
  maxDisplayWidth,
}: {
  activeFieldIndex: number;
  expression: string;
  fallbackExpression: string;
  maxDisplayWidth: number;
}) {
  const fields = getCronFields(expression, fallbackExpression);
  const fieldDisplayWidth = Math.max(
    8,
    Math.min(14, Math.floor(maxDisplayWidth / CRON_FIELD_LABELS.length) - 1),
  );

  return (
    <Box flexDirection="column" marginTop={1}>
      <Box>
        {fields.map((field, index) => (
          <Box
            flexDirection="column"
            marginRight={1}
            key={CRON_FIELD_LABELS[index]}
          >
            <Text color="gray">{CRON_FIELD_LABELS[index]}</Text>
            <BorderedInput
              borderColor={index === activeFieldIndex ? "cyan" : "gray"}
              maxDisplayWidth={fieldDisplayWidth}
              showCursor={index === activeFieldIndex}
              value={field}
            />
          </Box>
        ))}
      </Box>
      <Text color="gray">Cron: {fields.join(" ")}</Text>
    </Box>
  );
}
