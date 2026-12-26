import { DivIcon, LayerGroup, Marker } from "leaflet";
import { button, div, h3, li, ol, p, section, span } from "fiorejs";
import { addCheckpoint, changeCheckpoint, deleteCheckpoint, shiftCheckpoint } from "../rules/plans.js";
import { createId, toCoordinates } from "../rules/records.js";
import { action, isTyping, replaceContent } from "../ui/action.js";
import { confirm } from "../ui/confirm.js";
import { editableName } from "../ui/editable-name.js";
import { startPlacement } from "../ui/placement.js";
import { centreOn } from "../ui/view.js";

/** @import { App, Checkpoint, Coordinates, PlanRecord } from "../types.d.ts" */

const SHOW_ZOOM = 4;

/** @param {App} app */
export function init(app) {
  const { map, plans, shell } = app;
  const node = section.props({ className: "hk-checkpoints" }).create();
  const layer = new LayerGroup().addTo(map);
  /** @type {string | undefined} */
  let selected;
  let isDragging = false;
  let stopPlacing = () => {};
  /** @type {string | undefined} */
  let shownPlan;

  show();
  plans.subscribe(({ reason }) => {
    if (plans.active()?.id !== shownPlan) stopPlacing();
    if (isDragging) return;
    if (reason !== "changed" && isTyping(node)) node.addEventListener("focusout", () => show(), { once: true });
    else show();
  });
  shell.addSection("plans", 20, node);

  function show() {
    const plan = plans.active();
    shownPlan = plan?.id;
    node.hidden = !plan;
    layer.clearLayers();
    if (!plan) return;
    if (!plan.checkpoints.some(({ id }) => id === selected)) selected = undefined;

    replaceContent(node, [
      div.props({ className: "hk-section-head" }).create([
        h3("Checkpoints"),
        action("Add checkpoints", () => add(plan.id), { key: "add" }),
      ]),
      plan.checkpoints.length === 0
        ? p.props({ className: "hk-muted" }).create("No checkpoints yet.")
        : ol.props({ className: "hk-rows" }).create(
          plan.checkpoints.map((checkpoint, index) => row(plan, checkpoint, index + 1)),
        ),
    ], [`row-${selected}`, "add"]);
    plan.checkpoints.forEach((checkpoint, index) => pin(plan.id, checkpoint, index + 1));
  }

  /**
   * @param {PlanRecord} plan
   * @param {Checkpoint} checkpoint
   * @param {number} number
   */
  function row({ id: planId, checkpoints }, { id, name, coordinates }, number) {
    const isSelected = id === selected;
    const head = button.props({ type: "button", className: "hk-row-head" }).attrs({ "aria-expanded": isSelected }).on({
      click: () => {
        selected = isSelected ? undefined : id;
        show();
      },
    }).create([
      span.props({ className: "hk-number" }).create(String(number)),
      span.props({ className: "hk-row-name" }).create(name || `Checkpoint ${number}`),
    ]);
    head.dataset.key = `row-${id}`;
    if (!isSelected) return li([head]);

    const object = `checkpoint ${number}`;
    /** @param {(plan: PlanRecord) => PlanRecord} change */
    const update = (change) => plans.update(planId, change);
    return li.props({ className: "hk-selected" }).create([
      head,
      editableName(
        { id: "checkpoint-name", text: "Name", value: name, key: `name-${id}`, placeholder: `Checkpoint ${number}` },
        (name) => update((plan) => changeCheckpoint(plan, id, { name })),
      ),
      div.props({ className: "hk-actions" }).create([
        action("Show on map", () => centreOn(map, coordinates, SHOW_ZOOM), { name: `Show ${object} on map` }),
        action("Move", () => move(planId, id, number), { name: `Move ${object}`, key: `move-${id}` }),
        action("Move up", () => {
          update((plan) => shiftCheckpoint(plan, id, -1));
          shell.announce(`Now checkpoint ${number - 1}`);
        }, { name: `Move ${object} up`, key: `up-${id}`, disabled: number === 1 }),
        action("Move down", () => {
          update((plan) => shiftCheckpoint(plan, id, 1));
          shell.announce(`Now checkpoint ${number + 1}`);
        }, { name: `Move ${object} down`, key: `down-${id}`, disabled: number === checkpoints.length }),
        action("Delete", () => remove(planId, id, number), { name: `Delete ${object}`, key: `delete-${id}` }),
      ]),
    ]);
  }

  /**
   * @param {string} planId
   * @param {Checkpoint} checkpoint
   * @param {number} number
   */
  function pin(planId, { id, name, coordinates }, number) {
    const icon = new DivIcon({
      html: span([span(String(number))]),
      className: `hk-pin${id === selected ? " hk-pin-selected" : ""}`,
      iconSize: [28, 28],
      iconAnchor: [14, 34],
    });
    const marker = new Marker(coordinates, {
      icon,
      pane: "hk-checkpoints",
      draggable: true,
      keyboard: false,
      title: name || `Checkpoint ${number}`,
    });
    marker.on("click", () => {
      selected = id;
      shell.openPanel("plans");
      show();
      const head = node.querySelector(`[data-key="row-${id}"]`);
      if (head instanceof HTMLElement) head.focus();
    });
    marker.on("dragstart", () => isDragging = true);
    marker.on("dragend", () => {
      isDragging = false;
      changePlace(planId, id, toCoordinates(marker.getLatLng()));
      show();
    });
    marker.addTo(layer);
  }

  /** @param {string} planId */
  function add(planId) {
    stopPlacing = startPlacement(app, {
      prompt: () => `Select a place on the map for checkpoint ${(plans.active()?.checkpoints.length ?? 0) + 1}.`,
      place: (coordinates) => {
        const id = createId();
        selected = id;
        plans.update(planId, (plan) => addCheckpoint(plan, { id, name: "", coordinates }));
        shell.announce(`Checkpoint ${plans.active()?.checkpoints.length} placed.`);
      },
      finish: () => focus(`row-${selected}`),
    });
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {number} number
   */
  function move(planId, id, number) {
    stopPlacing = startPlacement(app, {
      prompt: () => `Select the new place for checkpoint ${number}.`,
      isSingle: true,
      place: (coordinates) => {
        changePlace(planId, id, coordinates);
        shell.announce(`Checkpoint ${number} moved.`);
      },
      finish: () => focus(`move-${id}`),
    });
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {Coordinates} coordinates
   */
  function changePlace(planId, id, coordinates) {
    plans.update(planId, (plan) => changeCheckpoint(plan, id, { coordinates }));
  }

  /**
   * @param {string} planId
   * @param {string} id
   * @param {number} number
   */
  async function remove(planId, id, number) {
    const isAgreed = await confirm({
      text: `Delete checkpoint ${number}? This cannot be undone.`,
      confirm: "Delete checkpoint",
      keep: "Keep checkpoint",
    });
    if (!isAgreed) return;
    plans.update(planId, (plan) => deleteCheckpoint(plan, id));
    const next = plans.active()?.checkpoints[number - 1] ?? plans.active()?.checkpoints.at(-1);
    focus(`row-${next?.id}`);
    shell.notify({ kind: "message", text: `Checkpoint ${number} deleted.` });
  }

  /** @param {string} key */
  function focus(key) {
    const target = node.querySelector(`[data-key="${key}"]`) ?? node.querySelector('[data-key="add"]');
    if (target instanceof HTMLElement) target.focus();
  }
}
