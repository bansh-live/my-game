import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Procedural textures, cached geometries, shared materials and a static-geometry batcher.

type Ctx = CanvasRenderingContext2D;

function canvasTex(w: number, h: number, draw: (c: Ctx, w: number, h: number) => void, repeat = false, aniso = 4): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d")!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

export const FACADE_TILE_W = 16;
export const FACADE_TILE_H = 24;
export const ROAD_HALF = 4.3;
export const SEG_LEN = 40;

export class Assets {
  private textures: THREE.Texture[] = [];
  private geos = new Map<string, THREE.BufferGeometry>();
  private mats: THREE.Material[] = [];

  readonly tex: Record<string, THREE.CanvasTexture> = {};
  readonly neon: Record<string, THREE.MeshBasicMaterial> = {};
  readonly m: Record<string, THREE.Material> = {};
  readonly facade: THREE.MeshBasicMaterial[] = [];
  readonly facadeDim: THREE.MeshBasicMaterial[] = [];
  readonly signs: THREE.MeshBasicMaterial[] = [];
  readonly carBodies: THREE.MeshLambertMaterial[] = [];
  readonly glowMats: Record<string, THREE.MeshBasicMaterial> = {};
  readonly holo: THREE.MeshBasicMaterial[] = [];

  constructor(aniso: number) {
    const T = (name: string, t: THREE.CanvasTexture) => {
      this.tex[name] = t;
      this.textures.push(t);
      return t;
    };

    // ----- facade (windows) -----
    T(
      "facade",
      canvasTex(
        256,
        256,
        (c, w, h) => {
          c.fillStyle = "#04050d";
          c.fillRect(0, 0, w, h);
          const cell = 32;
          for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
              if (x === 0 && y === 7) continue; // reserved dark cell (used for roofs)
              const r = Math.random();
              if (r < 0.52) {
                const a = 0.45 + Math.random() * 0.55;
                const warm = Math.random() < 0.3;
                c.fillStyle = warm ? `rgba(255,235,200,${a})` : `rgba(255,255,255,${a})`;
                c.fillRect(x * cell + 7, y * cell + 6, 18, 20);
              } else if (r < 0.7) {
                c.fillStyle = "rgba(255,255,255,0.1)";
                c.fillRect(x * cell + 7, y * cell + 6, 18, 20);
              }
            }
          }
          c.fillStyle = "rgba(255,255,255,0.08)";
          for (let y = 0; y < 8; y++) c.fillRect(0, y * cell, w, 2);
        },
        true,
        aniso,
      ),
    );

    // ----- road -----
    T(
      "road",
      canvasTex(
        512,
        1024,
        (c, w, h) => {
          const g = c.createLinearGradient(0, 0, w, 0);
          g.addColorStop(0, "#070812");
          g.addColorStop(0.5, "#0f1228");
          g.addColorStop(1, "#070812");
          c.fillStyle = g;
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 2200; i++) {
            c.fillStyle = `rgba(160,180,255,${Math.random() * 0.05})`;
            c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
          }
          const ppm = w / (ROAD_HALF * 2);
          const X = (x: number) => (x + ROAD_HALF) * ppm;
          // grid lines
          c.fillStyle = "rgba(0,240,255,0.06)";
          for (let y = 0; y < h; y += h / 20) c.fillRect(0, y, w, 2);
          // lane glow
          for (const lx of [-2.4, 0, 2.4]) {
            const lg = c.createLinearGradient(X(lx - 1.1), 0, X(lx + 1.1), 0);
            lg.addColorStop(0, "rgba(120,80,255,0)");
            lg.addColorStop(0.5, "rgba(120,80,255,0.07)");
            lg.addColorStop(1, "rgba(120,80,255,0)");
            c.fillStyle = lg;
            c.fillRect(X(lx - 1.1), 0, X(lx + 1.1) - X(lx - 1.1), h);
          }
          const line = (x: number, color: string, wpx: number, dashed: boolean) => {
            c.save();
            c.shadowColor = color;
            c.shadowBlur = 14;
            c.fillStyle = color;
            const period = h / 10;
            if (dashed) {
              for (let y = 0; y < h; y += period) c.fillRect(X(x) - wpx / 2, y + period * 0.15, wpx, period * 0.5);
            } else c.fillRect(X(x) - wpx / 2, 0, wpx, h);
            c.restore();
          };
          line(-1.2, "#00f0ff", 6, true);
          line(1.2, "#00f0ff", 6, true);
          line(-3.62, "rgba(160,110,255,0.8)", 4, false);
          line(3.62, "rgba(160,110,255,0.8)", 4, false);
          line(-4.05, "#ff2bd6", 8, false);
          line(4.05, "#ff2bd6", 8, false);
          // chevrons in each lane
          c.save();
          c.strokeStyle = "rgba(0,240,255,0.18)";
          c.lineWidth = 5;
          for (const lx of [-2.4, 0, 2.4]) {
            c.beginPath();
            c.moveTo(X(lx - 0.45), 600);
            c.lineTo(X(lx), 560);
            c.lineTo(X(lx + 0.45), 600);
            c.stroke();
          }
          c.restore();
        },
        true,
        aniso,
      ),
    );

    T(
      "glow",
      canvasTex(64, 64, (c, w, h) => {
        const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.25, "rgba(255,255,255,0.65)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }),
    );

    T(
      "ring",
      canvasTex(128, 128, (c, w, h) => {
        c.strokeStyle = "#fff";
        c.lineWidth = 8;
        c.shadowColor = "#fff";
        c.shadowBlur = 14;
        c.beginPath();
        c.arc(w / 2, h / 2, w / 2 - 16, 0, Math.PI * 2);
        c.stroke();
      }),
    );

    T(
      "strip",
      canvasTex(64, 8, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, "rgba(255,255,255,0.9)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }),
    );

    T(
      "hazard",
      canvasTex(
        128,
        128,
        (c, w, h) => {
          c.fillStyle = "#14141c";
          c.fillRect(0, 0, w, h);
          c.fillStyle = "#ffb000";
          for (let i = -4; i < 8; i++) {
            c.beginPath();
            c.moveTo(i * 32, h);
            c.lineTo(i * 32 + 16, h);
            c.lineTo(i * 32 + 16 + h, 0);
            c.lineTo(i * 32 + h, 0);
            c.closePath();
            c.fill();
          }
        },
        true,
        aniso,
      ),
    );

    T(
      "energy",
      canvasTex(
        128,
        256,
        (c, w, h) => {
          c.fillStyle = "#000";
          c.fillRect(0, 0, w, h);
          c.strokeStyle = "rgba(255,255,255,0.12)";
          c.lineWidth = 1;
          for (let y = 0; y < h; y += 16) {
            c.beginPath();
            c.moveTo(0, y);
            c.lineTo(w, y);
            c.stroke();
          }
          for (let k = 0; k < 7; k++) {
            c.beginPath();
            let x = Math.random() * w;
            c.moveTo(x, 0);
            for (let y = 0; y < h; y += 14) {
              x += (Math.random() - 0.5) * 26;
              x = Math.max(4, Math.min(w - 4, x));
              c.lineTo(x, y);
            }
            c.lineTo(Math.random() * w, h);
            c.shadowColor = "#fff";
            c.shadowBlur = 10;
            c.strokeStyle = k % 2 ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.5)";
            c.lineWidth = k % 2 ? 2.5 : 4;
            c.stroke();
          }
        },
        true,
        aniso,
      ),
    );

    T(
      "void",
      canvasTex(
        128,
        256,
        (c, w, h) => {
          c.fillStyle = "#02000a";
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 14; i++) {
            const x = Math.random() * w;
            const g = c.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, "rgba(255,43,214,0)");
            g.addColorStop(0.5, "rgba(255,43,214,0.55)");
            g.addColorStop(1, "rgba(120,60,255,0)");
            c.fillStyle = g;
            c.fillRect(x, 0, 2 + Math.random() * 3, h);
          }
          c.fillStyle = "rgba(120,60,255,0.18)";
          for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 2);
        },
        true,
        aniso,
      ),
    );

    T(
      "arrow",
      canvasTex(128, 128, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.strokeStyle = "#ffe83a";
        c.shadowColor = "#ffe83a";
        c.shadowBlur = 12;
        c.lineWidth = 12;
        c.lineCap = "round";
        c.lineJoin = "round";
        for (let i = 0; i < 2; i++) {
          c.beginPath();
          c.moveTo(24, 26 + i * 40);
          c.lineTo(64, 62 + i * 40 - 10);
          c.lineTo(104, 26 + i * 40);
          c.stroke();
        }
      }),
    );

    T(
      "warn",
      canvasTex(128, 256, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = "rgba(255,40,70,0.28)";
        c.fillRect(0, 0, w, h);
        c.strokeStyle = "rgba(255,60,90,0.95)";
        c.shadowColor = "#ff2a4a";
        c.shadowBlur = 10;
        c.lineWidth = 10;
        c.lineJoin = "round";
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.moveTo(18, 40 + i * 62);
          c.lineTo(64, 14 + i * 62);
          c.lineTo(110, 40 + i * 62);
          c.stroke();
        }
      }),
    );

    T(
      "holo",
      canvasTex(256, 512, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "rgba(255,255,255,0.05)");
        g.addColorStop(0.5, "rgba(255,255,255,0.28)");
        g.addColorStop(1, "rgba(255,255,255,0.05)");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        c.strokeStyle = "rgba(255,255,255,0.95)";
        c.shadowColor = "#fff";
        c.shadowBlur = 10;
        c.lineWidth = 4;
        c.strokeRect(10, 10, w - 20, h - 20);
        // figure
        c.beginPath();
        c.arc(w / 2, 150, 46, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(w / 2 - 70, 330);
        c.quadraticCurveTo(w / 2, 180, w / 2 + 70, 330);
        c.stroke();
        c.font = "bold 44px 'Orbitron','Arial Black',sans-serif";
        c.textAlign = "center";
        c.fillStyle = "#fff";
        c.fillText("NEURAL", w / 2, 400);
        c.fillText("LINK", w / 2, 450);
        c.shadowBlur = 0;
        c.fillStyle = "rgba(0,0,0,0.45)";
        for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 2);
      }),
    );

    // sign textures
    const signs: [string, number, number][] = [
      ["NEON", 0x00f0ff, 0xff2bd6],
      ["2099", 0xff8a1e, 0xff2bd6],
      ["CYBER", 0xa24bff, 0x00f0ff],
      ["RAMEN", 0xff2a4a, 0xffe83a],
      ["HYPER", 0x39ff88, 0x00f0ff],
      ["ZENITH", 0xff2bd6, 0xa24bff],
      ["SYNTH", 0x00f0ff, 0x2e7bff],
      ["NOVA-X", 0xffe83a, 0xff8a1e],
    ];
    signs.forEach(([text, c1, c2], i) => {
      const t = T(
        "sign" + i,
        canvasTex(256, 128, (c, w, h) => {
          c.fillStyle = "#05050f";
          c.fillRect(0, 0, w, h);
          c.shadowColor = hex(c1);
          c.shadowBlur = 16;
          c.strokeStyle = hex(c1);
          c.lineWidth = 5;
          c.strokeRect(8, 8, w - 16, h - 16);
          c.shadowColor = hex(c2);
          c.fillStyle = hex(c2);
          c.font = "900 54px 'Orbitron','Arial Black',Impact,sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(text, w / 2, h / 2 + 2);
          c.shadowBlur = 0;
          c.fillStyle = "rgba(255,255,255,0.7)";
          c.fillText(text, w / 2, h / 2 + 2);
        }),
      );
      const mat = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
      this.mats.push(mat);
      this.signs.push(mat);
    });

    // ----- materials -----
    const basic = (color: number, params: THREE.MeshBasicMaterialParameters = {}) => {
      const m = new THREE.MeshBasicMaterial({ color, ...params });
      this.mats.push(m);
      return m;
    };
    const lambert = (color: number, params: THREE.MeshLambertMaterialParameters = {}) => {
      const m = new THREE.MeshLambertMaterial({ color, ...params });
      this.mats.push(m);
      return m;
    };
    const add = (color: number, map: THREE.Texture | null, opacity = 1, extra: THREE.MeshBasicMaterialParameters = {}) =>
      basic(color, { map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, ...extra });

    const neonColors: Record<string, number> = {
      cyan: 0x00f0ff,
      magenta: 0xff2bd6,
      purple: 0xa24bff,
      orange: 0xff8a1e,
      red: 0xff2a4a,
      yellow: 0xffe83a,
      white: 0xe8f4ff,
      green: 0x39ff88,
      blue: 0x2e7bff,
    };
    for (const k of Object.keys(neonColors)) this.neon[k] = basic(neonColors[k]);

    this.m.dark = lambert(0x12142a);
    this.m.metal = lambert(0x2b3150, { emissive: 0x0a0c1c });
    this.m.concrete = lambert(0x262a44, { emissive: 0x0c0e1c });
    this.m.glass = lambert(0x0a2036, { emissive: 0x0a4a7a });
    this.m.hazard = lambert(0xffffff, { map: this.tex.hazard, emissive: 0x2a1c00 });
    this.m.road = basic(0xffffff, { map: this.tex.road });
    this.m.void = basic(0xffffff, { map: this.tex.void });
    this.m.energyCyan = add(0x00f0ff, this.tex.energy, 0.95, { side: THREE.DoubleSide });
    this.m.energyMagenta = add(0xff2bd6, this.tex.energy, 0.95, { side: THREE.DoubleSide });
    this.m.arrow = basic(0xffffff, { map: this.tex.arrow, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.m.warn = basic(0xffffff, { map: this.tex.warn, transparent: true, depthWrite: false });
    this.m.beamRed = add(0xff2a4a, null, 0.9);
    this.m.beamMagenta = add(0xff2bd6, null, 0.9);
    this.m.beamCyan = add(0x00f0ff, null, 0.9);

    this.glowMats.cyan = add(0x00f0ff, this.tex.strip, 0.5, { side: THREE.DoubleSide });
    this.glowMats.magenta = add(0xff2bd6, this.tex.strip, 0.5, { side: THREE.DoubleSide });
    this.glowMats.orange = add(0xff8a1e, this.tex.strip, 0.5, { side: THREE.DoubleSide });
    this.glowMats.purple = add(0xa24bff, this.tex.strip, 0.5, { side: THREE.DoubleSide });

    this.holo.push(add(0x00f0ff, this.tex.holo, 0.55, { side: THREE.DoubleSide }));
    this.holo.push(add(0xff2bd6, this.tex.holo, 0.55, { side: THREE.DoubleSide }));
    this.holo.push(add(0xffa030, this.tex.holo, 0.55, { side: THREE.DoubleSide }));

    const tints = [0x00d9ff, 0xff2bd6, 0x9a5cff, 0xff8a1e, 0x2e7bff, 0x00ffb0];
    for (const t of tints) {
      this.facade.push(basic(t, { map: this.tex.facade }));
      const c = new THREE.Color(t).multiplyScalar(0.4);
      this.facadeDim.push(basic(c.getHex(), { map: this.tex.facade }));
    }

    const bodies = [0x1d2f86, 0x7a1d66, 0x1d7a66, 0x7a521d, 0x2e2e3c, 0x8a1d2e];
    for (const b of bodies) {
      const m = lambert(b, { emissive: new THREE.Color(b).multiplyScalar(0.35).getHex() });
      this.carBodies.push(m);
    }
  }

  // ----- cached geometries -----
  box(w: number, h: number, d: number) {
    const k = `b${w},${h},${d}`;
    let g = this.geos.get(k);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      this.geos.set(k, g);
    }
    return g;
  }
  cyl(rt: number, rb: number, h: number, seg = 12) {
    const k = `c${rt},${rb},${h},${seg}`;
    let g = this.geos.get(k);
    if (!g) {
      g = new THREE.CylinderGeometry(rt, rb, h, seg);
      this.geos.set(k, g);
    }
    return g;
  }
  sphere(r: number, ws = 12, hs = 10) {
    const k = `s${r},${ws},${hs}`;
    let g = this.geos.get(k);
    if (!g) {
      g = new THREE.SphereGeometry(r, ws, hs);
      this.geos.set(k, g);
    }
    return g;
  }
  plane(w: number, h: number) {
    const k = `p${w},${h}`;
    let g = this.geos.get(k);
    if (!g) {
      g = new THREE.PlaneGeometry(w, h);
      this.geos.set(k, g);
    }
    return g;
  }
  /** Box with UVs scaled to world-size so facade windows keep a constant size. */
  building(w: number, h: number, d: number, offU = 0, offV = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const dims: ([number, number] | null)[] = [[d, h], [d, h], null, null, [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let i = 0; i < 4; i++) {
        const idx = f * 4 + i;
        const dm = dims[f];
        if (dm) uv.setXY(idx, uv.getX(idx) * (dm[0] / FACADE_TILE_W) + offU, uv.getY(idx) * (dm[1] / FACADE_TILE_H) + offV);
        else uv.setXY(idx, 0.02, 0.02);
      }
    }
    return g;
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.geos.clear();
    this.mats.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}

/** Collects many transformed geometries and merges them per material -> few draw calls. */
export class Batch {
  private groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  add(mat: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const g = geo.clone();
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.p.set(x, y, z);
    this.s.set(sx, sy, sz);
    this.m4.compose(this.p, this.q, this.s);
    g.applyMatrix4(this.m4);
    const list = this.groups.get(mat);
    if (list) list.push(g);
    else this.groups.set(mat, [g]);
  }

  build(): THREE.Group {
    const grp = new THREE.Group();
    this.groups.forEach((list, mat) => {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (merged) {
        const mesh = new THREE.Mesh(merged, mat);
        mesh.matrixAutoUpdate = false;
        grp.add(mesh);
      }
    });
    this.groups.clear();
    return grp;
  }
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
}
