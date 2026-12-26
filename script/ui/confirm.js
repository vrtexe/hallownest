import { dialog, div, p } from "fiorejs";
import { action } from "./action.js";

/**
 * Ask before something that cannot be undone. The focus returns to the control that had it.
 *
 * @param {{ text: string, confirm: string, keep: string, isDanger?: boolean }} question
 * @returns {Promise<boolean>}
 */
export function confirm({ text, confirm, keep, isDanger = true }) {
  const { promise, resolve } = Promise.withResolvers();
  const element = dialog
    .props({ className: "hk-confirm" })
    .attrs({ "aria-labelledby": "confirm-text" })
    .on({
      close: () => {
        element.remove();
        resolve(element.returnValue === "yes");
      },
    })
    .create([
      p.props({ id: "confirm-text" }).create(text),
      div.props({ className: "hk-actions" }).create([
        action(keep, () => element.close()),
        action(confirm, () => element.close("yes"), { className: isDanger ? "hk-danger" : "hk-primary" }),
      ]),
    ]);
  document.body.append(element);
  element.showModal();
  return promise;
}
