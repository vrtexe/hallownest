/** @import { CompletionEntry, CompletionFile } from "../types.d.ts" */

/**
 * The game completion in percentage points, up to 112.
 *
 * @param {CompletionFile} file
 * @param {(id: string) => boolean} isDone
 */
export function gameCompletion(file, isDone) {
  return file.entries.reduce((sum, entry) => sum + earned(entry, isDone), 0);
}

/**
 * @param {CompletionEntry} entry
 * @param {(id: string) => boolean} isDone
 */
function earned({ weight, need, items }, isDone) {
  return Math.floor(weight * Math.min(items.filter(isDone).length, need) / need);
}

/**
 * What an item gives to the game completion.
 *
 * @typedef {| { kind: "alone" | "parts", weight: number }
 *   | { kind: "set", size: number }
 *   | { kind: "shared", weight: number, others: string[] }} Effect
 */

/**
 * @param {CompletionFile} file
 * @param {string} id
 * @returns {Effect | undefined} nothing when the item does not count
 */
export function effectOf(file, id) {
  const entry = file.entries.find(({ items }) => items.includes(id));
  if (!entry) return undefined;

  const { weight, need, items } = entry;
  if (need > 1) return weight > 1 ? { kind: "set", size: need / weight } : { kind: "parts", weight };
  if (items.length > 1) return { kind: "shared", weight, others: items.filter((other) => other !== id) };
  return { kind: "alone", weight };
}
