// src/components/car-headlights.js
// Allume les phares d'une voiture quand la caméra s'approche à moins de `distance` mètres.
// - Les lumières doivent avoir l'attribut  headlight-light  (leur intensité "allumée" = celle écrite dans le HTML)
// - Les plans lumineux doivent avoir l'attribut  headlight-lens
import AFRAME from "aframe";

const THREE = AFRAME.THREE;

AFRAME.registerComponent("car-headlights", {
  schema: {
    distance: { type: "number", default: 7 }, // distance d'activation (m)
    margin: { type: "number", default: 1 }, // marge pour éviter le clignotement à la limite
    once: { type: "boolean", default: true }, // true : une fois allumés, les phares restent allumés (reload pour rejouer)
  },

  init() {
    this.isOn = null;
    this.camera = null;
    this.carPos = new THREE.Vector3();
    this.camPos = new THREE.Vector3();

    // On mémorise l'intensité "allumée" de chaque lumière, définie dans le HTML
    this.lights = Array.from(this.el.querySelectorAll("[headlight-light]")).map((el) => ({
      el,
      intensity: el.getAttribute("light").intensity,
    }));
    this.lenses = Array.from(this.el.querySelectorAll("[headlight-lens]"));

    this.setEnabled(false);
  },

  setEnabled(enabled) {
    if (this.isOn === enabled) return;
    this.isOn = enabled;
    this.el.emit(enabled ? "headlights-on" : "headlights-off");

    this.lights.forEach(({ el, intensity }) => {
      el.setAttribute("light", "intensity", enabled ? intensity : 0);
    });
    this.lenses.forEach((lens) => {
      lens.setAttribute("visible", enabled);
    });
  },

  tick() {
    if (this.data.once && this.isOn) return; // expérience déjà déclenchée : plus rien à vérifier

    if (!this.camera) {
      this.camera = this.el.sceneEl.camera?.el || document.querySelector("[camera]");
      if (!this.camera) return;
    }

    this.el.object3D.getWorldPosition(this.carPos);
    this.camera.object3D.getWorldPosition(this.camPos);
    const d = this.carPos.distanceTo(this.camPos);

    if (d < this.data.distance) {
      this.setEnabled(true);
    } else if (!this.data.once && d > this.data.distance + this.data.margin) {
      this.setEnabled(false);
    }
  },
});
