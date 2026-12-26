import { input, p, section } from "fiorejs";
import { FILE_LIMIT, planFileName, progressFileName, readFile } from "../rules/transfer.js";
import { gameCompletion } from "../rules/completion.js";
import { action } from "../ui/action.js";
import { confirm } from "../ui/confirm.js";
import { download } from "../ui/save-notices.js";

/**
 * @import { App } from "../types.d.ts"
 * @import { FileProblem } from "../rules/transfer.js"
 */

/** @param {App} app */
export function init({ shell, plans, progress, catalogue }) {
  const progressPart = filePart("Import progress", importProgress);
  shell.addSection(
    "completion",
    90,
    section.props({ className: "hk-files" }).create([
      action("Export progress", () => download(progressFileName(new Date()), toText(progress.record()))),
      ...progressPart,
    ]),
  );

  const exportPlan = action("Export plan", () => {
    const plan = plans.active();
    if (plan) download(planFileName(plan.name), toText(plan));
  });
  shell.addSection(
    "plans",
    40,
    section.props({ className: "hk-files" }).create([exportPlan, ...filePart("Import plan", importPlan)]),
  );
  plans.subscribe(showExport);
  showExport();

  function showExport() {
    exportPlan.hidden = !plans.active();
  }

  /** @param {string} text */
  function importPlan(text) {
    const result = readFile(text, "plan");
    if (!result.ok) return problemText(result.reason, "plan");
    plans.add(result.data);
    shell.notify({ kind: "message", text: "Plan imported" });
  }

  /** @param {string} text */
  async function importProgress(text) {
    const result = readFile(text, "progress");
    if (!result.ok) return problemText(result.reason, "progress");
    const file = catalogue.completion();
    if (!file || catalogue.markersState() !== "loaded" || catalogue.failedCategories().length > 0) {
      return "The items of the map did not load, so the file cannot be checked. Nothing was changed. Try again later.";
    }

    const known = new Set(result.data.done.filter((id) => catalogue.item(id)));
    const unknown = result.data.done.length - known.size;
    const own = new Set(progress.record().done);
    const isAgreed = await confirm({
      text: `Replace your progress? You have ${own.size} ${own.size === 1 ? "item" : "items"} done ` +
        `(${gameCompletion(file, (id) => own.has(id))}%). The file has ${known.size} ` +
        `(${gameCompletion(file, (id) => known.has(id))}%).` +
        (unknown === 0
          ? ""
          : unknown === 1
          ? " 1 item in the file is unknown and will be skipped."
          : ` ${unknown} items in the file are unknown and will be skipped.`),
      confirm: "Replace progress",
      keep: "Keep current progress",
    });
    if (!isAgreed) return;
    progress.replace(known);
    shell.notify({ kind: "message", text: "Progress imported" });
  }
}

/** @param {object} record */
function toText(record) {
  return JSON.stringify(record, null, 2) + "\n";
}

/**
 * A button that opens the file picker, with its message.
 *
 * @param {string} text
 * @param {(text: string) => string | void | Promise<string | void>} read returns what went wrong
 */
function filePart(text, read) {
  const message = p.props({ className: "hk-field-error", role: "alert" }).create();
  const picker = input
    .props({ type: "file", accept: ".json,application/json", hidden: true })
    .on({
      change: async () => {
        const [file] = picker.files ?? [];
        if (!file) return;
        message.textContent = "Reading file…";
        const kind = text === "Import plan" ? "plan" : "progress";
        const problem = file.size > FILE_LIMIT ? problemText("invalid", kind) : await read(await file.text());
        message.textContent = problem ?? "";
        // The same file can be chosen again.
        picker.value = "";
      },
    })
    .create();
  picker.setAttribute("aria-label", text);
  return [action(text, () => picker.click()), picker, message];
}

/**
 * @param {FileProblem} reason
 * @param {"plan" | "progress"} kind
 */
function problemText(reason, kind) {
  if (reason === "other-kind") {
    return kind === "plan"
      ? "This file holds progress, not a plan. Import it in Completion."
      : "This file holds a plan, not progress. Import it in Plans.";
  }
  if (reason === "newer") {
    return "This file was made by a newer version of this app. Nothing was changed. Reload the page and try again.";
  }
  return `This file could not be read as ${kind === "plan" ? "a plan" : "progress"}. Nothing was changed. ` +
    "Choose a file exported from this app.";
}
