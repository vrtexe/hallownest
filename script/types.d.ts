import type { LeafletMap } from "leaflet";

/** `[lat, lng]` in map units, both between 0 and 256. */
export type Coordinates = [number, number];

/** An entry of `assets/data/categories.json`. */
export type Category = {
  id: string;
  name: string;
  icon: string;
  color: string;
  trackable: boolean;
};

/** An entry of `assets/data/markers/<category id>.json`. */
export type MarkerItem = {
  id: string;
  name: string;
  coordinates: Coordinates;
};

/** An entry of `assets/data/icons.json`. */
export type IconEntry = {
  name: string;
  link: string;
};

export type CompletionSource = {
  title: string;
  url: string;
  read: string;
};

/** A counted item without a marker. It joins a category or has a checklist group of its own. */
export type UnmappedItem =
  & { id: string; name: string }
  & ({ category: string; group?: never } | { group: string; category?: never });

export type CompletionEntry = {
  id: string;
  group: string;
  /** Percentage points of the complete entry. */
  weight: number;
  /** Number of done items at which the entry is complete. */
  need: number;
  items: string[];
  /** A key of `sources`. */
  source: string;
};

/** The content of `assets/data/completion.json`. */
export type CompletionFile = {
  sources: Record<string, CompletionSource>;
  unmapped: UnmappedItem[];
  entries: CompletionEntry[];
};

/** An entry of `assets/data/sections.json`. */
export type Section = {
  id: string;
  name: string;
  /** One ring of at least 3 points, not closed. */
  outline: Coordinates[];
  label: Coordinates;
};

export type ProgressRecord = {
  kind: "hallownest-progress";
  version: number;
  /** Ids of markers and of unmapped items, in no order. */
  done: string[];
};

export type Checkpoint = {
  id: string;
  /** Empty for a checkpoint that is shown by its number. */
  name: string;
  coordinates: Coordinates;
};

export type Line = {
  id: string;
  points: Coordinates[];
};

export type PlanRecord = {
  kind: "hallownest-plan";
  version: number;
  id: string;
  name: string;
  /** ISO-8601 date and time. */
  created: string;
  checkpoints: Checkpoint[];
  lines: Line[];
};

/** A panel, which the address hash of the same name opens. */
export type Panel = "completion" | "sections" | "plans";

export type NoticeAction = { label: string; run: () => void };

export type Notice = {
  kind: "save-failed" | "error" | "message";
  text: string;
  /** A new notice replaces the shown one with the same id. */
  id?: string;
  /** Buttons of the notice. Running one leaves the notice shown. */
  actions?: NoticeAction[];
};

export type Shell = {
  /** Put a section into a panel, sorted by `order`. The first section shows the link of the panel. */
  addSection(panel: Panel, order: number, node: HTMLElement): void;
  setLinkLabel(panel: Panel, text: string): void;
  /** Show a notice and return the function that removes it. */
  notify(notice: Notice): () => void;
  announce(text: string): void;
  /** Open a panel, with the bottom sheet at its small size, or close it with `null` and focus the map. */
  openPanel(panel: Panel | null): void;
};

export type Store = ReturnType<typeof import("./rules/store.js").createStore>;

export type LoadState = "loading" | "loaded" | "failed";

/** An item as the page shows it: repeated names have a number. */
export type CatalogueItem = {
  id: string;
  name: string;
  /** The name of its category or checklist group. */
  group: string;
  category?: Category | string;
  /** Missing for an item without a marker. */
  coordinates?: Coordinates;
};

/** A group of the checklist: a category, or a group of counted items without a marker. */
export type CatalogueGroup = {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  trackable?: boolean;
  state: LoadState;
  items: CatalogueItem[];
};

/**
 * Why saved data changed: by the player, by another tab, by another tab that saved first, or because another tab
 * deleted the active plan.
 */
export type SaveEvent = { reason: "changed" | "updated" | "refused" | "active-deleted" };

/** What the notices about saving need from the progress and from the plans. */
export type SavedState = {
  subscribe(listener: (event: SaveEvent) => void): void;
  hasUnsaved(): boolean;
  retry(): void;
  /** The stored texts that could not be read. */
  unreadable(): string[];
  /** Remove what could not be read. */
  startEmpty(): void;
};

export type Catalogue = ReturnType<typeof import("./catalogue.js").createCatalogue>;
export type Progress = ReturnType<typeof import("./rules/progress.js").createProgress>;
export type Plans = ReturnType<typeof import("./rules/plans.js").createPlans>;

export type App = {
  map: LeafletMap;
  store: Store;
  shell: Shell;
  catalogue: Catalogue;
  progress: Progress;
  plans: Plans;
  /** Centre an item on the map and open its popup. Set by the markers feature. */
  showItem(id: string): void;
};
