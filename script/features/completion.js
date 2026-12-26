import { a, details, div, h3, img, label, li, p, progress as progressBar, section, span, summary, ul } from "fiorejs";
import { gameCompletion } from "../rules/completion.js";
import { action } from "../ui/action.js";
import { doneBox, effectText, syncDone } from "../ui/item.js";

/** @import { App, CatalogueGroup, CatalogueItem } from "../types.d.ts" */

const MAXIMUM = 112;

/** @param {App} app */
export function init(app) {
  const { catalogue, progress, shell } = app;
  const figure = section.props({ className: "hk-figure" }).create();
  const list = section.props({ className: "hk-checklist" }).create();
  const source = p.props({ className: "hk-muted" }).create();
  /** The counts of the shown groups. @type {{ group: CatalogueGroup, count: HTMLElement }[]} */
  let counts = [];
  /** @type {Set<string>} */
  const opened = new Set();

  catalogue.subscribe(() => {
    showFigure();
    showList();
    showSource();
  });
  progress.subscribe(({ id }) => {
    showFigure();
    for (const entry of counts) showCount(entry);
    syncDone(list, progress);
    if (id) announce(id);
  });
  showFigure();
  showList();
  shell.addSection("completion", 10, figure);
  shell.addSection("completion", 20, list);
  shell.addSection("completion", 95, source);

  function showFigure() {
    const file = catalogue.completion();
    const heading = h3("Game completion");
    if (!file) {
      shell.setLinkLabel("completion", "Completion");
      figure.replaceChildren(
        heading,
        ...catalogue.completionState() === "loading" ? [p("Loading…")] : [
          p("Game completion is not available."),
          action("Try again", () => catalogue.loadCompletion()),
        ],
      );
      return;
    }

    const value = gameCompletion(file, progress.isDone);
    shell.setLinkLabel("completion", `Completion ${value}%`);
    const bar = progressBar.props({ max: MAXIMUM, value }).attrs({
      "aria-label": "Game completion",
      "aria-valuetext": `${value}% of ${MAXIMUM}%`,
    }).create();
    figure.replaceChildren(
      heading,
      p([span.props({ className: "hk-figure-value" }).create(`${value}%`), ` of ${MAXIMUM}%`]),
      bar,
    );
  }

  function showList() {
    counts = [];
    const state = catalogue.markersState();
    if (state !== "loaded") {
      list.replaceChildren(
        ...state === "loading" ? [p("Loading items…")] : [
          p("The items did not load."),
          action("Try again", () => catalogue.loadMarkers()),
        ],
      );
      return;
    }

    const counted = new Set(catalogue.completion()?.entries.flatMap(({ items }) => items));
    const [counting, other] = [true, false].map((wanted) =>
      catalogue.groups().filter(({ items }) => items.some(({ id }) => counted.has(id)) === wanted)
    );
    list.replaceChildren(
      ...counting?.length ? [h3("With items that count towards 112%"), ...counting.map(groupNode)] : [],
      ...other?.length ? [h3("Other map items"), ...other.map(groupNode)] : [],
    );
  }

  /** @param {CatalogueGroup} group */
  function groupNode(group) {
    const count = span.props({ className: "hk-count" }).create();
    const rows = ul.props({ className: "hk-rows" }).create();
    const entry = { group, count };
    counts.push(entry);
    showCount(entry);
    const node = details.props({ className: "hk-group" }).on({
      toggle: () => {
        if (node.open) {
          opened.add(group.id);
          // Created when they are needed, because one group alone has 245 rows.
          if (rows.childElementCount === 0) rows.append(...group.items.map(itemRow));
        } else opened.delete(group.id);
      },
    }).create([
      summary([
        ...group.icon ? [img.props({ src: group.icon, alt: "", width: 20, height: 20 }).create()] : [],
        span.props({ className: "hk-group-name" }).create(group.name),
        count,
      ]),
      ...group.state === "failed" ? [action("Try again", () => catalogue.loadMarkers())] : [],
      rows,
    ]);
    node.open = opened.has(group.id);
    return node;
  }

  /** @param {{ group: CatalogueGroup, count: HTMLElement }} entry */
  function showCount({ group, count }) {
    count.textContent = group.state === "failed" ? "Not loaded" : countText(group);
  }

  /** @param {CatalogueGroup} group */
  function countText({ items }) {
    return `${items.filter(({ id }) => progress.isDone(id)).length} of ${items.length}`;
  }

  /** @param {CatalogueItem} item */
  function itemRow({ id, name, coordinates }) {
    const effect = effectText(catalogue, id);
    return li([
      label.props({ className: "hk-check" }).create([doneBox(app, id), name]),
      div.props({ className: "hk-row-foot" }).create([
        ...effect ? [span.props({ className: "hk-effect" }).create(effect)] : [],
        coordinates
          ? action("Show on map", () => app.showItem(id), { name: `Show ${name} on map`, className: "hk-link" })
          : span.props({ className: "hk-muted" }).create("Not on the map"),
      ]),
    ]);
  }

  function showSource() {
    const [entry] = Object.values(catalogue.completion()?.sources ?? {});
    source.replaceChildren(
      ...entry
        ? [
          "Source of the percentages: ",
          a.props({ href: entry.url, rel: "noopener noreferrer", target: "_blank" }).create(entry.title),
        ]
        : [],
    );
  }

  /** @param {string} id */
  function announce(id) {
    const item = catalogue.item(id);
    const group = catalogue.groups().find(({ items }) => items.some((other) => other.id === id));
    if (!item || !group) return;
    const file = catalogue.completion();
    const result = file && effectText(catalogue, id)
      ? `Game completion ${gameCompletion(file, progress.isDone)}%.`
      : `${group.name} ${countText(group)}.`;
    shell.announce(`${item.name} ${progress.isDone(id) ? "done" : "not done"}. ${result}`);
  }
}
