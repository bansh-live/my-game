import * as THREE from "three";
import type { Assets } from "./assets";
import type { PowerId } from "./config";

// ======================================================================= OBSTACLES
export type ObKind = "barrier" | "car" | "truck" | "laserLow" | "laserHigh" | "energy" | "overhead" | "drone" | "gap";

export interface Obstacle {
  kind: ObKind;
  group: THREE.Group;
  model: THREE.Group;
  active: boolean;
  x: number;
  z: number;
  zPrev: number;
  hw: number;
  hd: number;
  yMin: number;
  yMax: number;
  extraV: number;
  counts: boolean;
  passed: boolean;
  toX: number;
  moveZ: number;
  moving: boolean;
  gapLen: number;
  body?: THREE.Mesh;
  props?: THREE.Object3D;
  warn?: THREE.Mesh;
  voidMesh?: THREE.Mesh;
  edges: THREE.Mesh[];
  oncoming: boolean;
}

export interface SpawnOpts {
  extraV?: number;
  counts?: boolean;
  gapLen?: number;
  variant?: number;
  oncoming?: boolean;
  toX?: number;
}

export class ObstacleField {
  readonly group = new THREE.Group();
  readonly list: Obstacle[] = [];

  constructor(private A: Assets) {
    const pre: [ObKind, number][] = [
      ["barrier", 8],
      ["car", 8],
      ["truck", 4],
      ["laserLow", 4],
      ["laserHigh", 4],
      ["energy", 4],
      ["overhead", 6],
      ["drone", 2],
      ["gap", 6],
    ];
    for (const [k, n] of pre) for (let i = 0; i < n; i++) this.create(k);
    const v = A.m.void as THREE.MeshBasicMaterial;
    v.polygonOffset = true;
    v.polygonOffsetFactor = -2;
    v.polygonOffsetUnits = -2;
  }

  private create(kind: ObKind): Obstacle {
    const A = this.A;
    const N = A.neon;
    const group = new THREE.Group();
    const model = new THREE.Group();
    group.add(model);
    const o: Obstacle = {
      kind,
      group,
      model,
      active: false,
      x: 0,
      z: 0,
      zPrev: 0,
      hw: 1,
      hd: 0.5,
      yMin: 0,
      yMax: 1,
      extraV: 0,
      counts: false,
      passed: false,
      toX: 0,
      moveZ: -60,
      moving: false,
      gapLen: 6,
      edges: [],
      oncoming: false,
    };
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = model) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const box = A.box.bind(A);
    const cyl = A.cyl.bind(A);
    const sphere = A.sphere.bind(A);
    const plane = A.plane.bind(A);
    const addWarn = (z: number) => {
      const w = new THREE.Mesh(plane(2.0, 5), A.m.warn);
      w.rotation.x = -Math.PI / 2;
      w.position.set(0, 0.05, z);
      group.add(w);
      o.warn = w;
    };

    switch (kind) {
      case "barrier":
        add(box(1.9, 0.75, 0.6), A.m.hazard, 0, 0.45, 0);
        add(box(2.0, 0.15, 0.8), A.m.metal, 0, 0.075, 0);
        add(box(1.7, 0.06, 0.12), N.orange, 0, 0.86, 0);
        add(sphere(0.1, 6, 5), N.red, 0, 0.96, 0);
        add(box(1.4, 0.05, 0.02), N.cyan, 0, 0.45, 0.31);
        o.hw = 0.95;
        o.hd = 0.38;
        o.yMax = 0.9;
        break;
      case "car":
        o.body = add(box(1.8, 0.45, 3.8), A.carBodies[0], 0, 0.5, 0);
        add(box(1.4, 0.4, 1.8), A.m.glass, 0, 0.92, 0.2);
        add(box(1.7, 0.2, 3.6), A.m.dark, 0, 0.2, 0);
        add(box(1.9, 0.04, 3.9), N.cyan, 0, 0.12, 0);
        add(box(1.5, 0.1, 0.06), N.red, 0, 0.62, 1.92);
        add(box(1.5, 0.08, 0.06), N.white, 0, 0.55, -1.92);
        add(box(1.0, 0.04, 1.0), N.magenta, 0, 1.13, 0.2);
        add(cyl(0.22, 0.22, 0.3, 8), N.orange, -0.55, 0.45, 1.95).rotation.x = Math.PI / 2;
        add(cyl(0.22, 0.22, 0.3, 8), N.orange, 0.55, 0.45, 1.95).rotation.x = Math.PI / 2;
        o.hw = 0.9;
        o.hd = 1.9;
        o.yMax = 1.15;
        addWarn(1.9 + 3.5);
        break;
      case "truck":
        add(box(1.9, 2.1, 4.4), A.m.metal, 0, 1.65, 0.8);
        add(box(1.95, 0.12, 4.45), N.orange, 0, 1.0, 0.8);
        add(box(1.7, 0.06, 4.2), N.cyan, 0, 2.72, 0.8);
        add(box(1.6, 1.3, 1.5), A.carBodies[2], 0, 1.05, -2.2);
        add(box(1.4, 0.5, 0.06), A.m.glass, 0, 1.4, -2.96);
        add(box(1.8, 0.5, 6.0), A.m.dark, 0, 0.35, 0);
        add(box(1.7, 0.12, 0.06), N.red, 0, 0.9, 3.02);
        add(box(1.9, 0.04, 6), N.magenta, 0, 0.1, 0);
        add(box(1.95, 0.06, 4.45), N.yellow, 0, 2.2, 0.8);
        o.hw = 0.98;
        o.hd = 2.95;
        o.yMax = 2.75;
        break;
      case "laserLow":
        for (const s of [-1, 1]) {
          add(box(0.2, 1.0, 0.2), A.m.metal, s * 1.15, 0.5, 0);
          add(box(0.3, 0.12, 0.3), N.red, s * 1.15, 1.04, 0);
        }
        add(box(2.3, 0.05, 0.05), A.m.beamRed, 0, 0.3, 0);
        add(box(2.3, 0.05, 0.05), A.m.beamRed, 0, 0.6, 0);
        o.hw = 1.08;
        o.hd = 0.15;
        o.yMax = 0.72;
        addWarn(0.15 + 3.5);
        break;
      case "laserHigh":
        for (const s of [-1, 1]) add(box(0.2, 2.8, 0.2), A.m.metal, s * 1.15, 1.4, 0);
        add(box(2.5, 0.16, 0.2), A.m.metal, 0, 2.8, 0);
        add(box(2.3, 0.05, 0.05), A.m.beamMagenta, 0, 1.2, 0);
        add(box(2.3, 0.05, 0.05), A.m.beamMagenta, 0, 1.55, 0);
        add(box(2.3, 0.05, 0.05), A.m.beamMagenta, 0, 1.9, 0);
        add(box(0.3, 0.1, 0.3), N.magenta, -1.15, 2.6, 0);
        add(box(0.3, 0.1, 0.3), N.magenta, 1.15, 2.6, 0);
        o.hw = 1.08;
        o.hd = 0.15;
        o.yMin = 1.05;
        o.yMax = 2.85;
        addWarn(0.15 + 3.5);
        break;
      case "energy": {
        for (const s of [-1, 1]) {
          add(box(0.3, 3.4, 0.3), A.m.metal, s * 1.17, 1.7, 0);
          add(box(0.38, 0.2, 0.38), N.magenta, s * 1.17, 3.45, 0);
        }
        const w = add(plane(2.3, 3.2), A.m.energyMagenta, 0, 1.7, 0);
        w.scale.set(1, 1, 1);
        add(box(2.3, 0.08, 0.08), N.magenta, 0, 0.05, 0);
        add(box(2.3, 0.08, 0.08), N.magenta, 0, 3.3, 0);
        o.hw = 1.1;
        o.hd = 0.22;
        o.yMax = 3.4;
        addWarn(0.22 + 3.5);
        break;
      }
      case "overhead":
        for (const s of [-1, 1]) add(box(0.18, 2.5, 0.4), A.m.metal, s * 1.1, 1.25, 0);
        add(box(2.4, 0.9, 0.5), A.m.hazard, 0, 1.65, 0);
        add(box(2.4, 0.07, 0.54), N.red, 0, 1.2, 0);
        add(box(2.45, 0.07, 0.54), N.yellow, 0, 2.12, 0);
        add(plane(1.0, 1.0), A.m.arrow, 0, 1.65, 0.27);
        o.hw = 1.15;
        o.hd = 0.3;
        o.yMin = 1.1;
        o.yMax = 2.5;
        break;
      case "drone": {
        const b = add(sphere(0.45, 10, 8), A.m.metal, 0, 0.85, 0);
        b.scale.set(1.2, 0.6, 1.2);
        add(cyl(0.68, 0.68, 0.06, 14), N.red, 0, 0.82, 0);
        add(sphere(0.14, 6, 5), N.red, 0, 0.85, 0.42);
        o.props = add(box(1.5, 0.03, 0.14), A.m.dark, 0, 1.2, 0);
        add(cyl(0.04, 0.04, 0.3, 4), A.m.dark, 0, 1.05, 0);
        add(box(0.8, 0.05, 0.8), N.orange, 0, 0.32, 0);
        o.hw = 0.7;
        o.hd = 0.6;
        o.yMin = 0.2;
        o.yMax = 1.4;
        addWarn(0.6 + 3.5);
        break;
      }
      case "gap": {
        const v = new THREE.Mesh(box(2.4, 0.02, 1), A.m.void);
        v.position.y = 0.035;
        model.add(v);
        o.voidMesh = v;
        for (let i = 0; i < 4; i++) {
          const e = add(box(i < 2 ? 2.4 : 0.1, 0.08, i < 2 ? 0.14 : 1), i < 2 ? N.magenta : N.purple, 0, 0.07, 0);
          o.edges.push(e);
        }
        o.hw = 1.2;
        o.hd = 3;
        addWarn(6);
        break;
      }
    }
    group.visible = false;
    this.group.add(group);
    this.list.push(o);
    return o;
  }

  spawn(kind: ObKind, x: number, z: number, opts: SpawnOpts = {}): Obstacle {
    let o = this.list.find((q) => !q.active && q.kind === kind);
    if (!o) o = this.create(kind);
    o.active = true;
    o.passed = false;
    o.x = x;
    o.z = z;
    o.zPrev = z;
    o.extraV = opts.extraV ?? 0;
    o.counts = opts.counts ?? false;
    o.moving = false;
    o.toX = opts.toX ?? x;
    o.oncoming = !!opts.oncoming;
    if (kind === "car") {
      o.body!.material = this.A.carBodies[(opts.variant ?? 0) % this.A.carBodies.length];
      o.model.rotation.y = o.oncoming ? Math.PI : 0;
      if (o.warn) o.warn.visible = o.oncoming;
    }
    if (kind === "gap") {
      const L = opts.gapLen ?? 6;
      o.gapLen = L;
      o.voidMesh!.scale.z = L;
      o.edges[0].position.z = -L / 2;
      o.edges[1].position.z = L / 2;
      o.edges[2].position.set(-1.15, 0.07, 0);
      o.edges[3].position.set(1.15, 0.07, 0);
      o.edges[2].scale.z = L;
      o.edges[3].scale.z = L;
      o.warn!.position.z = L / 2 + 3.5;
    }
    o.group.position.set(x, 0, z);
    o.group.visible = true;
    return o;
  }

  /** Move obstacles. Returns the number of countable obstacles that were passed this frame. */
  update(dt: number, speed: number): number {
    let passed = 0;
    for (const o of this.list) {
      if (!o.active) continue;
      o.zPrev = o.z;
      const v = speed + (o.extraV && o.z > -75 ? o.extraV : 0);
      o.z += v * dt;
      if (o.kind === "drone") {
        if (!o.moving && o.z > o.moveZ && o.toX !== o.x) o.moving = true;
        if (o.moving) {
          const d = o.toX - o.x;
          const step = 3.4 * dt;
          o.x = Math.abs(d) <= step ? o.toX : o.x + Math.sign(d) * step;
        }
      }
      o.group.position.set(o.x, 0, o.z);
      const back = o.kind === "gap" ? o.gapLen / 2 : o.hd;
      if (!o.passed && o.z - back > 0.5) {
        o.passed = true;
        if (o.counts) passed++;
      }
      if (o.z - back > 16) this.release(o);
    }
    return passed;
  }

  release(o: Obstacle) {
    o.active = false;
    o.group.visible = false;
  }

  /** Returns the colliding obstacle (or a gap that the player is falling into). */
  test(px: number, py: number, ph: number): Obstacle | null {
    const PW = 0.26;
    const PD = 0.3;
    for (const o of this.list) {
      if (!o.active) continue;
      if (o.kind === "gap") {
        if (py <= 0.12 && Math.abs(o.x - px) < 1.0 && o.z - o.gapLen / 2 + 0.3 < 0 && o.z + o.gapLen / 2 - 0.3 > 0) return o;
        continue;
      }
      const zMin = Math.min(o.z, o.zPrev) - o.hd - PD;
      const zMax = Math.max(o.z, o.zPrev) + o.hd + PD;
      if (zMax < 0 || zMin > 0) continue;
      if (Math.abs(o.x - px) >= o.hw + PW) continue;
      if (py >= o.yMax || py + ph <= o.yMin) continue;
      return o;
    }
    return null;
  }

  animate(t: number) {
    (this.A.m.warn as THREE.MeshBasicMaterial).opacity = 0.55 + 0.45 * Math.sin(t * 11);
    const beam = 0.7 + 0.3 * Math.sin(t * 40);
    (this.A.m.beamRed as THREE.MeshBasicMaterial).opacity = beam;
    (this.A.m.beamMagenta as THREE.MeshBasicMaterial).opacity = beam;
    for (const o of this.list) {
      if (o.active && o.props) o.props.rotation.y = t * 30;
    }
  }

  clear() {
    for (const o of this.list) this.release(o);
  }

  dispose() {
    this.group.removeFromParent();
  }
}

// ======================================================================= COINS
export class CoinField {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private halo: THREE.InstancedMesh;
  private cap: number;
  private xs: Float32Array;
  private ys: Float32Array;
  private zs: Float32Array;
  private ph: Float32Array;
  private tc: Float32Array;
  private st: Uint8Array;
  private geo: THREE.BufferGeometry;
  private haloGeo: THREE.BufferGeometry;
  private mat: THREE.MeshBasicMaterial;
  private haloMat: THREE.MeshBasicMaterial;
  private tex: THREE.CanvasTexture;
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private head = 0;
  active = 0;

  constructor(A: Assets, cap: number) {
    this.cap = cap;
    this.xs = new Float32Array(cap);
    this.ys = new Float32Array(cap);
    this.zs = new Float32Array(cap);
    this.ph = new Float32Array(cap);
    this.tc = new Float32Array(cap);
    this.st = new Uint8Array(cap);

    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const c = cv.getContext("2d")!;
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, "#fff6b0");
    g.addColorStop(0.6, "#ffc21a");
    g.addColorStop(1, "#ff8a00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "#8a4a00";
    c.lineWidth = 8;
    c.beginPath();
    c.arc(64, 64, 44, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#fffbe0";
    c.beginPath();
    c.moveTo(64, 30);
    c.lineTo(92, 64);
    c.lineTo(64, 98);
    c.lineTo(36, 64);
    c.closePath();
    c.fill();
    c.fillStyle = "#ffb000";
    c.beginPath();
    c.moveTo(64, 46);
    c.lineTo(78, 64);
    c.lineTo(64, 82);
    c.lineTo(50, 64);
    c.closePath();
    c.fill();
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;

    this.geo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18);
    this.geo.rotateX(Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, cap);
    this.mesh.frustumCulled = false;
    this.haloGeo = new THREE.PlaneGeometry(1.9, 1.9);
    this.haloMat = new THREE.MeshBasicMaterial({ map: A.tex.glow, color: 0xff9a1a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    this.halo = new THREE.InstancedMesh(this.haloGeo, this.haloMat, cap);
    this.halo.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < cap; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.halo.setMatrixAt(i, zero);
    }
    this.group.add(this.mesh, this.halo);
  }

  spawn(x: number, y: number, z: number): boolean {
    for (let k = 0; k < this.cap; k++) {
      const i = (this.head + k) % this.cap;
      if (this.st[i] === 0) {
        this.st[i] = 1;
        this.xs[i] = x;
        this.ys[i] = y;
        this.zs[i] = z;
        this.ph[i] = Math.random() * 6.28;
        this.head = (i + 1) % this.cap;
        return true;
      }
    }
    return false;
  }

  update(
    dt: number,
    speed: number,
    time: number,
    px: number,
    py: number,
    ph: number,
    magnet: boolean,
    onCollect: (x: number, y: number, z: number) => void,
  ) {
    const dz = speed * dt;
    let active = 0;
    for (let i = 0; i < this.cap; i++) {
      const s = this.st[i];
      if (s === 0) continue;
      active++;
      if (s === 1) {
        this.zs[i] += dz;
        if (magnet && this.zs[i] < 2 && this.zs[i] > -20) {
          const f = Math.min(1, dt * 9);
          this.xs[i] += (px - this.xs[i]) * f;
          this.ys[i] += (py + 0.9 - this.ys[i]) * f;
          this.zs[i] += (0 - this.zs[i]) * Math.min(1, dt * 3.5);
        }
        const z = this.zs[i];
        if (z > -0.9 && z - dz < 0.9 && Math.abs(this.xs[i] - px) < 0.95 && this.ys[i] > py - 0.45 && this.ys[i] < py + ph + 0.35) {
          this.st[i] = 2;
          this.tc[i] = 0;
          onCollect(this.xs[i], this.ys[i], z);
        } else if (z > 14) {
          this.st[i] = 0;
          this.m4.makeScale(0, 0, 0);
          this.mesh.setMatrixAt(i, this.m4);
          this.halo.setMatrixAt(i, this.m4);
          continue;
        }
      } else {
        this.tc[i] += dt * 4.5;
        const t = this.tc[i];
        if (t >= 1) {
          this.st[i] = 0;
          this.m4.makeScale(0, 0, 0);
          this.mesh.setMatrixAt(i, this.m4);
          this.halo.setMatrixAt(i, this.m4);
          continue;
        }
        const f = Math.min(1, dt * 14);
        this.xs[i] += (px - this.xs[i]) * f;
        this.ys[i] += (py + 1.1 - this.ys[i]) * f;
        this.zs[i] += (0 - this.zs[i]) * f;
      }
      const sc = s === 2 ? 1 + this.tc[i] * 0.3 - this.tc[i] * this.tc[i] * 1.3 : 1;
      this.e.set(0, time * 3.2 + this.ph[i] + (s === 2 ? this.tc[i] * 10 : 0), 0);
      this.q.setFromEuler(this.e);
      this.p.set(this.xs[i], this.ys[i] + (s === 1 ? Math.sin(time * 3 + this.ph[i]) * 0.07 : 0), this.zs[i]);
      this.s.setScalar(Math.max(0.01, sc));
      this.m4.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m4);
      const hs = Math.max(0.01, sc) * (0.85 + Math.sin(time * 4 + this.ph[i]) * 0.12);
      this.s.setScalar(hs);
      this.m4.compose(this.p, this.q.identity(), this.s);
      this.halo.setMatrixAt(i, this.m4);
    }
    this.active = active;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.halo.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.st.fill(0);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.cap; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.halo.setMatrixAt(i, zero);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.halo.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.haloGeo.dispose();
    this.mat.dispose();
    this.haloMat.dispose();
    this.tex.dispose();
    this.mesh.dispose();
    this.halo.dispose();
    this.group.removeFromParent();
  }
}

// ======================================================================= POWER-UPS
interface PowerItem {
  kind: PowerId;
  g: THREE.Group;
  active: boolean;
  x: number;
  z: number;
  ph: number;
}

export class PowerupField {
  readonly group = new THREE.Group();
  private items: PowerItem[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private tex: THREE.CanvasTexture;

  constructor(A: Assets) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#fff";
    c.shadowColor = "#fff";
    c.shadowBlur = 8;
    c.font = "900 76px 'Orbitron','Arial Black',sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("2X", 64, 68);
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;

    const geo = <T extends THREE.BufferGeometry>(g: T) => {
      this.geos.push(g);
      return g;
    };
    const basic = (color: number, p: THREE.MeshBasicMaterialParameters = {}) => {
      const m = new THREE.MeshBasicMaterial({ color, ...p });
      this.mats.push(m);
      return m;
    };
    const addMat = (color: number, opacity: number, map: THREE.Texture | null = null) =>
      basic(color, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, map, side: THREE.DoubleSide });

    const colors: Record<PowerId, number> = { magnet: 0xff3b6b, shield: 0x00f0ff, boost: 0xff8a1e, double: 0xff2bd6 };
    const haloGeo = geo(new THREE.PlaneGeometry(2.6, 2.6));
    const beamGeo = geo(new THREE.CylinderGeometry(0.3, 0.3, 7, 10, 1, true));
    const baseGeo = geo(new THREE.TorusGeometry(0.6, 0.04, 6, 24));

    (["magnet", "shield", "boost", "double"] as PowerId[]).forEach((kind) => {
      for (let n = 0; n < 2; n++) {
        const g = new THREE.Group();
        const col = colors[kind];
        const body = new THREE.Group();
        g.add(body);
        const mk = (ge: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
          const me = new THREE.Mesh(ge, m);
          me.position.set(x, y, z);
          body.add(me);
          return me;
        };
        switch (kind) {
          case "magnet": {
            const arc = mk(geo(new THREE.TorusGeometry(0.3, 0.11, 8, 16, Math.PI)), basic(col), 0, 0.05, 0);
            arc.rotation.z = Math.PI;
            const tip = geo(new THREE.BoxGeometry(0.22, 0.2, 0.22));
            mk(tip, basic(0xffffff), -0.3, 0.1, 0);
            mk(tip, basic(0xffffff), 0.3, 0.1, 0);
            const stem = geo(new THREE.BoxGeometry(0.22, 0.28, 0.22));
            mk(stem, basic(col), -0.3, 0.3, 0);
            mk(stem, basic(col), 0.3, 0.3, 0);
            body.position.y = -0.1;
            break;
          }
          case "shield": {
            const w = mk(geo(new THREE.IcosahedronGeometry(0.46, 1)), basic(col, { wireframe: true }));
            w.rotation.set(0.3, 0.2, 0);
            mk(geo(new THREE.SphereGeometry(0.34, 12, 10)), addMat(col, 0.45));
            mk(geo(new THREE.OctahedronGeometry(0.16)), basic(0xffffff));
            break;
          }
          case "boost": {
            const cone = geo(new THREE.ConeGeometry(0.28, 0.6, 4));
            const a = mk(cone, basic(col), 0, 0, -0.1);
            a.rotation.x = -Math.PI / 2;
            const b = mk(cone, basic(0xffd27a), 0, 0, 0.3);
            b.rotation.x = -Math.PI / 2;
            const c3 = mk(cone, basic(col), 0, 0, 0.7);
            c3.rotation.x = -Math.PI / 2;
            body.position.z = -0.3;
            break;
          }
          case "double": {
            const disc = mk(geo(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 20)), basic(0x2a0830));
            disc.rotation.x = Math.PI / 2;
            const ring = mk(geo(new THREE.TorusGeometry(0.5, 0.06, 6, 24)), basic(col));
            ring.position.z = 0;
            mk(geo(new THREE.PlaneGeometry(0.8, 0.8)), basic(0xffffff, { map: this.tex, transparent: true, color: 0xff7bea }), 0, 0, 0.08);
            break;
          }
        }
        const halo = new THREE.Mesh(haloGeo, addMat(col, 0.55, A.tex.glow));
        halo.position.y = 0;
        g.add(halo);
        const beam = new THREE.Mesh(beamGeo, addMat(col, 0.16));
        beam.position.y = 3.2 - 1.2;
        g.add(beam);
        const base = new THREE.Mesh(baseGeo, addMat(col, 0.9));
        base.rotation.x = Math.PI / 2;
        base.position.y = -0.55;
        g.add(base);
        g.visible = false;
        this.group.add(g);
        this.items.push({ kind, g, active: false, x: 0, z: 0, ph: Math.random() * 6 });
      }
    });
  }

  spawn(kind: PowerId, x: number, z: number) {
    const it = this.items.find((i) => !i.active && i.kind === kind);
    if (!it) return;
    it.active = true;
    it.x = x;
    it.z = z;
    it.g.visible = true;
    it.g.position.set(x, 1.3, z);
  }

  update(dt: number, speed: number, time: number, px: number, py: number, ph: number, onCollect: (k: PowerId, x: number, y: number, z: number) => void) {
    const dz = speed * dt;
    for (const it of this.items) {
      if (!it.active) continue;
      it.z += dz;
      const y = 1.3 + Math.sin(time * 2.4 + it.ph) * 0.15;
      it.g.position.set(it.x, y, it.z);
      const body = it.g.children[0];
      if (it.kind === "double") body.rotation.y = Math.sin(time * 2) * 0.6;
      else body.rotation.y = time * 2.4 + it.ph;
      if (it.kind === "magnet") body.rotation.z = Math.sin(time * 3) * 0.2;
      if (it.z > -1.1 && it.z - dz < 1.1 && Math.abs(it.x - px) < 1.1 && y > py - 0.6 && y < py + ph + 0.4) {
        it.active = false;
        it.g.visible = false;
        onCollect(it.kind, it.x, y, it.z);
      } else if (it.z > 14) {
        it.active = false;
        it.g.visible = false;
      }
    }
  }

  clear() {
    for (const it of this.items) {
      it.active = false;
      it.g.visible = false;
    }
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.tex.dispose();
    this.group.removeFromParent();
  }
}
