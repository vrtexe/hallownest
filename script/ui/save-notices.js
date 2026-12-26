/** @import { NoticeAction, SavedState, Shell } from "../types.d.ts" */

/**
 * Tell the player what happened to the saved data.
 *
 * @param {Shell} shell
 * @param {{ progress: SavedState, plans: SavedState }} saved
 */
export function watchSaving(shell, { progress, plans }) {
  const states = [progress, plans];
  let solveFailed = () => {};
  let isFailing = false;

  for (const state of states) {
    state.subscribe(({ reason }) => {
      showFailed();
      if (reason === "updated") {
        shell.notify({ id: "updated", kind: "message", text: "Updated with changes from another tab." });
      } else if (reason === "refused") {
        shell.notify({
          id: "refused",
          kind: "error",
          text: "Your last change was not saved, because another tab saved first. " +
            "This tab now shows the newer data. Make the change again.",
        });
      } else if (reason === "active-deleted") {
        shell.notify({ id: "active-deleted", kind: "error", text: "This plan was deleted in another tab." });
      }
    });
  }
  watchUnreadable(progress, "progress", "It has not been changed.");
  watchUnreadable(plans, "plans", "They have not been changed.");

  function showFailed() {
    // An unreadable record has a notice of its own.
    const isFailed = states.some((state) => state.hasUnsaved() && state.unreadable().length === 0);
    if (isFailed === isFailing) return;
    isFailing = isFailed;
    solveFailed();
    if (!isFailed) return;
    solveFailed = shell.notify({
      id: "save-failed",
      kind: "save-failed",
      text: "Your changes are not being saved. Export your progress and plans to keep them.",
      actions: [{
        label: "Try again",
        run: () => {
          for (const state of states) if (state.hasUnsaved()) state.retry();
        },
      }],
    });
  }

  /**
   * @param {SavedState} state
   * @param {string} what
   * @param {string} kept
   */
  function watchUnreadable(state, what, kept) {
    let isShown = false;
    let remove = () => {};
    show();
    state.subscribe(show);

    function show() {
      const isUnreadable = state.unreadable().length > 0;
      if (isUnreadable === isShown) return;
      isShown = isUnreadable;
      remove();
      if (!isUnreadable) return;
      /** @type {NoticeAction[]} */
      const actions = [
        {
          label: "Download saved data",
          run: () => download(`hallownest-unreadable-${what}.txt`, state.unreadable().join("\n")),
        },
        { label: "Start empty", run: () => state.startEmpty() },
      ];
      const text = `Your saved ${what} could not be read. ${kept}`;
      remove = shell.notify({ id: `unreadable-${what}`, kind: "error", text, actions });
    }
  }
}

/**
 * @param {string} name
 * @param {string} text
 */
export function download(name, text) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = name;
  link.click();
  // The browser reads the address after this task.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
