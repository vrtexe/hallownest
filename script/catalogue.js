import { fetchData } from "./util.js";

/** @import { CatalogueGroup, CatalogueItem, Category, CompletionFile, LoadState, MarkerItem } from "./types.d.ts" */

/** The official data: the items by group, and what they give to the game completion. */
export function createCatalogue() {
  /** @type {Category[]} */
  let categories = [];
  /** @type {LoadState} */
  let categoriesState = "loading";
  /** @type {Map<string, MarkerItem[] | "failed">} */
  const files = new Map();
  /** @type {CompletionFile | undefined} */
  let completion;
  /** @type {LoadState} */
  let completionState = "loading";

  /** @type {CatalogueGroup[]} */
  let groups = [];
  /** @type {Map<string, CatalogueItem>} */
  let items = new Map();
  /** @type {(() => void)[]} */
  const listeners = [];

  async function loadMarkers() {
    categoriesState = "loading";
    try {
      if (categories.length === 0) categories = await fetchData("assets/data/categories.json");
      const missing = categories.filter(({ id }) => !Array.isArray(files.get(id)));
      await Promise.all(missing.map(async ({ id }) => {
        try {
          files.set(id, await fetchData(`assets/data/markers/${id}.json`));
        } catch {
          files.set(id, "failed");
        }
      }));
      categoriesState = "loaded";
    } catch {
      categoriesState = "failed";
    }
    rebuild();
  }

  async function loadCompletion() {
    completionState = "loading";
    try {
      completion = await fetchData("assets/data/completion.json");
      completionState = "loaded";
    } catch {
      completionState = "failed";
    }
    rebuild();
  }

  function rebuild() {
    const unmapped = completion?.unmapped ?? [];
    groups = categories.map((category) => {
      const file = files.get(category.id);
      const loaded = Array.isArray(file) ? file : [];
      const extra = file === "failed" ? [] : unmapped.filter((item) => item.category === category.id);
      return {
        ...category,
        state: file === undefined ? "loading" : file === "failed" ? "failed" : "loaded",
        items: numbered([...loaded, ...extra]).map((item) => ({ ...item, group: category.name, category })),
      };
    });
    for (const name of new Set(unmapped.flatMap((item) => item.group ?? []))) {
      const members = unmapped.filter((item) => item.group === name);
      groups.push({ id: name, name, state: "loaded", items: members.map((item) => ({ ...item, group: name })) });
    }
    items = new Map(groups.flatMap((group) => group.items).map((item) => [item.id, item]));
    for (const listener of listeners) listener();
  }

  return {
    load() {
      loadMarkers();
      loadCompletion();
    },
    loadMarkers,
    loadCompletion,
    groups: () => groups,
    /** @param {string} id */
    item: (id) => items.get(id),
    items: () => [...items.values()],
    completion: () => completion,
    completionState: () => completionState,
    /** Whether all marker files, some or none have been read. */
    markersState: () => categoriesState,
    failedCategories: () => categories.filter(({ id }) => files.get(id) === "failed"),
    /** @param {() => void} listener */
    subscribe(listener) {
      listeners.push(listener);
    },
  };
}

/**
 * Number the names that several items share, in the order of the file.
 *
 * @template {{ name: string }} T
 * @param {T[]} items
 * @returns {T[]}
 */
export function numbered(items) {
  /** @type {Map<string, number>} */
  const totals = new Map();
  for (const { name } of items) totals.set(name, (totals.get(name) ?? 0) + 1);
  /** @type {Map<string, number>} */
  const used = new Map();
  return items.map((item) => {
    if (totals.get(item.name) === 1) return item;
    const number = (used.get(item.name) ?? 0) + 1;
    used.set(item.name, number);
    return { ...item, name: `${item.name} ${number}` };
  });
}
