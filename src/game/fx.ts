import * as THREE from "three";
import type { Assets } from "./assets";

// Pooled visual effects: particles, ambient dust, speed lines, motion trails, shockwave rings.

export class Particles {
  readonly points: THREE.Points;
  private N: number;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private base: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private flow: Float32Array;
  private grav: Float32Array;
  private head = 0;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.PointsMaterial;
  private c = new THREE.Color();

  constructor(A: Assets, N: number) {
    this.N = N;
    this.pos = new Float32Array(N * 3).fill(9999);
    this.col = new Float32Array(N * 3);
    this.vel = new Float32Array(N * 3);
    this.base = new Float32Array(N * 3);
    this.life = new Float32Array(N);
    this.maxLife = new Float32Array(N).fill(1);
    this.flow = new Float32Array(N);
    this.grav = new Float32Array(N);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({
      size: 0.55,
      map: A.tex.glow,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, n: number, color: number, speed: number, life: number, flow = 0, gravity = 0, bx = 0, by = 0, bz = 0) {
    this.c.setHex(color);
    for (let k = 0; k < n; k++) {
      const i = this.head;
      this.head = (this.head + 1) % this.N;
      const i3 = i * 3;
      // random direction on a sphere
      const u = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const sp = speed * (0.35 + Math.random() * 0.65);
      this.pos[i3] = x;
      this.pos[i3 + 1] = y;
      this.pos[i3 + 2] = z;
      this.vel[i3] = s * Math.cos(t) * sp + bx;
      this.vel[i3 + 1] = u * sp + by;
      this.vel[i3 + 2] = s * Math.sin(t) * sp + bz;
      const br = 0.75 + Math.random() * 0.25;
      this.base[i3] = this.c.r * br;
      this.base[i3 + 1] = this.c.g * br;
      this.base[i3 + 2] = this.c.b * br;
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.4);
      this.flow[i] = flow;
      this.grav[i] = gravity;
    }
  }

  update(dt: number, worldSpeed: number) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const i3 = i * 3;
      if (this.life[i] <= 0) {
        this.col[i3] = this.col[i3 + 1] = this.col[i3 + 2] = 0;
        this.pos[i3 + 1] = 9999;
        continue;
      }
      this.vel[i3 + 1] -= this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += (this.vel[i3 + 2] + this.flow[i] * worldSpeed) * dt;
      const f = this.life[i] / this.maxLife[i];
      this.col[i3] = this.base[i3] * f;
      this.col[i3 + 1] = this.base[i3 + 1] * f;
      this.col[i3 + 2] = this.base[i3 + 2] * f;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.col.fill(0);
    this.pos.fill(9999);
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.points.removeFromParent();
  }
}

export class Dust {
  readonly points: THREE.Points;
  private N: number;
  private pos: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.PointsMaterial;

  constructor(A: Assets, N: number) {
    this.N = N;
    this.pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) this.place(i, true);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      size: 0.28,
      map: A.tex.glow,
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  private place(i: number, initial: boolean) {
    this.pos[i * 3] = (Math.random() - 0.5) * 22;
    this.pos[i * 3 + 1] = 0.3 + Math.random() * 8;
    this.pos[i * 3 + 2] = initial ? 12 - Math.random() * 110 : -100 - Math.random() * 10;
  }

  update(dt: number, speed: number, color: number, tunnel: boolean) {
    this.mat.color.setHex(color);
    for (let i = 0; i < this.N; i++) {
      this.pos[i * 3 + 2] += speed * dt;
      if (this.pos[i * 3 + 2] > 14) {
        this.place(i, false);
        if (tunnel) {
          this.pos[i * 3] = (Math.random() - 0.5) * 9;
          this.pos[i * 3 + 1] = 0.3 + Math.random() * 6;
        }
      }
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.points.removeFromParent();
  }
}

export class SpeedLines {
  readonly lines: THREE.LineSegments;
  private N: number;
  private pos: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.LineBasicMaterial;
  private len: Float32Array;

  constructor(N: number) {
    this.N = N;
    this.pos = new Float32Array(N * 6);
    this.len = new Float32Array(N);
    for (let i = 0; i < N; i++) this.place(i, true, 11, 8);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: 0x9ff8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.lines = new THREE.LineSegments(this.geo, this.mat);
    this.lines.frustumCulled = false;
  }

  private place(i: number, initial: boolean, bx: number, by: number) {
    let x = (Math.random() * 2 - 1) * bx;
    if (Math.abs(x) < 1.6) x += x < 0 ? -2.2 : 2.2;
    const y = 0.3 + Math.random() * by;
    const z = initial ? 10 - Math.random() * 100 : -90 - Math.random() * 20;
    this.len[i] = 3 + Math.random() * 7;
    this.pos[i * 6] = x;
    this.pos[i * 6 + 1] = y;
    this.pos[i * 6 + 2] = z;
    this.pos[i * 6 + 3] = x;
    this.pos[i * 6 + 4] = y;
    this.pos[i * 6 + 5] = z - this.len[i];
  }

  update(dt: number, speed: number, intensity: number, color: number, tunnel: boolean) {
    this.mat.opacity = Math.max(0, Math.min(0.75, intensity));
    this.mat.color.setHex(color);
    this.lines.visible = intensity > 0.02;
    if (!this.lines.visible) return;
    const bx = tunnel ? 4.6 : 11;
    const by = tunnel ? 6 : 8;
    const stretch = 1 + intensity * 2;
    for (let i = 0; i < this.N; i++) {
      const dz = speed * 1.25 * dt;
      this.pos[i * 6 + 2] += dz;
      this.pos[i * 6 + 5] = this.pos[i * 6 + 2] - this.len[i] * stretch;
      if (this.pos[i * 6 + 2] > 12) this.place(i, false, bx, by);
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.lines.removeFromParent();
  }
}

export class Trail {
  readonly mesh: THREE.Mesh;
  private N = 22;
  private xs: Float32Array;
  private pos: Float32Array;
  private col: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.MeshBasicMaterial;
  private c = new THREE.Color();

  constructor(private y: number, private halfW: number) {
    const N = this.N;
    this.xs = new Float32Array(N);
    this.pos = new Float32Array(N * 2 * 3);
    this.col = new Float32Array(N * 2 * 3);
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
  }

  reset(x: number) {
    this.xs.fill(x);
  }

  update(dt: number, x: number, yOff: number, speed: number, color: number, intensity: number) {
    const N = this.N;
    this.mesh.visible = intensity > 0.01;
    if (!this.mesh.visible) return;
    this.c.setHex(color);
    const len = 3.5 + speed * 0.14;
    const step = len / N;
    const k = 1 - Math.exp(-11 * dt);
    this.xs[0] = x;
    for (let i = 1; i < N; i++) this.xs[i] += (this.xs[i - 1] - this.xs[i]) * k;
    for (let i = 0; i < N; i++) {
      const f = 1 - i / (N - 1);
      const w = this.halfW * (0.25 + 0.75 * f);
      const z = 0.25 + i * step;
      const a = f * f * intensity;
      const j = i * 6;
      this.pos[j] = this.xs[i] - w;
      this.pos[j + 1] = this.y + yOff;
      this.pos[j + 2] = z;
      this.pos[j + 3] = this.xs[i] + w;
      this.pos[j + 4] = this.y + yOff;
      this.pos[j + 5] = z;
      this.col[j] = this.col[j + 3] = this.c.r * a;
      this.col[j + 1] = this.col[j + 4] = this.c.g * a;
      this.col[j + 2] = this.col[j + 5] = this.c.b * a;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}

interface Ring {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  life: number;
  size: number;
  flow: number;
}

export class Rings {
  readonly group = new THREE.Group();
  private rings: Ring[] = [];
  private geo = new THREE.PlaneGeometry(1, 1);

  constructor(A: Assets, count = 8) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: A.tex.ring, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({ mesh, mat, t: 1, life: 1, size: 1, flow: 0 });
    }
  }

  pulse(x: number, y: number, z: number, color: number, size: number, life = 0.5, flow = 0) {
    const r = this.rings.find((q) => q.t >= 1) ?? this.rings[0];
    r.t = 0;
    r.life = life;
    r.size = size;
    r.flow = flow;
    r.mat.color.setHex(color);
    r.mesh.position.set(x, y, z);
    r.mesh.visible = true;
  }

  update(dt: number, worldSpeed: number) {
    for (const r of this.rings) {
      if (r.t >= 1) continue;
      r.t += dt / r.life;
      if (r.t >= 1) {
        r.mesh.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - r.t, 2);
      r.mesh.scale.setScalar(0.2 + e * r.size);
      r.mat.opacity = (1 - r.t) * 0.9;
      r.mesh.position.z += r.flow * worldSpeed * dt;
    }
  }

  clear() {
    for (const r of this.rings) {
      r.t = 1;
      r.mesh.visible = false;
    }
  }

  dispose() {
    this.geo.dispose();
    this.rings.forEach((r) => r.mat.dispose());
    this.group.removeFromParent();
  }
}
