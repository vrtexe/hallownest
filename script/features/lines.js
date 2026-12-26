import { CircleMarker, DivIcon, LayerGroup, Marker, Polyline } from "leaflet";
import { button, div, h3, li, ol, p, section, span } from "fiorejs";
import { addLine, changeLine, deleteLine } from "../rules/plans.js";
import { createId, toCoordinates } from "../rules/records.js";
import { action, replaceContent } from "../ui/action.js";
import { confirm } from "../ui/confirm.js";
import { startPlacement } from "../ui/placement.js";

/** @import { App, Coordinates, Line } from "../types.d.ts" */

const TOO_SHORT = "A line needs at least 2 points.";

/** @param {App} app */
export function init(app) {
  const { map, plans, shell } = app;
  const node = section.props({ className: "hk-lines" }).create();
  const layer = new LayerGroup().addTo(map);
  const draft = new LayerGroup().addTo(map);
  /** @type {string | undefined} */
  let selected;
  let isDragging = false;
  let stopPlacing = () => {};
  /** @type {string | undefined} */
  let shownPlan;

  show();
  plans.subscribe(() => {
    if (plans.active()?.id !== shownPlan) stopPlacing();
    if (!isDragging) show();
  });
  shell.addSection("plans", 30, node);

  function show() {
    const plan = plans.active();
    shownPlan = plan?.id;
    node.hidden = !plan;
    layer.clearLayers();
    if (!plan) return;
    if (!plan.lines.some(({ id }) => id === selected)) selected = undefined;

    replaceContent(node, [
      div.props({ className: "hk-section-head" }).create([
        h3("Lines"),
        action("Draw line", () => draw(plan.id), { key: "add" }),
      ]),
      plan.lines.length === 0
        ? p.props({ className: "hk-muted" }).create("No lines yet.")
        : ol.props({ className: "hk-rows" }).create(plan.lines.map((line, index) => row(plan.id, line, index + 1))),
    ], [`row-${selected}`, "add"]);
    for (const line of plan.lines) shape(plan.id, line);
  }

  /**
   * @param {string} planId
   * @param {Line} line
   * @param {number} number
   */
  function row(planId, { id, points }, number) {
    const isSelected = id === selected;
    const head = button.props({ type: "button", className: "hk-row-head" }).attrs({ "aria-expanded": isSelected }).on({
      click: () => {
        selected = isSelected ? undefined : id;
        show();
      },
    }).create([
      span.props({ className: "hk-row-name" }).create(`Line ${number}`),
      span.props({ className: "hk-count" }).create(`${points.length} points`),
    ]);
    head.dataset.key = `row-${id}`;
    if (!isSelected) return li([head]);

    const isShort = points.length === 2;
    return li.props({ className: "hk-selected" }).create([
      head,
      div.props({ className: "hk-actions" }).create([
        action("Add points", () => extend(planId, id, number), {
          name: `Add points to line ${number}`,
          key: `more-${id}`,
        }),
        action("Delete line", () => removeLine(planId, id, number), { name: `Delete line ${number}` }),
      ]),
      ol.props({ className: "hk-rows hk-points" }).create(points.map((_, index) => {
        const object = `point ${index + 1} of line ${number}`;
        return li([
          span.props({ className: "hk-row-name" }).create(`Point ${index + 1}`),
          action("Move", () => movePoint(planId, id, index, object), {
            name: `Move ${object}`,
            key: `move-${id}-${index}`,
          }),
          action("Delete", () => removePoint(planId, id, index, object), {
            name: `Delete ${object}`,
            key: `delete-${id}-${index}`,
            disabled: isShort,
            describedBy: isShort ? "line-too-short" : undefined,
          }),
        ]);
      })),
      ...isShort ? [p.props({ id: "line-too-short", className: "hk-muted" }).create(TOO_SHORT)] : [],
    ]);
  }

  /**
   * @param {string} planId
   * @param {Line} line
   */
  function shape(planId, { id, points }) {
    const isSelected = id === selected;
    const width = isSelected ? 6 : 4;
    const strokes = [
      stroke(points, { className: "hk-line-edge", weight: width + 2 }),
      stroke(points, { className: "hk-line", weight: width }),
    ];
    // Wider than the line, so that a finger can select it.
    const target = stroke(points, { className: "hk-line-target", weight: 20, interactive: true });
    target.on("click", () => {
      selected = id;
      shell.openPanel("plans");
      show();
      focus(`row-${id}`);
    });
    for (const part of [...strokes, target]) part.addTo(layer);
    if (!isSelected) return;

    points.forEach((point, index) => {
      const icon = new DivIcon({ className: "hk-handle", iconSize: [24, 24] });
      const handle = new Marker(point, { icon, pane: "hk-checkpoints", draggable: true, keyboard: false });
      const placed = () => points.with(index, toCoordinates(handle.getLatLng()));
      handle.on("dragstart", () => isDragging = true);
      handle.on("drag", () => strokes.forEach((part) => part.setLatLngs(placed())));
      handle.on("dragend", () => {
        isDragging = false;
        const place = toCoordinates(handle.getLatLng());
        changePoints(planId, id, (newest) => newest.map((old, at) => at === index ? place : old));
        show();
      });
      handle.addTo(layer);
    });
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {(points: Coordinates[]) => Coordinates[]} change
   */
  function changePoints(planId, id, change) {
    plans.update(planId, (plan) => changeLine(plan, id, change));
  }

  /** @param {string} planId */
  function draw(planId) {
    const id = createId();
    /** @type {Coordinates | undefined} */
    let first;
    const points = () => plans.active()?.lines.find((line) => line.id === id)?.points.length ?? (first ? 1 : 0);
    const before = selected;
    selected = undefined;
    show();
    stopPlacing = startPlacement(app, {
      prompt: () => `Select a place on the map for point ${points() + 1} of the line.`,
      place: (coordinates) => {
        if (!first) {
          first = coordinates;
          new CircleMarker(coordinates, { pane: "hk-lines", radius: 5, className: "hk-line-start", interactive: false })
            .addTo(draft);
        } else if (points() === 1) {
          const start = first;
          draft.clearLayers();
          plans.update(planId, (plan) => addLine(plan, { id, points: [start, coordinates] }));
        } else {
          changePoints(planId, id, (newest) => [...newest, coordinates]);
        }
        shell.announce(`Point ${points()} placed.`);
      },
      finish: () => {
        draft.clearLayers();
        if (points() === 1) shell.notify({ kind: "message", text: TOO_SHORT });
        selected = points() >= 2 ? id : before;
        show();
        focus(`row-${id}`);
      },
    });
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {number} number
   */
  function extend(planId, id, number) {
    const points = () => plans.active()?.lines.find((line) => line.id === id)?.points.length ?? 0;
    stopPlacing = startPlacement(app, {
      prompt: () => `Select a place on the map for point ${points() + 1} of line ${number}.`,
      place: (coordinates) => {
        changePoints(planId, id, (newest) => [...newest, coordinates]);
        shell.announce(`Point ${points()} placed.`);
      },
      finish: () => focus(`more-${id}`),
    });
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {number} index
   * @param {string} object
   */
  function movePoint(planId, id, index, object) {
    stopPlacing = startPlacement(app, {
      prompt: () => `Select the new place for ${object}.`,
      isSingle: true,
      place: (coordinates) => {
        changePoints(planId, id, (newest) => newest.map((old, at) => at === index ? coordinates : old));
        shell.announce("Point moved.");
      },
      finish: () => focus(`move-${id}-${index}`),
    });
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {number} index
   * @param {string} object
   */
  async function removePoint(planId, id, index, object) {
    const isAgreed = await confirm({
      text: `Delete ${object}? This cannot be undone.`,
      confirm: "Delete point",
      keep: "Keep point",
    });
    if (!isAgreed) return;
    // Another tab can have shortened the line while the question was open.
    changePoints(planId, id, (newest) => newest.length > 2 ? newest.filter((_, at) => at !== index) : newest);
    focus(`move-${id}-${Math.max(0, index - 1)}`);
    shell.notify({ kind: "message", text: "Point deleted." });
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {number} number
   */
  async function removeLine(planId, id, number) {
    const isAgreed = await confirm({
      text: `Delete line ${number}? This cannot be undone.`,
      confirm: "Delete line",
      keep: "Keep line",
    });
    if (!isAgreed) return;
    plans.update(planId, (plan) => deleteLine(plan, id));
    const next = plans.active()?.lines[number - 1] ?? plans.active()?.lines.at(-1);
    focus(`row-${next?.id}`);
    shell.notify({ kind: "message", text: `Line ${number} deleted.` });
  }

  /** @param {string} key */
  function focus(key) {
    const target = node.querySelector(`[data-key="${key}"]`) ?? node.querySelector('[data-key="add"]');
    if (target instanceof HTMLElement) target.focus();
  }
}

/**
 * @param {Coordinates[]} points
 * @param {{ className: string, weight: number, interactive?: boolean }} options
 */
function stroke(points, { className, weight, interactive = false }) {
  return new Polyline(points, { pane: "hk-lines", className, weight, interactive, bubblingPointerEvents: false });
}
