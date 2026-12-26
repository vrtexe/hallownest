import { DivIcon, LayerGroup, Marker, Popup } from "leaflet";
import { div, h3, img, label, li, p, span, ul } from "fiorejs";
import { stackPoints } from "../rules/stacks.js";
import { action } from "../ui/action.js";
import { doneBox, effectText, syncDone } from "../ui/item.js";
import { centreOn, coveredSpace } from "../ui/view.js";

/** @import { App, CatalogueItem, Category, Coordinates } from "../types.d.ts" */

/** @typedef {CatalogueItem & { coordinates: Coordinates, category: Category }} MapItem */

const MARKER_SIZE = 28;
const STACK_SIZE = 32;
/** The zoom at which an item shown from a panel can be told apart from its neighbours. */
const ITEM_ZOOM = 5;

/** @param {App} app */
export function init(app) {
  const { map, catalogue, progress, shell } = app;
  const layer = new LayerGroup().addTo(map);
  /** @type {{ element: HTMLElement, items: MapItem[] }[]} */
  let drawn = [];
  /** @type {Popup | undefined} */
  let popup;
  /** @type {Element | null} */
  let returnTo = null;
  let solveMissing = () => {};

  catalogue.subscribe(() => {
    draw();
    reportMissing();
  });
  progress.subscribe(() => {
    markDone();
    const content = popup?.getElement();
    if (content) syncDone(content, progress);
  });
  map.on("zoomend", draw);
  map.on("popupclose", () => {
    // Without the fade the popup has already left the page, and its focus with it.
    const hadFocus = document.activeElement === document.body ||
      popup?.getElement()?.contains(document.activeElement);
    popup = undefined;
    if (hadFocus) (returnTo?.isConnected ? /** @type {HTMLElement} */ (returnTo) : map.getContainer()).focus();
    returnTo = null;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !popup || document.querySelector(":modal")) return;
    event.preventDefault();
    event.stopPropagation();
    map.closePopup();
  }, { capture: true });
  app.showItem = showItem;
  catalogue.load();

  function draw() {
    layer.clearLayers();
    const zoom = map.getZoom();
    const points = catalogue.items().filter(isOnMap).map((item) => {
      const { x, y } = map.project(item.coordinates, zoom);
      return { x, y, item };
    });
    drawn = stackPoints(points, STACK_SIZE).map((stack) => {
      const items = stack.map(({ item }) => item);
      const first = /** @type {MapItem} */ (items[0]);
      const element = items.length === 1 ? itemFace(first) : span.props({ className: "hk-marker-count" }).create(
        String(items.length),
      );
      const icon = new DivIcon({ html: element, className: "hk-marker", iconSize: [MARKER_SIZE, MARKER_SIZE] });
      const marker = new Marker(first.coordinates, { icon, keyboard: false })
        .on("click", () => open(items))
        .addTo(layer);
      const outer = /** @type {HTMLElement} */ (marker.getElement());
      outer.classList.toggle("hk-stack", items.length > 1);
      if (items.length === 1) outer.style.setProperty("--hk-ring", first.category.color);
      return { element: outer, items };
    });
    markDone();
  }

  function markDone() {
    for (const { element, items } of drawn) {
      element.classList.toggle("hk-done", items.every(({ id }) => progress.isDone(id)));
    }
  }

  /** @param {MapItem[]} items */
  function open(items) {
    const { left, bottom } = coveredSpace(map);
    const [first] = items;
    if (!first) return;
    popup = new Popup(first.coordinates, {
      className: "hk-popup",
      minWidth: 200,
      maxWidth: 280,
      offset: [0, -MARKER_SIZE / 2],
      autoPanPaddingTopLeft: [left + 8, 8],
      autoPanPaddingBottomRight: [56, bottom + 8],
      closeButtonLabel: "Close",
      content: items.length === 1 ? itemContent(first) : stackContent(items),
    });
    const opened = popup;
    opened.openOn(map);
    // Closing the popup before this one clears `popup`.
    popup = opened;
  }

  /** @param {MapItem} item */
  function itemContent(item) {
    return div([
      h3(item.name),
      p.props({ className: "hk-muted" }).create(item.group),
      label.props({ className: "hk-check" }).create([doneBox(app, item.id), "Done"]),
      ...effectLine(item),
    ]);
  }

  /** @param {MapItem} item */
  function effectLine(item) {
    if (!catalogue.completion()) return [];
    const effect = effectText(catalogue, item.id);
    return [
      p.props({ className: effect ? "hk-effect" : "hk-muted" }).create(effect ?? "Does not count towards 112%"),
    ];
  }

  /** @param {MapItem[]} items */
  function stackContent(items) {
    const canZoom = map.getZoom() < map.getMaxZoom() &&
      items.some(({ coordinates }) => String(coordinates) !== String(items[0]?.coordinates));
    return div([
      h3(`${items.length} items`),
      ul.props({ className: "hk-stack-items", tabIndex: 0 }).attrs({ "aria-label": "Items at this place" }).create(
        items.map((item) =>
          li([
            label.props({ className: "hk-check" }).create([doneBox(app, item.id), item.name]),
            p.props({ className: "hk-muted" }).create(item.group),
            ...effectText(catalogue, item.id) ? effectLine(item) : [],
          ])
        ),
      ),
      ...canZoom ? [action("Zoom in here", () => zoomTo(items))] : [],
    ]);
  }

  /** @param {MapItem[]} items */
  function zoomTo(items) {
    const { left, bottom } = coveredSpace(map);
    const zoom = map.getZoom();
    map.closePopup();
    const bounds = /** @type {Coordinates[]} */ (items.map(({ coordinates }) => coordinates));
    const wanted = map.getBoundsZoom(bounds, false, [left + 80, bottom + 80]);
    const middle = /** @type {Coordinates} */ ([0, 1].map((axis) => {
      const parts = bounds.map((place) => place[axis] ?? 0);
      return (Math.min(...parts) + Math.max(...parts)) / 2;
    }));
    centreOn(map, middle, Math.min(map.getMaxZoom(), Math.max(zoom + 1, wanted)));
  }

  /** @type {App["showItem"]} */
  function showItem(id) {
    const item = catalogue.item(id);
    if (!item || !isOnMap(item)) return;

    const from = document.activeElement;
    // The bottom sheet goes back to its small size.
    for (const panel of /** @type {const} */ (["completion", "sections", "plans"])) {
      if (location.hash === `#${panel}`) shell.openPanel(panel);
    }
    centreOn(map, item.coordinates, ITEM_ZOOM);
    open([item]);
    returnTo = from;
    popup?.getElement()?.querySelector("input")?.focus();
  }

  function reportMissing() {
    solveMissing();
    const failed = catalogue.failedCategories().map(({ name }) => name);
    if (catalogue.markersState() !== "failed" && failed.length === 0) return;
    solveMissing = shell.notify({
      id: "markers",
      kind: "error",
      text: failed.length > 0 ? `Some markers did not load: ${failed.join(", ")}.` : "The markers did not load.",
      actions: [{ label: "Try again", run: () => catalogue.loadMarkers() }],
    });
  }
}

/**
 * @param {CatalogueItem} item
 * @returns {item is MapItem}
 */
function isOnMap(item) {
  return item.coordinates !== undefined;
}

/** @param {MapItem} item */
function itemFace({ category }) {
  /** @type {HTMLImageElement} */
  const picture = img.props({ src: category.icon, alt: "", draggable: false }).on({ error: () => picture.remove() })
    .create();
  return picture;
}
