import { div, input, label, p } from "fiorejs";
import { NAME_LENGTH } from "../rules/records.js";

/**
 * A text field for a name, which is kept on Enter or when the focus leaves. Escape puts the old name back.
 *
 * @param {{ id: string, text: string, value: string, key: string, placeholder?: string, isRequired?: boolean }} field
 * @param {(name: string) => void} keep called with a changed name
 * @param {() => void} [finish] called after Enter and Escape
 */
export function editableName({ id, text, value, key, placeholder = "", isRequired = false }, keep, finish) {
  const error = p.props({ id: `${id}-error`, className: "hk-field-error", role: "alert", hidden: true }).create(
    "Enter a name.",
  );
  const field = input
    .props({ id, type: "text", value, placeholder, maxLength: NAME_LENGTH, autocomplete: "off" })
    .attrs({ "aria-describedby": error.id })
    .on({
      keydown: (event) => {
        if (event.key === "Enter") {
          // Otherwise the key also presses the button that gets the focus.
          event.preventDefault();
          if (tryToKeep()) finish?.();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          field.value = value;
          showError(false);
          finish?.();
        }
      },
      blur: () => {
        if (!tryToKeep()) {
          field.value = value;
          showError(false);
        }
      },
    })
    .create();
  field.dataset.key = key;

  function tryToKeep() {
    const name = field.value.trim();
    const isMissing = isRequired && name === "";
    showError(isMissing);
    if (isMissing) return false;
    if (name !== value) {
      value = name;
      keep(name);
    }
    return true;
  }

  /** @param {boolean} isShown */
  function showError(isShown) {
    error.hidden = !isShown;
    field.setAttribute("aria-invalid", String(isShown));
  }

  return div.props({ className: "hk-field" }).create([label.attrs({ for: id }).create(text), field, error]);
}
