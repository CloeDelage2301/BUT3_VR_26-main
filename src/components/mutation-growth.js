// Mutation : au signal "headlights-on" de la voiture, des plantes poussent sur la zone des murs (.lit-surface)
// éclairée par les spots. Chaque modèle est chargé une seule fois puis cloné (léger en VR).
import AFRAME from "aframe";

const THREE = AFRAME.THREE;
const UP = new THREE.Vector3(0, 1, 0);

// flat : à plat contre le mur | split : une plante par mesh | weight : fréquence | sizeMul : taille
const MODELS = [
  { src: "models/Flower9.glb", flat: true, weight: 8, sizeMul: 1.5 },
  { src: "models/Flower10.glb", flat: true, weight: 8, sizeMul: 1.8 },
  { src: "models/Flower2.glb", split: true, weight: 3 },
  { src: "models/Flower3.glb", weight: 2 },
  { src: "models/Flower4.glb", weight: 2 },
  { src: "models/Flower5.glb", weight: 2 },
  { src: "models/Flower6.glb", weight: 2 },
  { src: "models/Flower8.glb", weight: 2 },
];

const easeOutBack = (x) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);

AFRAME.registerComponent("mutation-growth", {
  schema: {
    car: { type: "selector" },
    count: { default: 220 },
    size: { type: "vec2", default: { x: 0.3, y: 1.3 } },
    coneFactor: { default: 1.25 },
    growTime: { default: 1.2 },
    spreadTime: { default: 1.5 },
  },

  init() {
    this.plants = [];
    this.elapsed = null;
    this.data.car.addEventListener("headlights-on", () => (this.elapsed = 0));

    const loader = new THREE.GLTFLoader();
    const load = (def) =>
      new Promise((ok) => loader.load(encodeURI(def.src), (g) => ok(this.prepare(g.scene, def)), undefined, () => ok([])));
    const scene = this.el.sceneEl;
    const sceneLoaded = new Promise((ok) => (scene.hasLoaded ? ok() : scene.addEventListener("loaded", ok)));

    Promise.all([Promise.all(MODELS.map(load)), sceneLoaded]).then(([lists]) => {
      this.models = lists.flat();
      requestAnimationFrame(() => this.place());
    });
  },

  // Modèles : recentrés, plus grande dimension ramenée à 1 m
  prepare(scene, def) {
    scene.updateMatrixWorld(true);
    const parts = [];
    if (def.split) {
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.clone();
        o.matrixWorld.decompose(m.position, m.quaternion, m.scale);
        parts.push(new THREE.Group().add(m));
      });
    } else parts.push(scene);

    return parts.map((obj) => {
      obj.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => (m.side = THREE.DoubleSide)));
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const c = box.getCenter(new THREE.Vector3());
      obj.position.sub(def.flat ? new THREE.Vector3(c.x, c.y, box.min.z) : new THREE.Vector3(c.x, box.min.y, c.z));
      const holder = new THREE.Group().add(obj);
      holder.scale.setScalar(1 / Math.max(size.x, size.y, size.z));
      return { holder, flat: def.flat, sizeMul: def.sizeMul || 1, weight: def.weight / parts.length };
    });
  },

  // Placement : rayons tirés dans le cône de chaque spot, une plante là où un rayon touche un mur
  place() {
    const { car, count, coneFactor, spreadTime } = this.data;
    this.el.sceneEl.object3D.updateMatrixWorld(true);
    const walls = [...document.querySelectorAll(".lit-surface")].map((el) => el.getObject3D("mesh"));
    const lights = [...car.querySelectorAll("[headlight-light]")].map((el) => ({
      pos: el.object3D.getWorldPosition(new THREE.Vector3()),
      dir: new THREE.Vector3(0, 0, -1).applyQuaternion(el.object3D.getWorldQuaternion(new THREE.Quaternion())),
      angle: THREE.MathUtils.degToRad(el.getAttribute("light").angle),
    }));
    const ray = new THREE.Raycaster();
    const points = [];

    for (let i = 0; i < count * 30 && points.length < count; i++) {
      const L = lights[i % lights.length];
      const a = Math.sqrt(Math.random()) * L.angle * coneFactor;
      const side = new THREE.Vector3().crossVectors(L.dir, UP).normalize();
      const dir = L.dir.clone().applyAxisAngle(side, a).applyAxisAngle(L.dir, Math.random() * Math.PI * 2);
      ray.set(L.pos, dir);
      const hit = ray.intersectObjects(walls, false)[0];
      if (!hit) continue;

      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (normal.dot(dir) > 0) normal.negate();
      // pas de débordement à gauche de la lumière (vu face au mur)
      const leftOverflow = a > L.angle && dir.clone().sub(L.dir).dot(new THREE.Vector3().crossVectors(normal, UP)) > 0;
      if (Math.abs(normal.y) > 0.5 || leftOverflow || points.some((p) => p.distanceTo(hit.point) < 0.1)) continue;

      points.push(hit.point);
      this.spawn(hit.point, normal, (a / (L.angle * coneFactor)) * spreadTime + Math.random() * 0.3);
    }
  },

  spawn(point, normal, delay) {
    const { size } = this.data;
    let r = Math.random() * this.models.reduce((s, m) => s + m.weight, 0);
    const model = this.models.find((m) => (r -= m.weight) <= 0) || this.models[0];

    const pivot = new THREE.Group();
    pivot.position.copy(point).addScaledVector(normal, model.flat ? 0.01 + Math.random() * 0.05 : 0.01);
    if (model.flat) {
      pivot.lookAt(pivot.position.clone().add(normal));
      pivot.rotateZ((Math.random() - 0.5) * 0.6);
    } else {
      pivot.quaternion.setFromUnitVectors(UP, normal.clone().setY(0.5 + Math.random() * 0.4).normalize());
      pivot.rotateY(Math.random() * Math.PI * 2);
    }

    const grow = new THREE.Group().add(model.holder.clone());
    grow.visible = false;
    pivot.add(grow);
    this.el.object3D.add(pivot);
    this.plants.push({ grow, delay, size: (size.x + Math.pow(Math.random(), 2.2) * (size.y - size.x)) * model.sizeMul });
  },

  // Pousse : chaque plante grandit après son délai (du centre du faisceau vers les bords), puis ne bouge plus
  tick(_, dt) {
    if (this.elapsed === null || !this.plants.length || this.done) return;
    const { growTime, spreadTime } = this.data;
    this.elapsed += dt / 1000;
    this.done = this.elapsed > spreadTime + 0.3 + growTime;
    this.plants.forEach((p) => {
      const k = THREE.MathUtils.clamp((this.elapsed - p.delay) / growTime, 0, 1);
      p.grow.visible = k > 0;
      p.grow.scale.setScalar(easeOutBack(k) * p.size);
    });
  },
});
