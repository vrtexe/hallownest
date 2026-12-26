import { input } from "fiorejs";
import { effectOf } from "../rules/completion.js";

/** @import { App, Catalogue, Progress } from "../types.d.ts" */

/**
 * The checkbox that marks an item as done. `syncDone` keeps it right.
 *
 * @param {Pick<App, "progress">} app
 * @param {string} id
 */
export function doneBox({ progress }, id) {
  /** @type {HTMLInputElement} */
  const box = input
    .props({ type: "checkbox", checked: progress.isDone(id) })
    .on({ change: () => progress.setDone(id, box.checked) })
    .create();
  box.dataset.item = id;
  box.dataset.key = `done-${id}`;
  return box;
}

/**
 * @param {ParentNode} container
 * @param {Progress} progress
 */
export function syncDone(container, progress) {
  for (const box of container.querySelectorAll("input[data-item]")) {
    if (box instanceof HTMLInputElement) box.checked = progress.isDone(box.dataset.item ?? "");
  }
}

/**
 * What an item gives to the game completion, in words.
 *
 * @param {Catalogue} catalogue
 * @param {string} id
 * @returns {string | undefined} nothing for an item that does not count
 */
export function effectText(catalogue, id) {
  const file = catalogue.completion();
  const effect = file && effectOf(file, id);
  if (!effect) return undefined;
  if (effect.kind === "set") return `${effect.size} of these count 1%`;
  if (effect.kind === "parts") return `Counts ${effect.weight}% when both parts are done`;
  if (effect.kind !== "shared") return `Counts ${effect.weight}%`;
  const names = effect.others.map((other) => {
    const unmapped = file.unmapped.find((item) => item.id === other);
    return catalogue.item(other)?.name ?? unmapped?.name ?? "another item";
  });
  return `Counts ${effect.weight}%, shared with ${names.join(", ")}`;
}
