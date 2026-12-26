import { DivIcon, LayerGroup, Marker, Polygon } from "leaflet";
import { div, input, label, li, p, section as sectionTag, span, ul } from "fiorejs";
import { isInside, shareOf } from "../rules/sections.js";
import { action } from "../ui/action.js";
import { fetchData } from "../util.js";

/** @import { App, CatalogueItem, Section } from "../types.d.ts" */

/** @typedef {{ section: Section, items: CatalogueItem[], count: HTMLElement, share: HTMLElement, name: HTMLElement }} Row */

/** @param {App} app */
export function init({ map, shell, catalogue, progress }) {
  const node = sectionTag.props({ className: "hk-section-list" }).create();
  /** @type {Section[] | undefined} */
  let sections;
  let isFailed = false;
  /** @type {Row[]} */
  let rows = [];
  /** @type {Map<string, LayerGroup>} */
  const overlays = new Map();

  shell.addSection("sections", 10, node);
  catalogue.subscribe(show);
  progress.subscribe(() => rows.forEach(update));
  load();

  async function load() {
    isFailed = false;
    show();
    try {
      sections = await fetchData("assets/data/sections.json");
    } catch {
      isFailed = true;
    }
    show();
  }

  function show() {
    const intro = p("Share of map items done in each section. This is not the game completion.");
    if (!sections) {
      node.replaceChildren(
        intro,
        ...isFailed ? [p("Sections did not load."), action("Try again", load)] : [p("Loading…")],
      );
      return;
    }
    if (sections.length === 0) {
      node.replaceChildren(p("No sections are defined for this map."));
      return;
    }

    const tracked = catalogue.groups().filter(({ trackable }) => trackable).flatMap(({ items }) => items);
    const focusedId = document.activeElement?.id;
    for (const overlay of overlays.values()) overlay.remove();
    const shown = new Set(overlays.keys());
    overlays.clear();
    rows = sections.map((section) => ({
      section,
      items: tracked.filter(({ coordinates }) => coordinates && isInside(coordinates, section.outline)),
      count: span.props({ className: "hk-muted" }).create(),
      share: span.props({ className: "hk-count" }).create(),
      name: span.props({ className: "hk-section-share" }).create(),
    }));
    node.replaceChildren(
      intro,
      ul.props({ className: "hk-rows" }).create(rows.map((row) => rowNode(row, shown.has(row.section.id)))),
      p.props({ className: "hk-muted" }).create(
        "Not included: battles, NPCs, geo deposits, shortcuts, misc flags, and items outside every section.",
      ),
    );
    for (const row of rows) {
      update(row);
      if (shown.has(row.section.id)) draw(row);
    }
    if (focusedId?.startsWith("section-")) document.getElementById(focusedId)?.focus();
  }

  /**
   * @param {Row} row
   * @param {boolean} checked
   */
  function rowNode(row, checked) {
    const { id, name } = row.section;
    const box = input.props({ type: "checkbox", id: `section-${id}`, checked }).on({
      change: () => {
        if (box.checked) draw(row);
        else {
          overlays.get(id)?.remove();
          overlays.delete(id);
        }
      },
    }).create();
    return li([
      label.props({ className: "hk-check" }).create([
        box,
        div.props({ className: "hk-row-name" }).create([name, row.count]),
        row.share,
      ]),
    ]);
  }

  /** @param {Row} row */
  function update({ items, count, share, name }) {
    const state = catalogue.markersState();
    const done = items.filter(({ id }) => progress.isDone(id)).length;
    const isIncomplete = state === "failed" || catalogue.failedCategories().length > 0;
    const isKnown = state === "loaded" && !isIncomplete && items.length > 0;
    count.textContent = isKnown ? `${done} of ${items.length} map items` : "";
    const percentage = isKnown ? `${shareOf(done, items.length)}%` : "";
    share.textContent = percentage ||
      (isIncomplete ? "Incomplete" : state === "loading" ? "Loading…" : "No tracked items");
    name.textContent = percentage && `${percentage} of map items`;
  }

  /** @param {Row} row */
  function draw({ section, name }) {
    const outline = new Polygon(section.outline, {
      pane: "hk-sections",
      className: "hk-section-shape",
      interactive: false,
      dashArray: "8 6",
      weight: 2,
    });
    const title = new Marker(section.label, {
      icon: new DivIcon({
        html: div([span.props({ className: "hk-section-name" }).create(section.name), name]),
        className: "hk-section-title",
        iconSize: [200, 48],
      }),
      pane: "hk-section-names",
      interactive: false,
      keyboard: false,
    });
    overlays.set(section.id, new LayerGroup([outline, title]).addTo(map));
  }
}
