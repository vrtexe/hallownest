import { div, p } from "fiorejs";
import { toCoordinates } from "../rules/records.js";
import { action } from "./action.js";

/** @import { App, Coordinates } from "../types.d.ts" */

/** @type {(() => void) | undefined} */
let stopCurrent;

/**
 * Let the player place points on the map, by pointer or at the crosshair in its middle.
 *
 * @param {Pick<App, "map" | "shell">} app
 * @param {{ prompt: () => string, place: (coordinates: Coordinates) => void, isSingle?: boolean, finish: () => void }}
 *   mode `finish` runs once, when the player or the caller ends the mode. A single placement ends it as well.
 * @returns {() => void} ends the mode
 */
export function startPlacement({ map, shell }, { prompt, place, isSingle = false, finish }) {
  stopCurrent?.();
  const container = map.getContainer();
  const text = p.props({ id: "placement-text" }).create(prompt());
  const problem = p.props({ className: "hk-field-error", role: "alert" }).create();
  const bar = div.props({ className: "hk-placement", role: "group" }).attrs({ "aria-labelledby": text.id }).create([
    text,
    problem,
    div.props({ className: "hk-actions" }).create([
      action("Place here", () => placeAt(map.getCenter()), { className: "hk-primary" }),
      action(isSingle ? "Cancel" : "Done", stop),
    ]),
  ]);

  map.closePopup();
  map.doubleClickZoom?.disable();
  map.on("click", onClick);
  document.addEventListener("keydown", onKey, { capture: true });
  container.classList.add("hk-placing");
  document.body.classList.add("hk-is-placing");
  container.parentElement?.append(bar);
  container.focus();
  shell.announce(prompt());
  stopCurrent = stop;

  /** @param {{ latlng: { lat: number, lng: number } }} event */
  function onClick({ latlng }) {
    placeAt(latlng);
  }

  /** @param {KeyboardEvent} event */
  function onKey(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      stop();
    } else if (event.key === "Enter" && event.target === container) {
      event.preventDefault();
      placeAt(map.getCenter());
    }
  }

  /** @param {{ lat: number, lng: number }} target */
  function placeAt(target) {
    const isOutside = [target.lat, target.lng].some((part) => part < 0 || part > 256);
    problem.textContent = isOutside ? "Choose a place on the map." : "";
    if (isOutside) return;

    place(toCoordinates(target));
    if (isSingle) stop();
    else text.textContent = prompt();
  }

  function stop() {
    if (stopCurrent !== stop) return;
    stopCurrent = undefined;
    map.off("click", onClick);
    map.doubleClickZoom?.enable();
    document.removeEventListener("keydown", onKey, { capture: true });
    container.classList.remove("hk-placing");
    document.body.classList.remove("hk-is-placing");
    bar.remove();
    finish();
  }

  return stop;
}
