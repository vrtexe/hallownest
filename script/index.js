import { div, h3, img, option, p, select } from "fiorejs";
import L, { Icon, Map, Marker, Point, Polyline, TileLayer } from "leaflet";
import { CustomCSR } from "./helper/CustomCSR.js";
import { CustomControl } from "./helper/CustomControl.js";
import { MAP_EXTENT, MAP_MAX_ZOOM, MAP_ZOOM_MIN, TILE_SERVER_URL } from "./config.js";
import { fetchData } from "./util.js";

async function initializeMap() {
  const map = new Map("map", {
    maxZoom: MAP_MAX_ZOOM,
    minZoom: MAP_ZOOM_MIN,
    crs: CustomCSR,
    zoomControl: false,
  });

  createDefaultTileLayer().addTo(map);

  map.fitBounds(
    new L.LatLngBounds(
      CustomCSR.unproject(new Point(MAP_EXTENT[2], MAP_EXTENT[3])),
      CustomCSR.unproject(new Point(MAP_EXTENT[0], MAP_EXTENT[1])),
    ),
  );

  // L.DomEvent.on()

  // document.querySelector('#map').style.backgroundColor = '#000000';

  const geo = new Icon({
    iconUrl: "assets/markers/Geo.webp",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    className: "icon-geo",
  });

  const icons = await loadIcons();
  console.log("Loading icons...");

  map.on("click", (e) => {
    console.log("Clicked at: ", e.latlng);

    // assert(e.latlng.lng);
    // assert(e.latlng.lat);

    const mk = new Marker([e.latlng.lat, e.latlng.lng], {
      icon: Object.values(icons)[Math.floor(Math.random() * Object.values(icons).length)],
      draggable: true,
    }).addTo(map);

    mk.on("click", (ev) => {
      ev.originalEvent.stopPropagation();
      ev.originalEvent.preventDefault();
      
      setTimeout(() => {
        const el = div.props({ className: "popup-content" }).create([h3("Marker Position"), p("Latitude:")]);
        mk.bindPopup(el).openPopup();
      });
    });
  });

  // map.eachLayer((layer) => {
  //   console.log("Layer: ", layer.openTooltip([0, 0]));
  // });

  const c = new CustomControl({position: "topleft", }).addTo(map);

  // new
  console.log("Map initialized", c);
  new Marker([150, 150]).addTo(map);
  new Marker([150, 150]).addTo(map);
  new Marker([150, 150]).addTo(map);
  map.eachLayer((layer) => {
    console.log("Layer: ", layer);
  });

  new L.FeatureGroup([new Marker([0, 0]), new Marker([0, 0]), new Polyline([[0, 0], [1, 1]])])
    .bindPopup("Hello world!")
    .on("click", (e) => {
      alert("Clicked on a member of the group!");
      console.log(e);
    })
    .addTo(map);
}

async function loadIcons() {
  /** @type {{name: string, link: string}[]} */
  const s = await fetchData("assets/data/icons.json");

  const preview = img();
  const iconSelect = select
    .props({ id: "icon-select", title: "Select Icon" })
    .on({
      change: (event) => {
        preview.src = event.currentTarget.selectedOptions[0]?.getAttribute("data-link") || "";
      },
    })
    .create(s.map((icon) => option.props({ value: icon.name }).attrs({ "data-link": icon.link }).create(icon.name)));

  document.getElementById("info")?.append(iconSelect, preview);

  return Object.freeze(
    Object.fromEntries(
      s.map((icon) => [
        icon.name,
        new Icon({
          iconUrl: icon.link,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
          className: "hk-icon",
        }),
      ]),
    ),
  );
}

// element {
// 	background-color: #14152b;
// 	border-radius: 1000px;
// 	aspect-ratio: 1/1;
// 	height: 36px;
// 	border: 2px solid #585b6d;
// 	box-shadow: 0px 0 0 1px white, 0px 0px 4px 0 #000;
// 	padding: 3px;
// 	width: 36px;
// }

function createDefaultTileLayer() {
  return new TileLayer(TILE_SERVER_URL, {
    minZoom: MAP_ZOOM_MIN,
    maxZoom: MAP_MAX_ZOOM,
    attribution: "",
    noWrap: true,
    tms: false,
  });
}

initializeMap();
