import { isRecord } from "./records.js";
import { parsePlan, PLAN_KIND, PLAN_VERSION } from "./plans.js";
import { parseProgress, PROGRESS_KIND, PROGRESS_VERSION } from "./progress.js";

/** @import { PlanRecord, ProgressRecord } from "../types.d.ts" */

export const FILE_LIMIT = 1024 * 1024;

const KINDS = {
  progress: { kind: PROGRESS_KIND, version: PROGRESS_VERSION, parse: parseProgress },
  plan: { kind: PLAN_KIND, version: PLAN_VERSION, parse: parsePlan },
};

/** @typedef {"invalid" | "other-kind" | "newer"} FileProblem */

/**
 * Read an exported file.
 *
 * @template {keyof typeof KINDS} T
 * @param {string} text
 * @param {T} wanted
 * @returns {{ ok: true, data: T extends "plan" ? PlanRecord : ProgressRecord } | { ok: false, reason: FileProblem }}
 */
export function readFile(text, wanted) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (!isRecord(value)) return { ok: false, reason: "invalid" };

  const { kind, version, parse } = KINDS[wanted];
  if (value.kind !== kind) {
    const isOther = Object.values(KINDS).some((other) => other.kind === value.kind);
    return { ok: false, reason: isOther ? "other-kind" : "invalid" };
  }
  if (Number.isInteger(value.version) && Number(value.version) > version) return { ok: false, reason: "newer" };

  // Both parsers trim nothing, so a name with outer spaces is trimmed here before it is measured.
  const trimmed = typeof value.name === "string" ? { ...value, name: value.name.trim() } : value;
  const result = parse(trimmed);
  return result.ok
    ? { ok: true, data: /** @type {T extends "plan" ? PlanRecord : ProgressRecord} */ (result.data) }
    : { ok: false, reason: "invalid" };
}

/** @param {Date} date */
export function progressFileName(date) {
  const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return `hallownest-progress-${parts.map((part) => String(part).padStart(2, "0")).join("-")}.json`;
}

/** @param {string} name */
export function planFileName(name) {
  const slug = name.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, "-").replaceAll(/^-|-$/g, "");
  return `hallownest-plan-${slug || "plan"}.json`;
}
