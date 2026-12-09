// src/main.js
import AFRAME from "aframe";
import "./style.css";

const THREE = AFRAME.THREE; // à utiliser dans vos composants

AFRAME.registerComponent("parking-layout", {
  init() {
    const parkingCenterZ = -8;
    const parkingLength = 24;

    const addBox = (position, width, height, depth, color, rotation) => {
      const box = document.createElement("a-box");
      box.setAttribute("position", position);
      box.setAttribute("width", width);
      box.setAttribute("height", height);
      box.setAttribute("depth", depth);
      box.setAttribute("color", color);
      if (rotation) box.setAttribute("rotation", rotation);
      this.el.appendChild(box);
    };

    [-1, 1].forEach((side) => {
      [-7.8, -3].forEach((x) => {
        addBox(`${side * x} 0.025 ${parkingCenterZ}`, 0.07, 0.025, parkingLength, "#D8FFF6");
      });

      for (let index = 0; index < 7; index += 1) {
        const z = -2 - index * 2.7;
        const x = side * 5.4;
        const angle = side < 0 ? 60 : -60;
        addBox(`${x} 0.025 ${z}`, 0.07, 0.025, 5.6, "#D8FFF6", `0 ${angle} 0`);
      }

      [-4, -12, -18].forEach((z) => {
        const x = side * 8.4;
        addBox(`${x} 1.6 ${z}`, 0.55, 3.2, 0.55, "#008F7D");
        addBox(`${x} 0.25 ${z}`, 0.7, 0.5, 0.7, "#00D9B9");
      });
    });
  },
});
