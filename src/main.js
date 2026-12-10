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

AFRAME.registerComponent("car-headlights", {
  schema: {
    distance: { type: "number", default: 6 },
  },

  init() {
    this.headlights = [];
    this.beams = [];
    this.isOn = false;

    [-0.48, 0.48].forEach((x) => {
      const headlight = document.createElement("a-sphere");
      headlight.setAttribute("position", `${x} 0.62 -1.12`);
      headlight.setAttribute("radius", "0.09");
      headlight.setAttribute("scale", "1 0.7 0.28");
      headlight.setAttribute(
        "material",
        "color: #fffce1; emissive: #fff4a8; emissiveIntensity: 0; roughness: 0.15"
      );
      this.el.appendChild(headlight);
      this.headlights.push(headlight);

      const lamp = document.createElement("a-light");
      lamp.setAttribute("type", "point");
      lamp.setAttribute("position", `${x} 0.62 -1.05`);
      lamp.setAttribute("color", "#fff4b0");
      lamp.setAttribute("intensity", "0");
      lamp.setAttribute("distance", "7");
      lamp.setAttribute("decay", "1.8");
      this.el.appendChild(lamp);
      this.headlights.push(lamp);

      const beam = document.createElement("a-cone");
      beam.setAttribute("position", `${x} 0.58 -2.35`);
      beam.setAttribute("rotation", "90 0 0");
      beam.setAttribute("radius-bottom", "0.75");
      beam.setAttribute("radius-top", "0.08");
      beam.setAttribute("height", "2.7");
      beam.setAttribute("visible", "false");
      beam.setAttribute(
        "material",
        "color: #fff4b0; transparent: true; opacity: 0.10; side: double; depthWrite: false"
      );
      this.el.appendChild(beam);
      this.beams.push(beam);
    });

    this.camera = document.querySelector("[camera]");
  },

  setEnabled(enabled) {
    if (this.isOn === enabled) return;
    this.isOn = enabled;

    this.headlights.forEach((object, index) => {
      if (object.tagName === "A-SPHERE") {
        object.setAttribute(
          "material",
          `color: #fffce1; emissive: #fff4a8; emissiveIntensity: ${enabled ? 3 : 0}; roughness: 0.15`
        );
      } else {
        object.setAttribute("intensity", enabled ? "2" : "0");
      }
    });

    this.beams.forEach((beam) => {
      beam.setAttribute("visible", enabled ? "true" : "false");
    });
  },

  tick() {
    if (!this.camera) {
      this.camera = document.querySelector("[camera]");
      if (!this.camera) return;
    }

    const carPosition = new THREE.Vector3();
    const cameraPosition = new THREE.Vector3();
    this.el.object3D.getWorldPosition(carPosition);
    this.camera.object3D.getWorldPosition(cameraPosition);
    const distance = carPosition.distanceTo(cameraPosition);

    const activationDistance = this.data.distance;
    if (distance < activationDistance && !this.isOn) {
      this.setEnabled(true);
    } else if (distance > activationDistance + 1 && this.isOn) {
      this.setEnabled(false);
    }
  },
});
