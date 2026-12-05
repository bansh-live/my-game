import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Assets, Batch, ROAD_HALF, SEG_LEN, disposeObject } from "./assets";
import { THEMES } from "./config";

const NUM_SEGS = 10;
const RECYCLE_Z = 100;

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- kits
type Rng = () => number;

function addBuilding(
  b: Batch,
  A: Assets,
  mat: THREE.Material,
  bx: number,
  h: number,
  bz: number,
  cx: number,
  yBase: number,
  cz: number,
  r: Rng,
) {
  const g = A.building(bx, h, bz, Math.floor(r() * 8) / 8, Math.floor(r() * 8) / 8);
  b.add(mat, g, cx, yBase + h / 2, cz);
  g.dispose();
}

function lamps(b: Batch, A: Assets, color: THREE.Material, x: number, s: number, h = 4) {
  for (let i = 0; i < 4; i++) {
    const z = -15 + i * 10;
    b.add(A.m.metal, A.box(0.12, h, 0.12), s * x, h / 2, z);
    b.add(A.m.metal, A.box(1.2, 0.1, 0.1), s * (x - 0.55), h, z);
    b.add(color, A.box(0.5, 0.08, 0.3), s * (x - 1.0), h - 0.06, z);
  }
}

function gantry(b: Batch, A: Assets, z: number, h: number, c1: THREE.Material, c2: THREE.Material) {
  for (const s of [-1, 1]) b.add(A.m.metal, A.box(0.35, h, 0.5), s * (ROAD_HALF + 0.7), h / 2, z);
  b.add(A.m.metal, A.box(ROAD_HALF * 2 + 2.2, 0.5, 0.6), 0, h, z);
  b.add(c1, A.box(ROAD_HALF * 2 + 1.4, 0.1, 0.1), 0, h - 0.35, z + 0.3);
  b.add(c2, A.box(ROAD_HALF * 2 + 1.4, 0.08, 0.08), 0, h + 0.3, z + 0.3);
  for (let i = -2; i <= 2; i++) b.add(c1, A.box(0.4, 0.1, 0.3), i * 1.8, h - 0.45, z + 0.1);
}

function cityKit(A: Assets, r: Rng, v: number): THREE.Group {
  const b = new Batch();
  const N = A.neon;
  for (const s of [-1, 1]) {
    const acc = s < 0 ? N.cyan : N.magenta;
    const acc2 = s < 0 ? N.magenta : N.cyan;
    b.add(A.m.concrete, A.box(4.2, 0.4, SEG_LEN), s * (ROAD_HALF + 2.1), -0.2, 0);
    b.add(acc, A.box(0.12, 0.1, SEG_LEN), s * (ROAD_HALF + 0.08), 0.05, 0);
    b.add(acc2, A.box(0.08, 0.08, SEG_LEN), s * (ROAD_HALF + 0.35), 1.0, 0);
    for (let i = 0; i < 5; i++) b.add(A.m.metal, A.box(0.14, 1.0, 0.14), s * (ROAD_HALF + 0.35), 0.5, -16 + i * 8);
    b.add(A.glowMats[s < 0 ? "cyan" : "magenta"], A.plane(3, SEG_LEN), s * (ROAD_HALF + 1.5), 0.03, 0, s < 0 ? -1 : 1, 1, 1, -Math.PI / 2, 0, 0);
    lamps(b, A, r() < 0.5 ? N.white : acc, ROAD_HALF + 0.9, s);

    // near buildings
    let z = -SEG_LEN / 2;
    let signDone = false;
    while (z < SEG_LEN / 2 - 4) {
      const bz = Math.min(7 + r() * 5, SEG_LEN / 2 - z);
      const bx = 7 + r() * 5;
      const h = 20 + r() * 50;
      const cx = s * (ROAD_HALF + 4.2 + bx / 2 + r() * 1.0);
      const cz = z + bz / 2;
      const mi = (r() * A.facade.length) | 0;
      addBuilding(b, A, A.facade[mi], bx, h + 4, bz, cx, -2, cz, r);
      const trim = [N.cyan, N.magenta, N.purple, N.orange][(r() * 4) | 0];
      b.add(trim, A.box(bx + 0.3, 0.3, bz + 0.3), cx, h + 2.15, cz);
      const faceX = cx - s * (bx / 2);
      b.add(trim, A.box(0.12, 0.18, bz), faceX - s * 0.06, 5 + r() * 14, cz);
      b.add(acc, A.box(0.14, h * 0.7, 0.14), faceX - s * 0.07, h * 0.35, cz - bz / 2 + 0.07);
      if (r() < 0.35) {
        b.add(A.m.metal, A.cyl(0.1, 0.14, 9, 5), cx, h + 6.5, cz);
        b.add(N.red, A.sphere(0.25, 6, 5), cx, h + 11, cz);
      }
      if (!signDone && r() < 0.5 && bz > 8) {
        signDone = true;
        b.add(A.signs[(r() * A.signs.length) | 0], A.plane(bz - 1, (bz - 1) * 0.5), faceX - s * 0.12, 8 + r() * 8, cz, 1, 1, 1, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      }
      z += bz + r() * 1.2;
    }
    // far buildings
    z = -SEG_LEN / 2;
    while (z < SEG_LEN / 2 - 6) {
      const bz = Math.min(10 + r() * 7, SEG_LEN / 2 - z);
      const bx = 10 + r() * 8;
      const h = 50 + r() * 70;
      const cx = s * (ROAD_HALF + 4.2 + 14 + bx / 2 + r() * 8);
      const mi = (r() * A.facadeDim.length) | 0;
      addBuilding(b, A, A.facadeDim[mi], bx, h + 4, bz, cx, -2, z + bz / 2, r);
      b.add([N.cyan, N.magenta, N.orange][(r() * 3) | 0], A.box(bx + 0.4, 0.4, bz + 0.4), cx, h + 2.2, z + bz / 2);
      z += bz + r() * 4;
    }
    // vertical blade sign + hologram
    const zs = -14 + r() * 28;
    const ys = 7 + r() * 5;
    b.add(A.m.metal, A.box(0.2, ys, 0.2), s * (ROAD_HALF + 1.0), ys / 2, zs);
    b.add(A.signs[(r() * A.signs.length) | 0], A.plane(4.2, 2.1), s * (ROAD_HALF + 2.9), ys + 0.6, zs);
    b.add(A.m.metal, A.box(2.0, 0.12, 0.12), s * (ROAD_HALF + 1.8), ys - 0.2, zs);
    if (r() < 0.8) {
      b.add(A.holo[(r() * 3) | 0], A.plane(3.2, 6.4), s * (ROAD_HALF + 3.4), 9.5, -zs, 1, 1, 1, 0, -s * 0.35, 0);
    }
  }
  if (v !== 0) gantry(b, A, -4 + r() * 8, 7.4, N.cyan, N.magenta);
  return b.build();
}

function tunnelKit(A: Assets, r: Rng, v: number): THREE.Group {
  const b = new Batch();
  const N = A.neon;
  const W = 5.3;
  for (const s of [-1, 1]) {
    addBuilding(b, A, A.facadeDim[2], 0.6, 8, SEG_LEN, s * (W + 0.3), 0, 0, r);
    b.add(A.m.concrete, A.box(1.2, 0.4, SEG_LEN), s * (ROAD_HALF + 0.5), -0.2, 0);
    b.add(s < 0 ? N.cyan : N.magenta, A.box(0.1, 0.1, SEG_LEN), s * (W - 0.05), 0.35, 0);
    b.add(s < 0 ? N.magenta : N.cyan, A.box(0.08, 0.08, SEG_LEN), s * (W - 0.05), 3.4, 0);
    b.add(N.white, A.box(0.2, 0.05, SEG_LEN), s * 2.3, 7.2, 0);
    b.add(A.m.metal, A.cyl(0.18, 0.18, SEG_LEN, 8), s * 3.9, 6.6, 0, 1, 1, 1, Math.PI / 2, 0, 0);
    b.add(N.orange, A.cyl(0.19, 0.19, 0.4, 8), s * 3.9, 6.6, -10, 1, 1, 1, Math.PI / 2, 0, 0);
    b.add(N.orange, A.cyl(0.19, 0.19, 0.4, 8), s * 3.9, 6.6, 10, 1, 1, 1, Math.PI / 2, 0, 0);
    for (let i = 0; i < 10; i++) b.add(N.orange, A.box(0.08, 0.35, 1.2), s * (W - 0.06), 1.1, -18 + i * 4);
    b.add(A.signs[(r() * A.signs.length) | 0], A.plane(3, 1.5), s * (W - 0.1), 4.6, -10 + r() * 20, 1, 1, 1, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
  }
  addBuilding(b, A, A.facadeDim[(r() * 6) | 0], 12, 0.6, SEG_LEN, 0, 7.2, 0, r);
  b.add(N.magenta, A.box(0.3, 0.06, SEG_LEN), 0, 6.9, 0);
  for (let i = 0; i < 4; i++) {
    const z = -15 + i * 10;
    for (const s of [-1, 1]) b.add(A.m.concrete, A.box(0.5, 7.4, 0.6), s * (W - 0.15), 3.7, z);
    b.add(A.m.concrete, A.box(W * 2, 0.5, 0.6), 0, 7.2, z);
    b.add(i % 2 ? N.cyan : N.magenta, A.box(W * 2 - 0.5, 0.08, 0.08), 0, 6.9, z + 0.32);
    for (const s of [-1, 1]) b.add(i % 2 ? N.magenta : N.cyan, A.box(0.08, 6.4, 0.08), s * (W - 0.45), 3.4, z + 0.32);
  }
  if (v === 1) {
    b.add(A.holo[1], A.plane(3, 4.5), 0, 4.8, -8, 1, 1, 1, 0, 0, 0);
  }
  return b.build();
}

function roofKit(A: Assets, r: Rng, v: number): THREE.Group {
  const b = new Batch();
  const N = A.neon;
  for (const s of [-1, 1]) {
    const acc = s < 0 ? N.orange : N.purple;
    b.add(A.m.concrete, A.box(0.6, 1.0, SEG_LEN), s * (ROAD_HALF + 0.3), 0.5, 0);
    b.add(acc, A.box(0.14, 0.08, SEG_LEN), s * (ROAD_HALF + 0.3), 1.04, 0);
    b.add(s < 0 ? N.cyan : N.magenta, A.box(0.1, 0.1, SEG_LEN), s * (ROAD_HALF + 0.02), 0.06, 0);
    b.add(A.m.concrete, A.box(3.0, 0.5, SEG_LEN), s * (ROAD_HALF + 2.3), -0.25, 0);
    b.add(A.glowMats[s < 0 ? "orange" : "purple"], A.plane(3, SEG_LEN), s * (ROAD_HALF + 1.8), 0.03, 0, s < 0 ? -1 : 1, 1, 1, -Math.PI / 2, 0, 0);
    lamps(b, A, N.orange, ROAD_HALF + 0.5, s, 5);
    // rooftop clutter
    for (let i = 0; i < 3; i++) {
      const z = -16 + i * 13 + r() * 4;
      const kind = r();
      const x = s * (ROAD_HALF + 2.3 + r() * 2);
      if (kind < 0.4) {
        b.add(A.m.metal, A.box(2.2, 1.4, 2.0), x, 0.7, z);
        b.add(acc, A.box(1.4, 0.06, 0.06), x, 1.45, z - 1.02);
      } else if (kind < 0.7) {
        b.add(A.m.metal, A.cyl(1.1, 1.1, 2.4, 10), x, 1.2, z);
        b.add(N.cyan, A.cyl(1.12, 1.12, 0.12, 10), x, 2.0, z);
      } else {
        b.add(A.m.metal, A.cyl(0.08, 0.1, 9, 5), x, 4.5, z);
        b.add(N.red, A.sphere(0.2, 6, 5), x, 9, z);
      }
    }
    // distant towers that rise from far below
    let z = -SEG_LEN / 2;
    while (z < SEG_LEN / 2 - 6) {
      const bz = Math.min(9 + r() * 7, SEG_LEN / 2 - z);
      const bx = 9 + r() * 8;
      const top = -8 + r() * 46;
      const H = top + 90;
      const cx = s * (ROAD_HALF + 12 + bx / 2 + r() * 22);
      const mi = (r() * 6) | 0;
      addBuilding(b, A, r() < 0.6 ? A.facade[mi] : A.facadeDim[mi], bx, H, bz, cx, -90, z + bz / 2, r);
      b.add([N.cyan, N.magenta, N.orange][(r() * 3) | 0], A.box(bx + 0.4, 0.4, bz + 0.4), cx, top + 0.2, z + bz / 2);
      if (r() < 0.35) b.add(A.signs[(r() * A.signs.length) | 0], A.plane(bz * 0.9, bz * 0.45), cx - s * (bx / 2 + 0.1), top - 6 - r() * 8, z + bz / 2, 1, 1, 1, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      z += bz + r() * 6;
    }
  }
  if (v !== 2) gantry(b, A, -6 + r() * 12, 7.8, N.orange, N.purple);
  b.add(A.holo[2], A.plane(4, 8), (r() < 0.5 ? -1 : 1) * 10.5, 10, -8 + r() * 16, 1, 1, 1, 0, 0.2, 0);
  return b.build();
}

function industrialKit(A: Assets, r: Rng, v: number): THREE.Group {
  const b = new Batch();
  const N = A.neon;
  for (const s of [-1, 1]) {
    b.add(A.m.concrete, A.box(30, 0.4, SEG_LEN), s * (ROAD_HALF + 15), -0.2, 0);
    b.add(N.yellow, A.box(0.2, 0.06, SEG_LEN), s * (ROAD_HALF + 0.12), 0.04, 0);
    b.add(A.glowMats.orange, A.plane(3, SEG_LEN), s * (ROAD_HALF + 1.5), 0.03, 0, s < 0 ? -1 : 1, 1, 1, -Math.PI / 2, 0, 0);
    for (let i = 0; i < 4; i++) {
      const z = -15 + i * 10;
      b.add(A.m.metal, A.box(0.12, 2.4, 0.12), s * (ROAD_HALF + 0.5), 1.2, z);
      b.add(i % 2 ? N.orange : N.red, A.box(0.32, 0.32, 0.32), s * (ROAD_HALF + 0.5), 2.55, z);
    }
    // pipes
    b.add(A.m.metal, A.cyl(0.4, 0.4, SEG_LEN, 8), s * (ROAD_HALF + 2.2), 3.2, 0, 1, 1, 1, Math.PI / 2, 0, 0);
    b.add(N.orange, A.cyl(0.42, 0.42, 0.3, 8), s * (ROAD_HALF + 2.2), 3.2, -10, 1, 1, 1, Math.PI / 2, 0, 0);
    b.add(N.orange, A.cyl(0.42, 0.42, 0.3, 8), s * (ROAD_HALF + 2.2), 3.2, 10, 1, 1, 1, Math.PI / 2, 0, 0);
    for (let i = 0; i < 4; i++) b.add(A.m.metal, A.box(0.2, 3.2, 0.2), s * (ROAD_HALF + 2.2), 1.6, -15 + i * 10);
    // containers
    for (let i = 0; i < 2; i++) {
      const z = -14 + i * 24 + r() * 4;
      const stack = 1 + ((r() * 3) | 0);
      const x = s * (ROAD_HALF + 5.5 + r() * 3);
      for (let k = 0; k < stack; k++) {
        b.add(A.carBodies[(r() * 6) | 0], A.box(2.6, 2.6, 6.4), x, 1.3 + k * 2.65, z);
        b.add(N.orange, A.box(2.65, 0.08, 6.45), x, 2.65 + k * 2.65, z);
      }
    }
    // tank / chimney / factory
    const tz = -8 + r() * 16;
    const tx = s * (ROAD_HALF + 11 + r() * 6);
    const th = 8 + r() * 6;
    b.add(A.m.metal, A.cyl(4.2, 4.2, th, 16), tx, th / 2, tz);
    b.add(N.orange, A.cyl(4.24, 4.24, 0.25, 16), tx, th * 0.7, tz);
    b.add(N.cyan, A.cyl(4.24, 4.24, 0.1, 16), tx, th * 0.4, tz);
    b.add(A.m.metal, A.sphere(4.2, 14, 6), tx, th, tz, 1, 0.35, 1);
    const cx = s * (ROAD_HALF + 20 + r() * 8);
    const cz = -14 + r() * 28;
    b.add(A.m.concrete, A.cyl(1.4, 2.2, 38, 10), cx, 19, cz);
    b.add(N.red, A.cyl(1.45, 1.6, 1.2, 10), cx, 35, cz);
    b.add(N.red, A.sphere(0.4, 6, 5), cx, 38.6, cz);
    b.add(N.orange, A.sphere(1.0, 8, 6), cx, 39.2, cz, 1, 1.5, 1);
    let z = -SEG_LEN / 2;
    while (z < SEG_LEN / 2 - 6) {
      const bz = Math.min(10 + r() * 8, SEG_LEN / 2 - z);
      const bx = 8 + r() * 8;
      const h = 8 + r() * 16;
      const x = s * (ROAD_HALF + 28 + bx / 2 + r() * 6);
      addBuilding(b, A, A.facadeDim[[3, 0, 5][(r() * 3) | 0]], bx, h, bz, x, 0, z + bz / 2, r);
      b.add(N.orange, A.box(bx + 0.3, 0.25, bz + 0.3), x, h + 0.1, z + bz / 2);
      z += bz + r() * 6;
    }
  }
  if (v !== 1) {
    const z = -6 + r() * 12;
    for (const s of [-1, 1]) b.add(A.m.metal, A.box(0.7, 14, 0.7), s * 8.5, 7, z);
    b.add(A.m.metal, A.box(17.7, 0.9, 0.9), 0, 14, z);
    b.add(N.orange, A.box(17.7, 0.1, 0.1), 0, 13.5, z + 0.5);
    b.add(N.white, A.box(1, 0.15, 0.6), 0, 13.4, z);
  }
  return b.build();
}

// ---------------------------------------------------------------- world
export interface Segment {
  g: THREE.Group;
  z: number;
  theme: number;
  kit: THREE.Object3D | null;
  gate: THREE.Object3D | null;
}

export class World {
  readonly group = new THREE.Group();
  readonly segments: Segment[] = [];
  private kits: THREE.Group[][] = [];
  private gates: THREE.Group[] = [];
  private extraMats: THREE.Material[] = [];
  private extraTex: THREE.Texture[] = [];
  private extraGeos: THREE.BufferGeometry[] = [];
  private skyGroup = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private starMat: THREE.PointsMaterial;
  private sunMat: THREE.MeshBasicMaterial;
  private sunHaloMat: THREE.MeshBasicMaterial;
  private cur = {
    fog: new THREE.Color(THEMES[0].fog),
    top: new THREE.Color(THEMES[0].skyTop),
    hor: new THREE.Color(THEMES[0].skyHorizon),
    hemiSky: new THREE.Color(THEMES[0].hemiSky),
    hemiGround: new THREE.Color(THEMES[0].hemiGround),
    sun: new THREE.Color(0xff2bd6),
    stars: 1,
    sunOp: 0.9,
  };
  private tmp = new THREE.Color();
  private traffic: Traffic;

  constructor(private A: Assets, quality: string) {
    // kits
    const seeds = [101, 202, 303];
    const builders = [cityKit, tunnelKit, roofKit, industrialKit];
    builders.forEach((fn, ti) => {
      this.kits.push(seeds.map((s, v) => fn(A, mulberry(s * (ti + 3)), v)));
    });

    // gates (zone entrance arches)
    THEMES.forEach((th) => {
      const b = new Batch();
      const acc = A.neon[th.id === "city" ? "cyan" : th.id === "tunnel" ? "magenta" : "orange"];
      for (const s of [-1, 1]) {
        b.add(A.m.metal, A.box(0.6, 10, 0.8), s * (ROAD_HALF + 0.9), 5, 0);
        b.add(acc, A.box(0.1, 9.4, 0.1), s * (ROAD_HALF + 0.55), 4.9, 0.45);
      }
      b.add(A.m.metal, A.box(ROAD_HALF * 2 + 2.4, 1.6, 0.8), 0, 10, 0);
      b.add(acc, A.box(ROAD_HALF * 2 + 1.8, 0.12, 0.12), 0, 9.1, 0.45);
      b.add(acc, A.box(ROAD_HALF * 2 + 1.8, 0.12, 0.12), 0, 10.9, 0.45);
      const g = b.build();
      const tex = this.zoneTexture(th.name, th.accent);
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      this.extraTex.push(tex);
      this.extraMats.push(mat);
      const sign = new THREE.Mesh(this.track(new THREE.PlaneGeometry(ROAD_HALF * 2 + 0.6, 1.4)), mat);
      sign.position.set(0, 10, 0.42);
      g.add(sign);
      this.gates.push(g);
    });

    // segments
    const roadGeo = this.track(new THREE.PlaneGeometry(ROAD_HALF * 2, SEG_LEN));
    for (let i = 0; i < NUM_SEGS; i++) {
      const g = new THREE.Group();
      const road = new THREE.Mesh(roadGeo, A.m.road);
      road.rotation.x = -Math.PI / 2;
      g.add(road);
      this.group.add(g);
      this.segments.push({ g, z: 0, theme: 0, kit: null, gate: null });
    }
    this.reset(0);

    // sky
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: this.cur.top.clone() }, bottom: { value: this.cur.hor.clone() } },
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: [
        "uniform vec3 top;",
        "uniform vec3 bottom;",
        "varying vec3 vP;",
        "void main() {",
        "  float h = normalize(vP).y;",
        "  float t = smoothstep(-0.02, 0.55, h);",
        "  gl_FragColor = vec4(mix(bottom, top, t), 1.0);",
        "#include <colorspace_fragment>",
        "}",
      ].join("\n"),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.extraMats.push(this.skyMat);
    const dome = new THREE.Mesh(this.track(new THREE.SphereGeometry(500, 24, 14)), this.skyMat);
    dome.renderOrder = -10;
    this.skyGroup.add(dome);

    const starGeo = new THREE.BufferGeometry();
    const sp: number[] = [];
    const rnd = mulberry(7);
    for (let i = 0; i < 450; i++) {
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(0.04 + rnd() * 0.96);
      sp.push(Math.sin(ph) * Math.cos(th) * 480, Math.cos(ph) * 480, Math.sin(ph) * Math.sin(th) * 480);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false });
    this.extraMats.push(this.starMat);
    const stars = new THREE.Points(this.track(starGeo), this.starMat);
    stars.renderOrder = -9;
    this.skyGroup.add(stars);

    this.sunMat = new THREE.MeshBasicMaterial({ color: 0xff2bd6, fog: false, transparent: true, depthWrite: false });
    this.sunHaloMat = new THREE.MeshBasicMaterial({ color: 0xff2bd6, map: A.tex.glow, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 });
    this.extraMats.push(this.sunMat, this.sunHaloMat);
    const sun = new THREE.Mesh(this.track(new THREE.CircleGeometry(48, 40)), this.sunMat);
    sun.position.set(0, 85, -440);
    sun.renderOrder = -8;
    const halo = new THREE.Mesh(this.track(new THREE.PlaneGeometry(420, 420)), this.sunHaloMat);
    halo.position.set(0, 85, -438);
    halo.renderOrder = -8;
    this.skyGroup.add(sun, halo);

    this.traffic = new Traffic(A, quality === "low" ? 6 : quality === "medium" ? 12 : 18);
    this.group.add(this.traffic.group);
  }

  private track<T extends THREE.BufferGeometry>(g: T): T {
    this.extraGeos.push(g);
    return g;
  }

  private zoneTexture(name: string, color: number) {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 112;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#05050f";
    c.fillRect(0, 0, 512, 112);
    const col = "#" + color.toString(16).padStart(6, "0");
    c.strokeStyle = col;
    c.shadowColor = col;
    c.shadowBlur = 16;
    c.lineWidth = 5;
    c.strokeRect(6, 6, 500, 100);
    c.fillStyle = col;
    c.font = "900 46px 'Orbitron','Arial Black',Impact,sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(name, 256, 58);
    c.shadowBlur = 0;
    c.fillStyle = "rgba(255,255,255,0.75)";
    c.fillText(name, 256, 58);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  reset(theme: number) {
    this.segments.forEach((seg, i) => {
      seg.z = RECYCLE_Z - SEG_LEN / 2 - i * SEG_LEN;
      seg.g.position.z = seg.z;
      this.assign(seg, theme, theme, false);
    });
  }

  private assign(seg: Segment, theme: number, prevTheme: number, gate: boolean) {
    if (seg.kit) seg.g.remove(seg.kit);
    if (seg.gate) seg.g.remove(seg.gate);
    seg.gate = null;
    const variants = this.kits[theme];
    seg.kit = variants[(Math.random() * variants.length) | 0].clone();
    seg.g.add(seg.kit);
    seg.theme = theme;
    if (gate && prevTheme !== theme) {
      seg.gate = this.gates[theme].clone();
      seg.gate.position.z = SEG_LEN / 2 - 1;
      seg.g.add(seg.gate);
    }
  }

  themeAtPlayer(): number {
    for (const s of this.segments) if (s.z - SEG_LEN / 2 <= 0 && s.z + SEG_LEN / 2 > 0) return s.theme;
    return this.segments[0].theme;
  }

  /** Scroll the road toward the camera, recycling segments to the far end. */
  advance(dz: number, themeAt: (ahead: number) => number) {
    for (const seg of this.segments) {
      seg.z += dz;
      if (seg.z - SEG_LEN / 2 > RECYCLE_Z) {
        let minZ = Infinity;
        let frontTheme = seg.theme;
        for (const o of this.segments) {
          if (o !== seg && o.z < minZ) {
            minZ = o.z;
            frontTheme = o.theme;
          }
        }
        seg.z = minZ - SEG_LEN;
        this.assign(seg, themeAt(-seg.z), frontTheme, true);
      }
      seg.g.position.z = seg.z;
    }
  }

  updateEnv(dt: number, theme: number, camera: THREE.Camera, fog: THREE.Fog, hemi: THREE.HemisphereLight, time: number, worldSpeed: number, quality: string) {
    const th = THEMES[theme];
    const k = 1 - Math.exp(-1.8 * dt);
    const c = this.cur;
    c.fog.lerp(this.tmp.setHex(th.fog), k);
    c.top.lerp(this.tmp.setHex(th.skyTop), k);
    c.hor.lerp(this.tmp.setHex(th.skyHorizon), k);
    c.hemiSky.lerp(this.tmp.setHex(th.hemiSky), k);
    c.hemiGround.lerp(this.tmp.setHex(th.hemiGround), k);
    const sunTarget = th.id === "rooftop" ? 0xff8a1e : th.id === "industrial" ? 0xff3a12 : 0xff2bd6;
    c.sun.lerp(this.tmp.setHex(sunTarget), k);
    c.stars += (th.stars - c.stars) * k;
    const sunOpTarget = th.id === "tunnel" ? 0 : th.id === "industrial" ? 0.5 : 0.95;
    c.sunOp += (sunOpTarget - c.sunOp) * k;

    fog.color.copy(c.fog);
    (this.skyMat.uniforms.top.value as THREE.Color).copy(c.top);
    (this.skyMat.uniforms.bottom.value as THREE.Color).copy(c.fog).lerp(c.hor, 0.55);
    hemi.color.copy(c.hemiSky);
    hemi.groundColor.copy(c.hemiGround);
    this.starMat.opacity = c.stars;
    this.sunMat.color.copy(c.sun);
    this.sunMat.opacity = c.sunOp;
    this.sunHaloMat.color.copy(c.sun);
    this.sunHaloMat.opacity = c.sunOp * 0.6;
    this.skyGroup.position.copy(camera.position);
    this.traffic.update(dt, worldSpeed, theme !== 1, time, quality);
  }

  getSky() {
    return this.skyGroup;
  }

  animate(t: number) {
    const A = this.A;
    A.signs.forEach((m, i) => {
      const f = Math.sin(t * (1.2 + i * 0.27) + i) * 0.5 + 0.5;
      const glitch = Math.sin(t * 19 + i * 7.3) > 0.985 ? 0.25 : 1;
      m.color.setScalar((0.72 + 0.28 * f) * glitch);
    });
    A.holo.forEach((m, i) => {
      m.opacity = (0.42 + 0.16 * Math.sin(t * 3 + i * 2)) * (Math.sin(t * 11 + i) > 0.96 ? 0.4 : 1);
    });
    for (const k of Object.keys(A.glowMats)) A.glowMats[k].opacity = 0.42 + 0.14 * Math.sin(t * 2.2);
    A.tex.energy.offset.y = (t * 1.3) % 1;
    A.tex.energy.offset.x = Math.sin(t * 2) * 0.1;
    A.tex.void.offset.y = (-t * 0.8) % 1;
    A.neon.red.color.setRGB(1, 0.16 + 0.1 * Math.sin(t * 8), 0.29);
  }

  dispose() {
    this.kits.flat().forEach((k) => disposeObject(k));
    this.gates.forEach((k) => disposeObject(k));
    this.extraGeos.forEach((g) => g.dispose());
    this.extraMats.forEach((m) => m.dispose());
    this.extraTex.forEach((t) => t.dispose());
    this.traffic.dispose();
    this.group.removeFromParent();
    this.skyGroup.removeFromParent();
  }
}

// ---------------------------------------------------------------- background flying traffic
interface Flyer {
  x: number;
  y: number;
  z: number;
  v: number;
  rot: number;
}

class Traffic {
  readonly group = new THREE.Group();
  private bodies: THREE.InstancedMesh;
  private lights: THREE.InstancedMesh;
  private data: Flyer[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private count: number;
  private maxCount: number;

  constructor(_A: Assets, count: number) {
    this.maxCount = count;
    this.count = count;
    const body = new THREE.BoxGeometry(2.0, 0.5, 4.4);
    const cab = new THREE.BoxGeometry(1.3, 0.4, 1.9);
    cab.translate(0, 0.4, 0.3);
    const fin = new THREE.BoxGeometry(2.4, 0.08, 0.6);
    fin.translate(0, 0.3, 1.9);
    const bg = mergeGeometries([body, cab, fin])!;
    [body, cab, fin].forEach((g) => g.dispose());
    const l1 = new THREE.BoxGeometry(1.8, 0.14, 0.08);
    l1.translate(0, 0.05, 2.22);
    const l2 = new THREE.BoxGeometry(1.6, 0.1, 0.08);
    l2.translate(0, 0.05, -2.22);
    const l3 = new THREE.BoxGeometry(1.7, 0.05, 3.8);
    l3.translate(0, -0.3, 0);
    const lg = mergeGeometries([l1, l2, l3])!;
    [l1, l2, l3].forEach((g) => g.dispose());
    this.geos.push(bg, lg);
    const bm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mats.push(bm, lm);
    this.bodies = new THREE.InstancedMesh(bg, bm, count);
    this.lights = new THREE.InstancedMesh(lg, lm, count);
    this.bodies.frustumCulled = false;
    this.lights.frustumCulled = false;
    const col = new THREE.Color();
    const palette = [0x00f0ff, 0xff2bd6, 0xff8a1e, 0xa24bff, 0xe8f4ff];
    for (let i = 0; i < count; i++) {
      this.data.push({ x: 0, y: 0, z: 0, v: 0, rot: 0 });
      this.respawn(i, true);
      col.setHex(0x1a1c34).offsetHSL(0, 0, Math.random() * 0.05);
      this.bodies.setColorAt(i, col);
      col.setHex(palette[i % palette.length]);
      this.lights.setColorAt(i, col);
    }
    this.group.add(this.bodies, this.lights);
  }

  private respawn(i: number, initial: boolean) {
    const d = this.data[i];
    const side = Math.random() < 0.5 ? -1 : 1;
    d.x = side * (11 + Math.random() * 38);
    d.y = [9, 14, 20, 28, 36][(Math.random() * 5) | 0] + Math.random() * 2;
    d.z = initial ? -Math.random() * 320 : -300 - Math.random() * 40;
    const oncoming = Math.random() < 0.5;
    d.v = oncoming ? 20 + Math.random() * 30 : -(3 + Math.random() * 8);
    d.rot = oncoming ? Math.PI : 0;
  }

  update(dt: number, speed: number, visible: boolean, time: number, quality: string) {
    this.group.visible = visible;
    if (!visible) return;
    this.count = quality === "low" ? Math.min(6, this.maxCount) : this.maxCount;
    this.bodies.count = this.count;
    this.lights.count = this.count;
    for (let i = 0; i < this.count; i++) {
      const d = this.data[i];
      d.z += (speed + d.v) * dt;
      if (d.z > 70) this.respawn(i, false);
      this.e.set(0, d.rot, Math.sin(time * 1.5 + i) * 0.05);
      this.q.setFromEuler(this.e);
      this.pos.set(d.x, d.y + Math.sin(time * 2 + i * 1.7) * 0.25, d.z);
      this.m4.compose(this.pos, this.q, this.one);
      this.bodies.setMatrixAt(i, this.m4);
      this.lights.setMatrixAt(i, this.m4);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.lights.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.bodies.dispose();
    this.lights.dispose();
    this.group.removeFromParent();
  }
}
