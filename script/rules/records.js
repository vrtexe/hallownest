/** @import { Coordinates } from "../types.d.ts" */

export const NAME_LENGTH = 60;

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isId(value) {
  return typeof value === "string" && /^[a-z0-9_]{1,100}$/.test(value);
}

/**
 * @param {unknown} value
 * @returns {value is Coordinates}
 */
export function isCoordinates(value) {
  return Array.isArray(value) && value.length === 2 &&
    value.every((part) => Number.isFinite(part) && part >= 0 && part <= 256);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isName(value) {
  return typeof value === "string" && value.length <= NAME_LENGTH;
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A place on the map as it is saved: inside the map, with the precision of a fortieth of a pixel at the largest zoom.
 *
 * @param {{ lat: number, lng: number }} place
 * @returns {Coordinates}
 */
export function toCoordinates({ lat, lng }) {
  return [round(lat), round(lng)];
}

/** @param {number} part */
function round(part) {
  return Math.round(Math.min(256, Math.max(0, part)) * 100) / 100;
}

/** An id of 12 hexadecimal characters. */
export function createId() {
  // Not `randomUUID`, which a page opened over the local network does not have.
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
