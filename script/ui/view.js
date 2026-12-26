import { Point } from "leaflet";

/**
 * @import { LeafletMap } from "leaflet"
 * @import { Coordinates } from "../types.d.ts"
 */

/**
 * The space in pixels that the open panel takes from the map: on the left, or at the bottom on a phone.
 *
 * @param {LeafletMap} map
 */
export function coveredSpace(map) {
  const panel = document.getElementById("panel")?.getBoundingClientRect();
  const area = map.getContainer().getBoundingClientRect();
  if (!panel || panel.width === 0 || panel.right <= area.left) return { left: 0, bottom: 0 };
  return panel.width < area.width
    ? { left: panel.right - area.left, bottom: 0 }
    : { left: 0, bottom: Math.max(0, area.bottom - panel.top) };
}

/**
 * Put a place in the middle of the part of the map that the panel leaves free.
 *
 * @param {LeafletMap} map
 * @param {Coordinates} coordinates
 * @param {number} [minZoom]
 */
export function centreOn(map, coordinates, minZoom = 0) {
  const { left, bottom } = coveredSpace(map);
  const zoom = Math.max(map.getZoom(), minZoom);
  const centre = map.project(coordinates, zoom).add(new Point(-left / 2, bottom / 2));
  map.setView(map.unproject(centre, zoom), zoom, { animate: false });
}
