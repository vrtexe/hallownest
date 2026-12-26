import { button } from "fiorejs";

/**
 * A button of a panel or a popup.
 *
 * @param {string} text
 * @param {() => void} run
 * @param {{ name?: string, key?: string, className?: string, disabled?: boolean, describedBy?: string }} [options]
 *   `name` is the accessible name when the text alone does not tell the object. `key` lets `replaceContent` find
 *   the button again.
 */
export function action(text, run, { name, key, className = "", disabled = false, describedBy } = {}) {
  const element = button.props({ type: "button", className, disabled }).on({ click: () => run() }).create(text);
  if (name) element.setAttribute("aria-label", name);
  if (describedBy) element.setAttribute("aria-describedby", describedBy);
  if (key) element.dataset.key = key;
  return element;
}

/**
 * Replace the content of an element. The focus moves to the new element with the same `data-key`, or else to the
 * first of `fallbacks` that exists.
 *
 * @param {HTMLElement} container
 * @param {Node[]} content
 * @param {string[]} [fallbacks] keys
 */
export function replaceContent(container, content, fallbacks = []) {
  const focused = document.activeElement;
  const hadFocus = focused instanceof HTMLElement && container.contains(focused) && focused !== container;
  container.replaceChildren(...content);
  if (!hadFocus) return;

  for (const key of [focused.dataset.key ?? "", ...fallbacks]) {
    const target = container.querySelector(`[data-key="${CSS.escape(key)}"]:not(:disabled)`);
    if (target instanceof HTMLElement) {
      target.focus({ preventScroll: true });
      return;
    }
  }
}

/**
 * Whether the player is typing in an element, so that it must not be replaced.
 *
 * @param {HTMLElement} container
 */
export function isTyping(container) {
  return container.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement &&
    document.activeElement.type === "text";
}
