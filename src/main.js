import AFRAME from "aframe";
import "./style.css";
import "./components/car-headlights.js";
import "./components/mutation-growth.js";

// Son
AFRAME.registerComponent("sound-start", {
  schema: { default: 0 },
  init() {
    this.el.addEventListener("sound-loaded", () => {
      const sound = this.el.components.sound;
      sound.stopSound();
      sound.pool.children.forEach((audio) => {
        audio.offset = this.data;
        audio.setLoopStart(this.data).setLoopEnd(audio.buffer.duration);
      });
      sound.playSound();
    });
  },
});

const unlockAudio = () => AFRAME.THREE.AudioContext.getContext().resume();
["pointerdown", "keydown", "touchstart"].forEach((e) => window.addEventListener(e, unlockAudio, { once: true }));

// Écran d'entrée : débloque le son et disparaît en fondu
document.getElementById("enter").addEventListener("click", () => {
  unlockAudio();
  document.getElementById("intro").classList.add("hidden");
});
