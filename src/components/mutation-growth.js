// src/components/mutation-growth.js
// "Mutation" : quand les phares de la voiture s'allument, des plantes (fleurs + herbes mélangées)
// poussent sur la zone du mur réellement éclairée, puis se rétractent quand les phares s'éteignent.
//
// - La zone éclairée est calculée par raycast depuis chaque spot [headlight-light] dans son cône
//   de lumière, contre les objets ayant la classe `.lit-surface` (murs, poteaux).
// - Chaque modèle est normalisé : sa plus grande dimension = 1 m, puis tous reçoivent la même
//   taille finale -> visuellement tous à la même proportion.
// - Écoute les évènements "headlights-on" / "headlights-off" émis par car-headlights.
import AFRAME from "aframe";

const THREE = AFRAME.THREE;

// split : le GLB contient plusieurs plantes éloignées -> une variante par mesh
// flat  : plante plate (lierre, vigne) -> posée à plat contre le mur au lieu de sortir du mur
// weight : fréquence d'apparition (lierre / vigne + fleurs, pas d'herbe sur le mur)
// sizeMul : multiplicateur de taille (le lierre / la vigne couvrent plus de mur)
const MODELS = [
  { src: "models/Flower9.glb", flat: true, weight: 8, sizeMul: 1.5 }, // lierre
  { src: "models/Flower10.glb", flat: true, weight: 8, sizeMul: 1.8 }, // vigne
  { src: "models/Flower2.glb", split: true, weight: 3 },
  { src: "models/Flower3.glb", weight: 2 },
  { src: "models/Flower4.glb", weight: 2 },
  { src: "models/Flower5.glb", weight: 2 },
  { src: "models/Flower6.glb", weight: 2 },
  { src: "models/Flower8.glb", weight: 2 },
];

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeOutBack = (x) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

AFRAME.registerComponent("mutation-growth", {
  schema: {
    car: { type: "selector" }, // entité avec car-headlights
    surfaces: { type: "string", default: ".lit-surface" }, // où les plantes peuvent pousser
    count: { type: "int", default: 220 },
    size: { type: "vec2", default: { x: 0.3, y: 1.3 } }, // taille finale (m) min / max (beaucoup de petites, quelques très grandes)
    spacing: { type: "number", default: 0.1 }, // distance mini entre deux plantes
    coneFactor: { type: "number", default: 1.25 }, // 1 = cône du spot ; > 1 = la mutation déborde de la lumière
    leftOverflow: { type: "boolean", default: false }, // false : pas de débordement à gauche de la lumière (vu face au mur)
    growTime: { type: "number", default: 1.2 }, // durée de pousse d'une plante (s)
    spreadTime: { type: "number", default: 1.5 }, // temps pour que la mutation s'étende du centre au bord (s)
    glow: { type: "number", default: 0.35 }, // lueur "mutante"
    seed: { type: "int", default: 13 },
  },

  init() {
    this.rand = mulberry32(this.data.seed);
    this.plants = [];
    this.materials = [];
    this.progress = 0; // 0 = rien, 1 = tout a poussé
    this.target = 0;
    this.ready = false;

    this.onOn = () => (this.target = 1);
    this.onOff = () => (this.target = 0);
    const car = this.data.car;
    if (car) {
      car.addEventListener("headlights-on", this.onOn);
      car.addEventListener("headlights-off", this.onOff);
      if (car.components["car-headlights"]?.isOn) this.target = 1;
    } else {
      console.warn("mutation-growth : propriété `car` introuvable");
    }

    const loader = new THREE.GLTFLoader();
    const loadAll = Promise.all(
      MODELS.map(
        (def) =>
          new Promise((resolve) =>
            loader.load(
              encodeURI(def.src),
              (gltf) => resolve(this.makeVariants(gltf.scene, def)),
              undefined,
              (err) => {
                console.warn("mutation-growth : impossible de charger", def.src, err);
                resolve([]);
              }
            )
          )
      )
    );
    const sceneReady = new Promise((resolve) =>
      this.el.sceneEl.hasLoaded ? resolve() : this.el.sceneEl.addEventListener("loaded", resolve, { once: true })
    );

    Promise.all([loadAll, sceneReady]).then(([lists]) => {
      this.variants = lists.flat();
      if (!this.variants.length) return;
      // on attend une frame pour que toutes les positions du monde soient à jour
      requestAnimationFrame(() => {
        this.el.sceneEl.object3D.updateMatrixWorld(true);
        this.placePlants();
        this.ready = true;
      });
    });
  },

  remove() {
    const car = this.data.car;
    if (car) {
      car.removeEventListener("headlights-on", this.onOn);
      car.removeEventListener("headlights-off", this.onOff);
    }
    this.plants.forEach((p) => this.el.object3D.remove(p.pivot));
  },

  // ---------- préparation des modèles ----------

  // Rend les matériaux "mutants" : lueur basée sur leur propre couleur / texture
  mutateMaterials(root) {
    const cache = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      const convert = (m) => {
        if (cache.has(m)) return cache.get(m);
        const c = m.clone();
        c.side = THREE.DoubleSide;
        if ("emissive" in c) {
          if (c.map) {
            c.emissiveMap = c.map;
            c.emissive = new THREE.Color("#ffffff");
          } else {
            c.emissive = c.color ? c.color.clone() : new THREE.Color("#7dff9a");
          }
          c.emissiveIntensity = this.data.glow;
          this.materials.push(c);
        }
        cache.set(m, c);
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
    });
  },

  // Recentre un objet et le met à l'échelle : plus grande dimension = 1
  normalize(obj, def) {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const max = Math.max(size.x, size.y, size.z);
    if (!isFinite(max) || max <= 0) return null;

    // flat : centré (collé au mur par l'arrière) ; sinon : base au sol, centré en x/z
    obj.position.sub(def.flat ? new THREE.Vector3(center.x, center.y, box.min.z) : new THREE.Vector3(center.x, box.min.y, center.z));
    const holder = new THREE.Group();
    holder.add(obj);
    holder.scale.setScalar(1 / max);
    return holder;
  },

  makeVariants(scene, def) {
    this.mutateMaterials(scene);
    scene.updateMatrixWorld(true);
    const parts = [];

    if (def.split) {
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.clone();
        o.matrixWorld.decompose(m.position, m.quaternion, m.scale);
        const g = new THREE.Group();
        g.add(m);
        parts.push(g);
      });
    } else {
      parts.push(scene);
    }

    return parts.map((p) => {
      const t = this.normalize(p, def);
      return t ? { template: t, flat: !!def.flat, sizeMul: def.sizeMul || 1 } : null;
    }).filter(Boolean).map((v, i, arr) => ((v.weight = (def.weight || 1) / arr.length), v));
  },

  pickVariant() {
    const total = this.variants.reduce((s, v) => s + v.weight, 0);
    let p = this.rand() * total;
    for (const v of this.variants) {
      p -= v.weight;
      if (p <= 0) return v;
    }
    return this.variants[this.variants.length - 1];
  },

  // ---------- placement sur la zone éclairée ----------

  placePlants() {
    const d = this.data;
    const car = d.car;
    if (!car) return;

    const targets = [];
    this.el.sceneEl.querySelectorAll(d.surfaces).forEach((el) => {
      const mesh = el.getObject3D("mesh");
      if (mesh) targets.push(mesh);
    });
    if (!targets.length) {
      console.warn("mutation-growth : aucune surface", d.surfaces);
      return;
    }

    const lights = Array.from(car.querySelectorAll("[headlight-light]")).map((el) => {
      const cfg = el.getAttribute("light");
      const pos = el.object3D.getWorldPosition(new THREE.Vector3());
      const q = el.object3D.getWorldQuaternion(new THREE.Quaternion());
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(q).normalize();
      return { pos, dir, angle: THREE.MathUtils.degToRad(cfg.angle || 30), distance: cfg.distance || 30 };
    });
    if (!lights.length) return;

    const raycaster = new THREE.Raycaster();
    const hits = [];
    const maxTries = d.count * 30;

    for (let i = 0; i < maxTries && hits.length < d.count; i++) {
      const L = lights[i % lights.length];
      // direction aléatoire dans le cône (distribution uniforme sur le disque)
      const a = Math.sqrt(this.rand()) * L.angle * d.coneFactor;
      const phi = this.rand() * Math.PI * 2;
      const perp1 = new THREE.Vector3().crossVectors(L.dir, Math.abs(L.dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
      const perp2 = new THREE.Vector3().crossVectors(L.dir, perp1).normalize();
      const dir = L.dir.clone().multiplyScalar(Math.cos(a))
        .addScaledVector(perp1, Math.sin(a) * Math.cos(phi))
        .addScaledVector(perp2, Math.sin(a) * Math.sin(phi))
        .normalize();

      raycaster.set(L.pos, dir);
      raycaster.far = L.distance;
      const hit = raycaster.intersectObjects(targets, false)[0];
      if (!hit || !hit.face) continue;

      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
      if (Math.abs(normal.y) > 0.5) continue; // seulement les surfaces verticales
      if (normal.dot(dir) > 0) normal.negate(); // face tournée vers la lumière

      // côté gauche (pour quelqu'un face au mur) : on coupe ce qui dépasse de la zone éclairée
      if (!d.leftOverflow && a > L.angle) {
        const left = new THREE.Vector3().crossVectors(normal, new THREE.Vector3(0, 1, 0)).normalize();
        if (dir.clone().sub(L.dir).dot(left) > 0) continue;
      }
      if (hits.some((h) => h.point.distanceTo(hit.point) < d.spacing)) continue;

      hits.push({ point: hit.point.clone(), normal, offAxis: a / (L.angle * d.coneFactor) });
    }

    hits.forEach((h) => this.spawn(h));
    this.maxDelay = d.spreadTime + 0.3;
    console.log(`mutation-growth : ${this.plants.length} plantes sur la zone éclairée`);
  },

  spawn({ point, normal, offAxis }) {
    const d = this.data;
    const v = this.pickVariant();
    // distribution "surprenante" : beaucoup de petites, quelques géantes
    const size = (d.size.x + Math.pow(this.rand(), 2.2) * (d.size.y - d.size.x)) * v.sizeMul;

    const pivot = new THREE.Group();
    // décalage aléatoire pour que les plantes plates superposées ne scintillent pas
    pivot.position.copy(point).addScaledVector(normal, v.flat ? 0.01 + this.rand() * 0.05 : 0.01);

    if (v.flat) {
      // à plat contre le mur : z = normale du mur, y = vers le haut
      const up = new THREE.Vector3(0, 1, 0);
      const x = new THREE.Vector3().crossVectors(up, normal).normalize();
      const y = new THREE.Vector3().crossVectors(normal, x).normalize();
      pivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, normal));
      pivot.rotateZ((this.rand() - 0.5) * 0.6);
    } else {
      // sort du mur, un peu tournée vers le haut (cherche la lumière)
      const up = normal.clone().add(new THREE.Vector3(0, 0.5 + this.rand() * 0.4, 0)).normalize();
      pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      pivot.rotateY(this.rand() * Math.PI * 2);
    }

    const grow = new THREE.Group();
    grow.add(v.template.clone(true));
    grow.scale.setScalar(0);
    grow.visible = false;
    pivot.add(grow);
    this.el.object3D.add(pivot);

    this.plants.push({
      pivot,
      grow,
      size,
      // la mutation part du centre du faisceau et s'étend vers les bords
      delay: offAxis * d.spreadTime + this.rand() * 0.3,
      phase: this.rand() * Math.PI * 2,
    });
  },

  // ---------- animation ----------

  tick(time, dt) {
    if (!this.ready || !this.plants.length) return;
    const d = this.data;
    const total = this.maxDelay + d.growTime;
    const step = (dt || 16) / 1000 / total;

    if (this.target > this.progress) this.progress = Math.min(1, this.progress + step);
    else if (this.target < this.progress) this.progress = Math.max(0, this.progress - step * 2); // se rétracte 2x plus vite

    // tout a fini de pousser (ou tout est rentré) : plus rien ne bouge, on ne recalcule plus
    const settled = this.progress === this.target;
    if (settled && this.done) return;
    this.done = settled;

    const t = this.progress * total;

    this.plants.forEach((p) => {
      const local = THREE.MathUtils.clamp((t - p.delay) / d.growTime, 0, 1);
      p.grow.visible = local > 0;
      if (!p.grow.visible) return;
      // pousse avec un petit rebond, puis reste immobile à sa taille finale
      p.grow.scale.setScalar(Math.max(0, easeOutBack(local)) * p.size);
    });

    // lueur mutante fixe (suit seulement l'apparition)
    const glow = d.glow * this.progress;
    this.materials.forEach((m) => (m.emissiveIntensity = glow));
  },
});
