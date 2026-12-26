import { button, div, p } from "fiorejs";

/** @import { Notice, Panel, Shell } from "./types.d.ts" */

/** @typedef {{ id: string | undefined, rank: number, arrival: number, element: HTMLElement }} ShownNotice */

/** @type {Record<Panel, string>} */
const PANEL_NAMES = { completion: "Completion", sections: "Sections", plans: "Plans" };
const PANELS = /** @type {Panel[]} */ (Object.keys(PANEL_NAMES));

/** @type {Notice["kind"][]} */
const NOTICE_ORDER = ["save-failed", "error", "message"];
const MESSAGE_TIME = 5000;

/**
 * The parts of the page that every feature uses.
 *
 * @param {Document} document
 * @returns {Shell}
 */
export function createShell(document) {
  const noticeLine = findRegion("notices");
  const liveRegion = findRegion("announcements");
  const panelRegion = findRegion("panel");
  const sizeButton = findRegion("panel-size");

  /**
   * The sections of each panel in the order of the page.
   *
   * @type {Record<Panel, { order: number, node: HTMLElement }[]>}
   */
  const sections = { completion: [], sections: [], plans: [] };
  const openedWithoutHash = location.hash === "";
  /** @type {Panel | undefined} */
  let shownPanel;

  addEventListener("hashchange", showPanel);
  findRegion("panel-close").addEventListener("click", () => openPanel(null));
  sizeButton.addEventListener("click", () => setExpanded(!panelRegion.classList.contains("hk-expanded")));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector(":modal") && shownPanel) {
      openPanel(null);
    }
  });

  /** @param {string} id */
  function findRegion(id) {
    return /** @type {HTMLElement} */ (document.getElementById(id));
  }

  /** @type {Shell["addSection"]} */
  function addSection(panel, order, node) {
    const siblings = sections[panel];
    const entry = { order, node };
    siblings.push(entry);
    siblings.sort((a, b) => a.order - b.order);
    findRegion(`panel-${panel}`).insertBefore(node, siblings[siblings.indexOf(entry) + 1]?.node ?? null);
    if (siblings.length > 1) return;

    findRegion("panel-links").hidden = false;
    findRegion(`link-${panel}`).hidden = false;
    const isWide = matchMedia("(min-width: 1024px)").matches;
    if (panel === "completion" && openedWithoutHash && location.hash === "" && isWide) {
      // Replaced, so Back leaves the page instead of opening the panel again.
      history.replaceState(null, "", "#completion");
    }
    showPanel();
  }

  /** @type {Shell["setLinkLabel"]} */
  function setLinkLabel(panel, text) {
    findRegion(`link-${panel}`).textContent = text;
  }

  /** @type {Shell["openPanel"]} */
  function openPanel(panel) {
    location.hash = panel ?? "map";
    showPanel();
    setExpanded(false);
    if (!panel) findRegion("map").focus();
  }

  /** Show the panel that the hash names, once it has a section. */
  function showPanel() {
    const named = PANELS.find((panel) => location.hash === `#${panel}` && sections[panel].length > 0);
    if (named === shownPanel) return;

    shownPanel = named;
    panelRegion.hidden = !named;
    if (named) findRegion("panel-name").textContent = PANEL_NAMES[named];
    setExpanded(false);
    for (const panel of PANELS) {
      findRegion(`panel-${panel}`).hidden = panel !== named;
      const link = findRegion(`link-${panel}`);
      // The browser focuses the map when the current link is followed.
      link.setAttribute("href", panel === named ? "#map" : `#${panel}`);
      if (panel === named) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }

  /** @param {boolean} expanded */
  function setExpanded(expanded) {
    panelRegion.classList.toggle("hk-expanded", expanded);
    sizeButton.textContent = expanded ? "Shrink" : "Expand";
  }

  /**
   * The notices in the order of the page.
   *
   * @type {ShownNotice[]}
   */
  const shown = [];
  let arrivals = 0;

  /** @param {string} text */
  function announce(text) {
    // Emptied first, so a screen reader reads a repeated text again.
    liveRegion.replaceChildren();
    liveRegion.append(text);
  }

  /** @param {Notice} notice */
  function notify({ kind, text, id, actions = [] }) {
    const isMessage = kind === "message";
    const element = div
      .props({ className: "hk-notice", role: isMessage ? null : "alert" })
      .create([
        p.create(text),
        ...actions.map(({ label, run }) => button.props({ type: "button" }).on({ click: () => run() }).create(label)),
        ...isMessage ? [] : [button.props({ type: "button" }).on({ click: remove }).create("Dismiss")],
      ]);

    const replaced = id === undefined ? undefined : shown.find((other) => other.id === id);
    const entry = { id, rank: NOTICE_ORDER.indexOf(kind), arrival: replaced?.arrival ?? arrivals++, element };
    const focused = replaced ? [...replaced.element.querySelectorAll("button")].findIndex(isFocused) : -1;
    if (replaced) take(replaced);
    shown.push(entry);
    shown.sort((a, b) => a.rank - b.rank || a.arrival - b.arrival);
    noticeLine.insertBefore(element, shown[shown.indexOf(entry) + 1]?.element ?? null);
    element.querySelectorAll("button")[focused]?.focus();

    if (isMessage) {
      announce(text);
      removeAfterRest(element, remove);
    }

    function remove() {
      take(entry);
    }
    return remove;
  }

  /** @param {ShownNotice} entry */
  function take(entry) {
    const index = shown.indexOf(entry);
    if (index >= 0) shown.splice(index, 1);
    entry.element.remove();
  }

  /** @param {Element} element */
  function isFocused(element) {
    return element === document.activeElement;
  }

  /**
   * Remove a message once neither the pointer nor the focus was on it for the time of a message.
   *
   * @param {HTMLElement} element
   * @param {() => void} remove
   */
  function removeAfterRest(element, remove) {
    let timer = 0;
    // Not `:hover`: a touch screen keeps that after the finger has left.
    let isUnderPointer = false;

    function restart() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!isUnderPointer && !element.contains(document.activeElement)) remove();
      }, MESSAGE_TIME);
    }

    element.addEventListener("pointerenter", () => isUnderPointer = true);
    element.addEventListener("pointerleave", () => {
      isUnderPointer = false;
      restart();
    });
    element.addEventListener("focusout", restart);
    restart();
  }

  return { addSection, setLinkLabel, notify, announce, openPanel };
}
