import { isId } from "./records.js";

/**
 * @import { ProgressRecord, SaveEvent, SavedState, Store } from "../types.d.ts"
 */

export const PROGRESS_KEY = "hallownest:progress";
export const PROGRESS_KIND = "hallownest-progress";
export const PROGRESS_VERSION = 1;

/**
 * Check a stored or imported progress record and build a new one from its known fields.
 *
 * @param {Record<string, unknown>} record
 * @returns {{ ok: true, data: ProgressRecord } | { ok: false }}
 */
export function parseProgress({ kind, version, done }) {
  if (kind !== PROGRESS_KIND || version !== PROGRESS_VERSION || !Array.isArray(done) || !done.every(isId)) {
    return { ok: false };
  }
  return { ok: true, data: progressRecord(done) };
}

/**
 * @param {Iterable<string>} done
 * @returns {ProgressRecord}
 */
function progressRecord(done) {
  return { kind: PROGRESS_KIND, version: PROGRESS_VERSION, done: [...new Set(done)] };
}

/** @typedef {SaveEvent & { id?: string }} ProgressEvent `id` names the item that the player changed */

/**
 * The done items, saved with every change.
 *
 * @param {Store} store
 */
export function createProgress(store) {
  /** @type {Set<string>} */
  let done = new Set();
  /** @type {string | undefined} */
  let raw;
  let isUnsaved = false;
  /** @type {((event: ProgressEvent) => void)[]} */
  const listeners = [];

  load();
  store.subscribe(({ key, reason }) => {
    if (key !== PROGRESS_KEY) return;
    const isLost = isUnsaved || reason === "refused";
    load();
    emit({ reason: isLost ? "refused" : "updated" });
  });

  function load() {
    const result = store.load(PROGRESS_KEY, parseProgress);
    done = new Set(result.status === "ok" ? result.data.done : []);
    raw = result.status === "unreadable" ? result.raw : undefined;
    isUnsaved = false;
  }

  /** @param {ProgressEvent} event */
  function emit(event) {
    for (const listener of listeners) listener(event);
  }

  /** @param {string} [id] */
  function save(id) {
    const result = store.save(PROGRESS_KEY, progressRecord(done));
    if (result === "refused") {
      load();
      emit({ reason: "refused" });
      return;
    }
    isUnsaved = result !== "saved";
    emit({ reason: "changed", id });
  }

  return {
    /** @param {string} id */
    isDone: (id) => done.has(id),

    /**
     * @param {string} id
     * @param {boolean} isDone
     */
    setDone(id, isDone) {
      if (isDone) done.add(id);
      else done.delete(id);
      save(id);
    },

    /** @param {Iterable<string>} ids */
    replace(ids) {
      done = new Set(ids);
      save();
    },

    record: () => progressRecord(done),

    /** @param {(event: ProgressEvent) => void} listener */
    subscribe(listener) {
      listeners.push(listener);
    },

    /** @type {SavedState["hasUnsaved"]} */
    hasUnsaved: () => isUnsaved,
    /** @type {SavedState["retry"]} */
    retry: () => save(),
    /** @type {SavedState["unreadable"]} */
    unreadable: () => raw === undefined ? [] : [raw],
    /** @type {SavedState["startEmpty"]} */
    startEmpty() {
      const result = store.discard(PROGRESS_KEY);
      if (result === "refused") load();
      else raw = undefined;
      // What the player ticked while the record could not be read is saved now.
      if (result !== "refused" && done.size > 0) save();
      else emit({ reason: result === "refused" ? "refused" : "changed" });
    },
  };
}
