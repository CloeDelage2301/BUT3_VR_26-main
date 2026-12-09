// src/main.js
import AFRAME from "aframe";
import "./style.css";

const THREE = AFRAME.THREE; // à utiliser dans vos composants

AFRAME.registerComponent("parking-layout", {
  init() {
    const parkingCenterZ = -14;
    const parkingLength = 36;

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
      [-10, -4.75].forEach((x) => {
        addBox(`${side * x} 0.025 ${parkingCenterZ}`, 0.07, 0.025, parkingLength, "#D8FFF6");
      });

      for (let index = 0; index < 9; index += 1) {
        const z = -3.2 - index * 3.4;
        const x = side * 7.35;
        const angle = side < 0 ? 60 : -60;
        addBox(`${x} 0.025 ${z}`, 0.07, 0.025, 6, "#D8FFF6", `0 ${angle} 0`);
      }

      [-7, -18, -29].forEach((z) => {
        const x = side * 11.4;
        addBox(`${x} 3.25 ${z}`, 0.8, 6.5, 0.8, "#008F7D");
        addBox(`${x} 0.5 ${z}`, 1, 1, 1, "#00D9B9");
      });
    });
  },
});
