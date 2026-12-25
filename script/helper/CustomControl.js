import { button, div, input, label } from "fiorejs";
import { Control, DomEvent } from "leaflet";
/**  @import {  type Map  } from "leaflet"; */

export class CustomControl extends Control {
  /** @type {HTMLDivElement|undefined|null} */ container;

  /**
   * @param {Map} _map
   * @override
   */
  onAdd(_map) {
    this.container = div
      .props({
        title: "Title",
        className: "leaflet-bar leaflet-control custom-control",
        style: {
          height: "100vh",
          margin: "0",
          background: "white",
          padding: "5px",
        },
      })
      .on({
        click: (e) => {
          e.stopPropagation();
          console.log("Abort event triggered!", e);
        },
      })
      .create([
        label.props({ htmlFor: "test" }).create("Test Label"),
        input.props({ type: "text", placeholder: "Enter text", required: true }).create(),
        button
          .props({ className: "leaflet-control-button" })
          .on({
            click: (e) => {
              e.stopPropagation();
              console.log("Button clicked!", e);
            },
            dblclick: (e) => {
              e.stopPropagation();
              console.log("Button double-clicked!", e);
            },
          })
          .create("Click"),
      ]);

    DomEvent.disableScrollPropagation(this.container);
    DomEvent.disableClickPropagation(this.container);
    return this.container;
  }

  /**
   * @param {Map} _map
   * @override
   */
  onRemove(_map) {
    this.container?.remove();
    this.container = null;
  }
}
