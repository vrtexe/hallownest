import { assert } from "../util.js";

/** @typedef {Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">} StoreStorage */

/**
 * A stored text and its revision. `text` is `null` when nothing is stored.
 *
 * @typedef {{ text: string | null, rev: number }} Stored
 */

/** @typedef {"saved" | "refused" | "failed" | "unreadable"} SaveResult */

/** @typedef {(change: { key: string, reason: "updated" | "refused" | "removed" }) => void} Listener */

/**
 * @template T
 * @typedef {(record: Record<string, unknown>) => { ok: true, data: T } | { ok: false }} Parse
 */

/**
 * Versioned records in a `Storage` that several tabs share. A change that another tab overwrote is
 * reported once: to the listeners, or as `"refused"` from the next save or removal.
 *
 * @param {StoreStorage} storage
 * @param {string} tabId
 */
export function createStore(storage, tabId) {
  /** @type {Map<string, Stored>} */
  const shown = new Map();
  // Kept apart from `shown`: a load between an overwritten save and its storage event must not hide the loss.
  /** @type {Map<string, Stored>} */
  const ownWrites = new Map();
  /** @type {Set<string>} */
  const unreadable = new Set();
  /** @type {Listener[]} */
  const listeners = [];

  /**
   * @param {string} key
   * @returns {Stored}
   */
  function shownFor(key) {
    return shown.get(key) ?? { text: null, rev: 0 };
  }

  /**
   * @param {string} key
   * @param {string | null} text
   */
  function show(key, text, rev = 0) {
    // The same text keeps its revision, so a save after a removal continues from the removal.
    if (text !== shownFor(key).text) shown.set(key, { text, rev });
  }

  /**
   * @param {string} key
   * @param {string | null} text
   */
  function rememberOwnWrite(key, text) {
    const written = { text, rev: shownFor(key).rev + 1 };
    shown.set(key, written);
    ownWrites.set(key, written);
  }

  /**
   * @param {string} key
   * @param {string | null} text
   */
  function isOwnWriteReplaced(key, text) {
    const own = ownWrites.get(key);
    return own !== undefined && own.text !== text;
  }

  /**
   * @param {string} key
   * @param {string | null} text `null` removes the record
   * @returns {SaveResult}
   */
  function write(key, text) {
    if (unreadable.has(key)) return "unreadable";
    try {
      const stored = storage.getItem(key);
      if (stored !== shownFor(key).text || isOwnWriteReplaced(key, stored)) {
        ownWrites.delete(key);
        return "refused";
      }
      if (text !== null) storage.setItem(key, text);
      else if (stored !== null) storage.removeItem(key);
      else return "saved";
    } catch {
      return "failed";
    }
    rememberOwnWrite(key, text);
    return "saved";
  }

  return {
    /**
     * @template T
     *
     * @param {string} key
     * @param {Parse<T>} parse
     * @returns {{ status: "empty" } | { status: "ok", data: T } | { status: "unreadable", raw: string }}
     */
    load(key, parse) {
      const raw = storage.getItem(key);
      if (raw === null) {
        unreadable.delete(key);
        show(key, null);
        return { status: "empty" };
      }

      const record = readRecord(raw);
      const parsed = record && parse(record.data);
      if (!parsed?.ok) {
        unreadable.add(key);
        show(key, raw);
        return { status: "unreadable", raw };
      }

      unreadable.delete(key);
      show(key, raw, record?.rev);
      return { status: "ok", data: parsed.data };
    },

    /**
     * @param {string} key
     * @param {object} data
     * @returns {SaveResult}
     */
    save(key, data) {
      return write(key, JSON.stringify({ ...data, rev: shownFor(key).rev + 1, tab: tabId }));
    },

    /**
     * @param {string} key
     * @returns {SaveResult}
     */
    remove(key) {
      return write(key, null);
    },

    /**
     * Remove a record that `load` found unreadable, so that the key can be saved again. After
     * `"refused"` nothing was removed: the record is not the one `load` showed, or it replaced an own save.
     *
     * @param {string} key
     * @returns {SaveResult}
     */
    discard(key) {
      assert(unreadable.has(key), "Only an unreadable record can be discarded");
      unreadable.delete(key);
      const result = write(key, null);
      if (result !== "saved") unreadable.add(key);
      return result;
    },

    /**
     * @param {string} prefix
     * @returns {string[]}
     */
    keys(prefix) {
      return Array.from({ length: storage.length }, (_, index) => storage.key(index))
        .filter((key) => key !== null)
        .filter((key) => key.startsWith(prefix));
    },

    /** @param {Listener} listener */
    subscribe(listener) {
      listeners.push(listener);
    },

    /**
     * Tell the listeners what another tab did. They load the record again: until then every save is refused.
     *
     * @param {Pick<StorageEvent, "key" | "newValue">} event
     */
    handleStorageEvent({ key, newValue }) {
      if (key === null) return;

      const stored = storage.getItem(key);
      const own = ownWrites.get(key);
      if (own ? !isOwnWriteReplaced(key, stored) : stored === shownFor(key).text) return;
      ownWrites.delete(key);

      const rev = newValue === null ? undefined : readRecord(newValue)?.rev;
      // Not higher than the own revision: both tabs wrote in the same instant.
      const sameInstant = own !== undefined && rev !== undefined && rev <= own.rev;
      const reason = stored === null ? "removed" : sameInstant ? "refused" : "updated";
      for (const listener of listeners) listener({ key, reason });
    },
  };
}

/**
 * Split a stored text into the fields of the store and the data of the owner.
 *
 * @param {string} text
 * @returns {{ rev: number, data: Record<string, unknown> } | undefined} nothing when the store did not write the text
 */
function readRecord(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;

  const { rev, tab, ...data } = value;
  return Number.isInteger(rev) && typeof tab === "string" ? { rev, data } : undefined;
}
