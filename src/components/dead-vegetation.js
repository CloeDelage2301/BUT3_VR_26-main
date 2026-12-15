// src/components/dead-vegetation.js
// Répartit aléatoirement beaucoup d'herbe morte (Grass1/2/3.glb) dans tout le parking :
// sol (en touffes), pied des murs, autour des épaves/poteaux et dans les fissures des murs.
//
// - Chaque GLB est chargé une seule fois. Chaque mesh qu'il contient devient une "variante"
//   recentrée (base posée à y = 0, centrée en x/z) : ça corrige les modèles mal placés
//   (ex : Grass1 dont les touffes sont décalées de ~63 m avec un scale de 100).
// - La taille est fixée en MÈTRES (hauteur réelle), à l'échelle des voitures (~1.3 m de haut).
// - Rendu en InstancedMesh : des centaines de touffes pour quelques draw calls seulement.
import AFRAME from "aframe";

const THREE = AFRAME.THREE;

// height : [min, max] hauteur finale en mètres
const MODELS = [
  { src: "models/Grass1.glb", height: [0.18, 0.45], weight: 3 },
  { src: "models/Grass2.glb", height: [0.2, 0.5], weight: 2 },
  { src: "models/Grass3.glb", height: [0.2, 0.42], weight: 3 },
];

// Teintes "herbe sèche" : multipliées avec la texture en dégradé (garde le dégradé du modèle)
const DRY_TINTS = ["#d9b77a", "#c9a36a", "#b8925a", "#e0c690", "#a88a60", "#c2a57e"];
// Couleurs pleines pour les modèles sans texture
const DEAD_COLORS = ["#8a7a4a", "#6e5f3a", "#9c8a5a", "#5a5236", "#7a6a3e", "#a39566"];

// Zones sans herbe (voitures + poteaux) : [x, z, rayon]
const AVOID = [
  [1.2, -9.6, 2.4], // voiture phares
  [-3.6, -3.35, 1.9],
  [3.6, -6.05, 1.4],
  [3.6, -3.2, 1.4],
  [-3.6, -8.75, 1.4],
  [-6.6, -1.5, 0.45], [-6.6, -6.5, 0.45], [-6.6, -11, 0.45],
  [6.6, -1.5, 0.45], [6.6, -6.5, 0.45], [6.6, -11, 0.45],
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

AFRAME.registerComponent("dead-vegetation", {
  schema: {
    seed: { type: "int", default: 7 },
    floorClusters: { type: "int", default: 140 }, // groupes de touffes sur le sol
    clusterSize: { type: "int", default: 6 }, // touffes max par groupe
    scattered: { type: "int", default: 200 }, // touffes isolées sur le sol
    wallBase: { type: "int", default: 320 }, // herbe au pied des murs
    aroundObstacles: { type: "int", default: 14 }, // touffes autour de chaque épave / poteau
    onWalls: { type: "int", default: 90 }, // herbe qui sort des murs
    // limites du parking (intérieur des murs)
    minX: { type: "number", default: -8.8 },
    maxX: { type: "number", default: 8.8 },
    minZ: { type: "number", default: -19.8 },
    maxZ: { type: "number", default: 3.8 },
    wallHeight: { type: "number", default: 3.2 },
  },

  init() {
    this.rand = mulberry32(this.data.seed);
    const loader = new THREE.GLTFLoader();

    Promise.all(
      MODELS.map(
        (def) =>
          new Promise((resolve) =>
            loader.load(
              def.src,
              (gltf) => resolve(this.extractVariants(gltf.scene, def)),
              undefined,
              (err) => {
                console.warn("dead-vegetation : impossible de charger", def.src, err);
                resolve([]);
              }
            )
          )
      )
    ).then((lists) => {
      this.variants = lists.flat();
      if (!this.variants.length) return;
      this.populate();
      this.build();
    });
  },

  // Un mesh du GLB = une variante, géométrie recentrée et "bakée" (transformations du GLB appliquées)
  extractVariants(scene, def) {
    scene.updateMatrixWorld(true);
    const variants = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      geo.computeBoundingBox();
      const b = geo.boundingBox;
      const h = b.max.y - b.min.y;
      if (h <= 0) return;
      geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      geo.scale(1 / h, 1 / h, 1 / h); // hauteur normalisée à 1 m

      const src = Array.isArray(o.material) ? o.material[0] : o.material;
      const map = src && src.map ? src.map : null;
      const palette = map ? DRY_TINTS : DEAD_COLORS;
      const materials = palette.map(
        (c) =>
          new THREE.MeshStandardMaterial({
            map,
            color: c,
            roughness: 1,
            metalness: 0,
            side: THREE.DoubleSide,
          })
      );
      variants.push({ geo, materials, def, items: materials.map(() => []) });
    });
    // le poids du modèle est réparti entre ses variantes
    variants.forEach((v) => (v.weight = def.weight / variants.length));
    return variants;
  },

  r(min, max) {
    return min + this.rand() * (max - min);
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

  isFree(x, z) {
    return AVOID.every(([ax, az, r]) => (x - ax) ** 2 + (z - az) ** 2 > r * r);
  },

  inside(x, z) {
    const d = this.data;
    return x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ;
  },

  // Ajoute une touffe : base posée en `position`, "haut" de la plante orienté selon `up`
  add(position, up = new THREE.Vector3(0, 1, 0), sizeMul = 1) {
    const v = this.pickVariant();
    const h = this.r(v.def.height[0], v.def.height[1]) * sizeMul;

    const local = new THREE.Object3D();
    local.rotation.set(this.r(-0.3, 0.3), this.rand() * Math.PI * 2, this.r(-0.3, 0.3)); // plante affaissée
    local.scale.set(h * this.r(0.85, 1.25), h, h * this.r(0.85, 1.25));
    local.updateMatrix();

    const pivot = new THREE.Matrix4().compose(
      position,
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.clone().normalize()),
      new THREE.Vector3(1, 1, 1)
    );
    const m = pivot.multiply(local.matrix);
    v.items[Math.floor(this.rand() * v.materials.length)].push(m);
  },

  addFloor(x, z, sizeMul) {
    if (this.inside(x, z) && this.isFree(x, z)) this.add(new THREE.Vector3(x, 0.02, z), undefined, sizeMul);
  },

  populate() {
    const d = this.data;

    // 1) Sol : groupes de touffes (plus naturel que du pur aléatoire)
    for (let c = 0; c < d.floorClusters; c++) {
      const cx = this.r(d.minX, d.maxX);
      const cz = this.r(d.minZ, d.maxZ);
      const n = 2 + Math.floor(this.rand() * (d.clusterSize - 1));
      const spread = this.r(0.3, 0.9);
      for (let k = 0; k < n; k++) {
        this.addFloor(cx + this.r(-spread, spread), cz + this.r(-spread, spread), this.r(0.8, 1.2));
      }
    }

    // 2) Sol : touffes isolées un peu partout (petites, comme dans les fissures du béton)
    for (let k = 0; k < d.scattered; k++) {
      this.addFloor(this.r(d.minX, d.maxX), this.r(d.minZ, d.maxZ), this.r(0.5, 0.9));
    }

    // 3) Pied des murs : bande dense et plus haute le long des 3 murs
    for (let k = 0; k < d.wallBase; k++) {
      const side = Math.floor(this.rand() * 3);
      const off = Math.pow(this.rand(), 2) * 0.8; // plus dense collé au mur
      const sizeMul = this.r(1.1, 1.6) - off * 0.4;
      if (side === 0) this.addFloor(d.minX + 0.05 + off, this.r(d.minZ, d.maxZ), sizeMul);
      else if (side === 1) this.addFloor(d.maxX - 0.05 - off, this.r(d.minZ, d.maxZ), sizeMul);
      else this.addFloor(this.r(d.minX, d.maxX), d.minZ + 0.05 + off, sizeMul);
    }

    // 4) Autour des épaves et des poteaux (la nature reprend ses droits)
    AVOID.slice(1).forEach(([ax, az, r]) => {
      for (let k = 0; k < d.aroundObstacles; k++) {
        const a = this.rand() * Math.PI * 2;
        const dist = r + 0.05 + Math.pow(this.rand(), 2) * 0.6;
        this.addFloor(ax + Math.cos(a) * dist, az + Math.sin(a) * dist, this.r(1, 1.5));
      }
    });

    // 5) Dans les murs : touffes qui sortent des fissures, un peu tournées vers le haut
    for (let k = 0; k < d.onWalls; k++) {
      const side = Math.floor(this.rand() * 3);
      const y = this.rand() < 0.6 ? this.r(0.15, 1.0) : this.r(1.0, d.wallHeight - 0.2); // plus souvent en bas
      let pos, up;
      if (side === 0) { pos = new THREE.Vector3(d.minX, y, this.r(d.minZ, d.maxZ)); up = new THREE.Vector3(1, 0.4, 0); }
      else if (side === 1) { pos = new THREE.Vector3(d.maxX, y, this.r(d.minZ, d.maxZ)); up = new THREE.Vector3(-1, 0.4, 0); }
      else { pos = new THREE.Vector3(this.r(d.minX, d.maxX), y, d.minZ); up = new THREE.Vector3(0, 0.4, 1); }
      this.add(pos, up, this.r(0.5, 0.9));
    }
  },

  // Une InstancedMesh par (variante, teinte)
  build() {
    this.meshes = [];
    this.variants.forEach((v) => {
      v.items.forEach((list, i) => {
        if (!list.length) return;
        const mesh = new THREE.InstancedMesh(v.geo, v.materials[i], list.length);
        list.forEach((m, k) => mesh.setMatrixAt(k, m));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        this.el.object3D.add(mesh);
        this.meshes.push(mesh);
      });
    });
    const total = this.meshes.reduce((s, m) => s + m.count, 0);
    console.log(`dead-vegetation : ${total} touffes, ${this.meshes.length} draw calls`);
  },

  remove() {
    (this.meshes || []).forEach((m) => this.el.object3D.remove(m));
  },
});
