import { createId, isCoordinates, isId, isName, isRecord, NAME_LENGTH } from "./records.js";

/**
 * @import { Checkpoint, Coordinates, Line, PlanRecord, SaveEvent, SavedState, Store } from "../types.d.ts"
 * @import { StoreStorage } from "./store.js"
 */

export const PLAN_PREFIX = "hallownest:plan:";
export const ACTIVE_PLAN_KEY = "hallownest:active-plan";
export const PLAN_KIND = "hallownest-plan";
export const PLAN_VERSION = 1;

/**
 * Check a stored or imported plan and build a new one from its known fields.
 *
 * @param {Record<string, unknown>} record
 * @returns {{ ok: true, data: PlanRecord } | { ok: false }}
 */
export function parsePlan({ kind, version, id, name, created, checkpoints, lines }) {
  if (
    kind !== PLAN_KIND || version !== PLAN_VERSION || !isId(id) || !isName(name) || name.trim() === "" ||
    typeof created !== "string" || Number.isNaN(Date.parse(created)) ||
    !Array.isArray(checkpoints) || !checkpoints.every(isCheckpoint) || !Array.isArray(lines) || !lines.every(isLine) ||
    new Set([...checkpoints, ...lines].map((part) => part.id)).size !== checkpoints.length + lines.length
  ) {
    return { ok: false };
  }
  return {
    ok: true,
    data: {
      kind,
      version,
      id,
      name,
      created,
      checkpoints: checkpoints.map(({ id, name, coordinates }) => ({ id, name, coordinates })),
      lines: lines.map(({ id, points }) => ({ id, points })),
    },
  };
}

/**
 * @param {unknown} value
 * @returns {value is Checkpoint}
 */
function isCheckpoint(value) {
  return isRecord(value) && isId(value.id) && isName(value.name) && isCoordinates(value.coordinates);
}

/**
 * @param {unknown} value
 * @returns {value is Line}
 */
function isLine(value) {
  return isRecord(value) && isId(value.id) && Array.isArray(value.points) && value.points.length >= 2 &&
    value.points.every(isCoordinates);
}

// Changes of a plan. Each returns a new plan, and the same one when its checkpoint or line is gone.

/**
 * @param {PlanRecord} plan
 * @param {Checkpoint} checkpoint
 * @returns {PlanRecord}
 */
export function addCheckpoint(plan, checkpoint) {
  return { ...plan, checkpoints: [...plan.checkpoints, checkpoint] };
}

/**
 * @param {PlanRecord} plan
 * @param {string} id
 * @param {Partial<Checkpoint>} change
 * @returns {PlanRecord}
 */
export function changeCheckpoint(plan, id, change) {
  return { ...plan, checkpoints: plan.checkpoints.map((item) => item.id === id ? { ...item, ...change } : item) };
}

/**
 * @param {PlanRecord} plan
 * @param {string} id
 * @param {-1 | 1} step
 * @returns {PlanRecord}
 */
export function shiftCheckpoint(plan, id, step) {
  const from = plan.checkpoints.findIndex((item) => item.id === id);
  const item = plan.checkpoints[from];
  const to = from + step;
  if (!item || to < 0 || to >= plan.checkpoints.length) return plan;
  return { ...plan, checkpoints: plan.checkpoints.toSpliced(from, 1).toSpliced(to, 0, item) };
}

/**
 * @param {PlanRecord} plan
 * @param {string} id
 * @returns {PlanRecord}
 */
export function deleteCheckpoint(plan, id) {
  return { ...plan, checkpoints: plan.checkpoints.filter((item) => item.id !== id) };
}

/**
 * @param {PlanRecord} plan
 * @param {Line} line
 * @returns {PlanRecord}
 */
export function addLine(plan, line) {
  return { ...plan, lines: [...plan.lines, line] };
}

/**
 * @param {PlanRecord} plan
 * @param {string} id
 * @param {(points: Coordinates[]) => Coordinates[]} change
 * @returns {PlanRecord}
 */
export function changeLine(plan, id, change) {
  return { ...plan, lines: plan.lines.map((line) => line.id === id ? { ...line, points: change(line.points) } : line) };
}

/**
 * @param {PlanRecord} plan
 * @param {string} id
 * @returns {PlanRecord}
 */
export function deleteLine(plan, id) {
  return { ...plan, lines: plan.lines.filter((line) => line.id !== id) };
}

/**
 * The plans of the player, each saved with every change in a record of its own.
 *
 * @param {Store} store
 * @param {StoreStorage} storage keeps the id of the plan selected last, which has no revision
 */
export function createPlans(store, storage) {
  /** @type {Map<string, PlanRecord>} */
  const plans = new Map();
  /** @type {Map<string, string>} */
  const unreadable = new Map();
  /** @type {Set<string>} */
  const unsaved = new Set();
  /** @type {((event: SaveEvent) => void)[]} */
  const listeners = [];

  for (const key of store.keys(PLAN_PREFIX)) load(key);
  let activeId = storage.getItem(ACTIVE_PLAN_KEY);
  if (!plans.has(activeId ?? "")) activeId = list()[0]?.id ?? null;

  store.subscribe(({ key, reason }) => {
    if (!key.startsWith(PLAN_PREFIX)) return;
    const id = key.slice(PLAN_PREFIX.length);
    const isLost = unsaved.has(id) || reason === "refused";
    load(key);
    if (id === activeId && !plans.has(id)) {
      activeId = list()[0]?.id ?? null;
      emit(unreadable.has(key) ? "updated" : "active-deleted");
    } else {
      activeId ??= list()[0]?.id ?? null;
      emit(isLost ? "refused" : "updated");
    }
  });

  /** @param {string} key */
  function load(key) {
    const id = key.slice(PLAN_PREFIX.length);
    const result = store.load(key, parsePlan);
    plans.delete(id);
    unreadable.delete(key);
    unsaved.delete(id);
    if (result.status === "ok" && result.data.id === id) plans.set(id, result.data);
    else if (result.status === "unreadable") unreadable.set(key, result.raw);
  }

  /** @param {SaveEvent["reason"]} reason */
  function emit(reason) {
    for (const listener of listeners) listener({ reason });
  }

  function list() {
    return [...plans.values()].sort((a, b) => compare(a.created, b.created) || compare(a.id, b.id));
  }

  /** @param {PlanRecord} plan */
  function save(plan) {
    const key = PLAN_PREFIX + plan.id;
    plans.set(plan.id, plan);
    const result = store.save(key, plan);
    if (result === "refused") {
      load(key);
      if (!plans.has(activeId ?? "")) activeId = list()[0]?.id ?? null;
      emit("refused");
      return;
    }
    if (result === "saved") unsaved.delete(plan.id);
    else unsaved.add(plan.id);
    emit("changed");
  }

  /** @param {string | null} id */
  function select(id) {
    activeId = id;
    try {
      if (id === null) storage.removeItem(ACTIVE_PLAN_KEY);
      else storage.setItem(ACTIVE_PLAN_KEY, id);
    } catch {
      // Only the choice after a reload is lost. The plans report a failed save themselves.
    }
  }

  /**
   * Add a copy of a plan under a new id and make it active.
   *
   * @param {Pick<PlanRecord, "name" | "checkpoints" | "lines">} plan
   */
  function add({ name, checkpoints, lines }) {
    // Two plans of the same millisecond keep the order in which they were made.
    const latest = Math.max(...list().map((plan) => Date.parse(plan.created)), 0);
    const created = new Date(Math.max(Date.now(), latest + 1)).toISOString();
    const id = createId();
    select(id);
    save({ kind: PLAN_KIND, version: PLAN_VERSION, id, name, created, checkpoints, lines });
  }

  return {
    list,
    active: () => plans.get(activeId ?? ""),

    /** @param {string} id */
    select(id) {
      select(id);
      emit("changed");
    },

    create: () => add({ name: "New plan", checkpoints: [], lines: [] }),
    add,

    /** @param {string} id */
    duplicate(id) {
      const plan = plans.get(id);
      const suffix = " copy";
      if (plan) add({ ...plan, name: plan.name.slice(0, NAME_LENGTH - suffix.length) + suffix });
    },

    /**
     * Apply a change to the newest data of a plan.
     *
     * @param {string} id
     * @param {(plan: PlanRecord) => PlanRecord} change
     */
    update(id, change) {
      const plan = plans.get(id);
      if (plan) save(change(plan));
    },

    /** @param {string} id */
    remove(id) {
      const key = PLAN_PREFIX + id;
      const next = nextAfter(id);
      const result = store.remove(key);
      if (result === "refused") {
        load(key);
        emit("refused");
        return;
      }
      // After a failed removal the plan stays, because a reload would show it again.
      if (result !== "saved") {
        unsaved.add(id);
        emit("changed");
        return;
      }
      plans.delete(id);
      unsaved.delete(id);
      if (id === activeId) select(next);
      emit("changed");
    },

    /** @param {(event: SaveEvent) => void} listener */
    subscribe(listener) {
      listeners.push(listener);
    },

    /** @type {SavedState["hasUnsaved"]} */
    hasUnsaved: () => unsaved.size > 0,
    /** @type {SavedState["retry"]} */
    retry() {
      for (const id of [...unsaved]) {
        const plan = plans.get(id);
        if (plan) save(plan);
      }
    },
    /** @type {SavedState["unreadable"]} */
    unreadable: () => [...unreadable.values()],
    /** @type {SavedState["startEmpty"]} */
    startEmpty() {
      let isRefused = false;
      for (const key of [...unreadable.keys()]) {
        const result = store.discard(key);
        if (result === "saved") unreadable.delete(key);
        if (result === "refused") {
          isRefused = true;
          load(key);
        }
      }
      emit(isRefused ? "refused" : "changed");
    },
  };

  /** @param {string} id */
  function nextAfter(id) {
    const all = list();
    const index = all.findIndex((plan) => plan.id === id);
    return (all[index + 1] ?? all[index - 1])?.id ?? null;
  }
}

/**
 * @param {string} a
 * @param {string} b
 */
function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
