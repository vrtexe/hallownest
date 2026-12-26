/** @import { Coordinates } from "../types.d.ts" */

/**
 * Whether a place lies inside a ring.
 *
 * @param {Coordinates} place
 * @param {Coordinates[]} outline not closed
 */
export function isInside([lat, lng], outline) {
  let inside = false;
  outline.forEach(([lat1, lng1], index) => {
    const [lat2, lng2] = /** @type {Coordinates} */ (outline.at(index - 1));
    if ((lat1 > lat) !== (lat2 > lat) && lng < (lng2 - lng1) * (lat - lat1) / (lat2 - lat1) + lng1) inside = !inside;
  });
  return inside;
}

/**
 * The share of done items as a whole percentage, rounded down.
 *
 * @param {number} done
 * @param {number} total at least 1
 */
export function shareOf(done, total) {
  return Math.floor(100 * done / total);
}
