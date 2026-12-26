import { Control, LatLngBounds, Map as LeafletMap, Point, TileLayer } from "leaflet";
import { createCatalogue } from "./catalogue.js";
import { MAP_EXTENT, MAP_MAX_ZOOM, MAP_ZOOM_MIN, TILE_SERVER_URL } from "./config.js";
import * as checkpoints from "./features/checkpoints.js";
import * as completion from "./features/completion.js";
import * as lines from "./features/lines.js";
import * as markers from "./features/markers.js";
import * as plans from "./features/plans.js";
import * as sections from "./features/sections.js";
import * as transfer from "./features/transfer.js";
import { CustomCSR } from "./helper/CustomCSR.js";
import { createPlans } from "./rules/plans.js";
import { createProgress } from "./rules/progress.js";
import { createId } from "./rules/records.js";
import { createStore } from "./rules/store.js";
import { createShell } from "./shell.js";
import { watchSaving } from "./ui/save-notices.js";

/**
 * @import { StoreStorage } from "./rules/store.js"
 * @import { App, Shell } from "./types.d.ts"
 */

/** The features in their order of start, with the names that a notice uses. */
const FEATURES = [
  { name: "Markers", init: markers.init },
  { name: "Completion", init: completion.init },
  { name: "Sections", init: sections.init },
  { name: "Plans", init: plans.init },
  { name: "Checkpoints", init: checkpoints.init },
  { name: "Lines", init: lines.init },
  { name: "Export and import", init: transfer.init },
];

const MAP_BOUNDS = new LatLngBounds(
  CustomCSR.unproject(new Point(MAP_EXTENT[2], MAP_EXTENT[3])),
  CustomCSR.unproject(new Point(MAP_EXTENT[0], MAP_EXTENT[1])),
);

const shell = createShell(document);
const map = createMap();
const storage = findStorage();
const store = createStore(storage, createId());
const saved = { progress: createProgress(store), plans: createPlans(store, storage) };
addEventListener("storage", (event) => store.handleStorageEvent(event));
watchSaving(shell, saved);
startFeatures({ map, store, shell, catalogue: createCatalogue(), ...saved, showItem() {} });
// A panel that a feature opened has made the map smaller. The tiles come last, so none is requested twice.
map.invalidateSize();
map.fitBounds(MAP_BOUNDS, { animate: false });
addTiles(map, shell);

function createMap() {
  const animated = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const map = new LeafletMap("map", {
    maxZoom: MAP_MAX_ZOOM,
    minZoom: MAP_ZOOM_MIN,
    crs: CustomCSR,
    attributionControl: false,
    zoomControl: false,
    zoomAnimation: animated,
    fadeAnimation: animated,
    markerZoomAnimation: animated,
    inertia: animated,
  });
  if (!animated) {
    // Leaflet has no option for this, and a subclass of the map would run its init hooks twice.
    const panBy = map.panBy.bind(map);
    /** @type {LeafletMap["panBy"]} */
    map.panBy = (offset, options) => panBy(offset, { ...options, animate: false });
  }

  // A click hides the outline until a key reaches `window`, and Leaflet stops the arrow and zoom keys before that.
  map.getContainer().addEventListener("keydown", () => map.getContainer().style.outlineStyle = "");

  new Control.Zoom({ position: "topright" }).addTo(map);
  for (const pane of ["hk-sections", "hk-lines", "hk-section-names", "hk-checkpoints"]) map.createPane(pane);
  map.fitBounds(MAP_BOUNDS);
  return map;
}

/**
 * The storage of the browser, or an empty one that refuses writes when the browser blocks it.
 *
 * @returns {StoreStorage}
 */
function findStorage() {
  let storage;
  try {
    storage = localStorage;
  } catch {
    storage = { length: 0, key: () => null, getItem: () => null, setItem: refuseWrite, removeItem: refuseWrite };
  }
  return storage;
}

function refuseWrite() {
  throw new Error("The browser blocks storage");
}

/** @param {App} app */
function startFeatures(app) {
  const failed = [];
  for (const { name, init } of FEATURES) {
    try {
      init(app);
    } catch (error) {
      console.error(error);
      failed.push(name);
    }
  }
  if (failed.length === 0) return;

  app.shell.notify({
    id: "feature-failed",
    kind: "error",
    text: `Some parts of the page did not start: ${failed.join(", ")}. The rest still works. ` +
      "Reload the page to try again.",
  });
}

/**
 * @param {LeafletMap} map
 * @param {Shell} shell
 */
function addTiles(map, shell) {
  const tiles = new TileLayer(TILE_SERVER_URL, {
    minZoom: MAP_ZOOM_MIN,
    maxZoom: MAP_MAX_ZOOM,
    noWrap: true,
    bounds: MAP_BOUNDS,
  });
  let hasFailed = false;
  // "Dismiss" does not tell the page, so a later loading round shows the notice again.
  let isReported = false;
  let solve = () => {};

  tiles.once("load", () => document.getElementById("map-status")?.setAttribute("hidden", ""));
  tiles.on("loading", () => isReported = false);
  tiles.on("load", () => {
    if (!hasFailed) solve();
  });
  tiles.on("tileerror", () => {
    hasFailed = true;
    if (isReported) return;
    isReported = true;
    solve = shell.notify({
      id: "tiles",
      kind: "error",
      text: "Parts of the map did not load. Your progress and plans still work.",
      actions: [{ label: "Try again", run: retry }],
    });
  });

  function retry() {
    hasFailed = false;
    isReported = false;
    tiles.redraw();
  }

  tiles.addTo(map);
}
