import { div, h3, label, option, p, section, select } from "fiorejs";
import { action, isTyping, replaceContent } from "../ui/action.js";
import { confirm } from "../ui/confirm.js";
import { editableName } from "../ui/editable-name.js";

/** @import { App, PlanRecord } from "../types.d.ts" */

/** @param {App} app */
export function init({ plans, shell }) {
  const node = section.props({ className: "hk-plans" }).create();
  let isRenaming = false;

  show();
  plans.subscribe(({ reason }) => {
    // A name that is being typed is left alone until the player finishes.
    if (reason !== "changed" && isTyping(node)) node.addEventListener("focusout", () => show(), { once: true });
    else show();
  });
  shell.addSection("plans", 10, node);

  function show() {
    const plan = plans.active();
    if (!plan) isRenaming = false;
    replaceContent(
      node,
      plan ? planContent(plan) : [
        p("No plans yet. A plan holds the checkpoints and lines of one route."),
        action("New plan", create, { key: "new", className: "hk-primary" }),
      ],
      ["plan", "new"],
    );
  }

  /** @param {PlanRecord} plan */
  function planContent(plan) {
    /** @type {HTMLSelectElement} */
    const choice = select.props({ id: "active-plan" }).on({ change: () => plans.select(choice.value) }).create(
      plans.list().map(({ id, name }) => option.props({ value: id, selected: id === plan.id }).create(name)),
    );
    choice.dataset.key = "plan";
    return [
      h3.create([label.attrs({ for: "active-plan" }).create("Active plan")]),
      choice,
      ...isRenaming
        ? [
          editableName(
            { id: "plan-name", text: "Plan name", value: plan.name, key: "name", isRequired: true },
            (name) => plans.update(plan.id, (newest) => ({ ...newest, name })),
            () => {
              isRenaming = false;
              show();
              focus("rename");
            },
          ),
        ]
        : [],
      div.props({ className: "hk-actions" }).create([
        ...isRenaming ? [] : [action("Rename", rename, { key: "rename" })],
        action("Duplicate", () => {
          plans.duplicate(plan.id);
          shell.announce("Plan duplicated");
        }, { key: "duplicate" }),
        action("Delete plan", () => remove(plan), { key: "delete" }),
        action("New plan", create, { key: "new" }),
      ]),
    ];
  }

  function create() {
    isRenaming = true;
    plans.create();
    focusName();
  }

  function rename() {
    isRenaming = true;
    show();
    focusName();
  }

  function focusName() {
    const field = node.querySelector("input");
    field?.focus();
    field?.select();
  }

  /** @param {string} key */
  function focus(key) {
    /** @type {HTMLElement | null} */ (node.querySelector(`[data-key="${key}"]`))?.focus();
  }

  /** @param {PlanRecord} plan */
  async function remove({ id, name, checkpoints, lines }) {
    const isAgreed = await confirm({
      text: `Delete “${name}”? Its ${count(checkpoints.length, "checkpoint")} and ${count(lines.length, "line")} ` +
        "will be removed. This cannot be undone.",
      confirm: "Delete plan",
      keep: "Keep plan",
    });
    if (!isAgreed) return;
    isRenaming = false;
    plans.remove(id);
    focus(plans.active() ? "plan" : "new");
    shell.notify({ kind: "message", text: "Plan deleted" });
  }
}

/**
 * @param {number} number
 * @param {string} noun
 */
function count(number, noun) {
  return `${number} ${noun}${number === 1 ? "" : "s"}`;
}
