// Allumage des phare a une certaine distance
import AFRAME from "aframe";

const THREE = AFRAME.THREE;

AFRAME.registerComponent("car-headlights", {
  schema: { distance: { default: 7 } },

  init() {
    this.lights = [...this.el.querySelectorAll("[headlight-light]")];
    this.lenses = [...this.el.querySelectorAll("[headlight-lens]")];
    this.intensities = this.lights.map((l) => l.getAttribute("light").intensity);
    this.lights.forEach((l) => l.setAttribute("light", "intensity", 0));
    this.lenses.forEach((l) => l.setAttribute("visible", false));
    this.carPos = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
  },

  tick() {
    const camera = this.el.sceneEl.camera;
    if (this.on || !camera) return;
    this.el.object3D.getWorldPosition(this.carPos);
    if (camera.getWorldPosition(this.camPos).distanceTo(this.carPos) > this.data.distance) return;

    this.on = true;
    this.lights.forEach((l, i) => l.setAttribute("light", "intensity", this.intensities[i]));
    this.lenses.forEach((l) => l.setAttribute("visible", true));
    document.querySelectorAll(".neon-glow").forEach((el) => {
      el.removeAttribute("mixin");
      if (el.hasAttribute("light")) el.setAttribute("light", "intensity", 0);
      else el.setAttribute("material", { color: "#1D8676", opacity: 1 });
    });
    this.el.emit("headlights-on");
  },
});
