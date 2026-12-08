import {
  getProviderLabel,
  type OpenWikiProvider,
  SELECTABLE_OPENWIKI_PROVIDERS,
} from "../../config/constants.js";
import { getModelSelectionOptions } from "./steps.js";

/**
 * One row of a filterable setup list. `pinned` rows survive every filter so the
 * escape hatch (a custom gateway provider, a custom model ID) stays reachable
 * no matter what the user has typed.
 */
export type SetupListRow = {
  id: string;
  label: string;
  pinned?: boolean;
};

/** Provider rows in catalog order, with the OpenAI-compatible gateway pinned. */
export function getProviderListRows(query: string): SetupListRow[] {
  return filterSetupListRows(
    SELECTABLE_OPENWIKI_PROVIDERS.map((id) => ({
      id,
      label: getProviderLabel(id),
      pinned: id === "openai-compatible",
    })),
    query,
  );
}

/** Model rows for a provider, with the "Custom model ID" row pinned. */
export function getModelListRows(
  provider: OpenWikiProvider,
  query: string,
): SetupListRow[] {
  return filterSetupListRows(
    getModelSelectionOptions(provider).map((option) =>
      option.kind === "custom"
        ? { id: "custom", label: "Custom model ID", pinned: true }
        : { id: option.id, label: option.label },
    ),
    query,
  );
}

/**
 * Case-insensitive substring match on both id and label. An empty query keeps
 * the full list, so selection indices line up with the unfiltered order.
 */
function filterSetupListRows(
  rows: SetupListRow[],
  query: string,
): SetupListRow[] {
  const needle = query.trim().toLowerCase();

  if (!needle) {
    return rows;
  }

  return rows.filter(
    (row) =>
      row.pinned ||
      row.id.toLowerCase().includes(needle) ||
      row.label.toLowerCase().includes(needle),
  );
}

/**
 * First visible row of the window that keeps `selectedIndex` on screen, centred
 * when possible and clamped to the ends of the list.
 */
export function getListWindowStart(
  selectedIndex: number,
  rowCount: number,
  windowSize: number,
): number {
  if (rowCount <= windowSize) {
    return 0;
  }

  return Math.max(
    0,
    Math.min(selectedIndex - Math.floor(windowSize / 2), rowCount - windowSize),
  );
}
