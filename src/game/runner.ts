import * as THREE from "three";
import type { Assets } from "./assets";
import type { CharacterDef } from "./config";

export type RunnerMode = "idle" | "run" | "jump" | "slide" | "dead" | "fall";

export interface RunnerAnim {
  mode: RunnerMode;
  speed: number; // m/s
  vy: number;
  lean: number; // lateral velocity (units/s)
  modeT: number; // seconds in current mode
  landT: number; // 1 -> 0 landing squash
  dt: number;
}

const HIP_Y = 0.97;

interface Tgt {
  poseX: number;
  poseY: number;
  poseZ: number;
  torsoY: number;
  legL: number;
  legR: number;
  kneeL: number;
  kneeR: number;
  armL: number;
  armR: number;
  elbL: number;
  elbR: number;
  armLz: number;
  armRz: number;
  headX: number;
}

const damp = (cur: number, target: number, k: number) => cur + (target - cur) * k;

export class Runner {
  readonly root = new THREE.Group();
  private pose = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private elbL = new THREE.Group();
  private elbR = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private kneeL = new THREE.Group();
  private kneeR = new THREE.Group();
  private mats: THREE.Material[] = [];
  private flappers: { g: THREE.Object3D; i: number; kind: "scarf" | "cape" }[] = [];
  private spinners: { g: THREE.Object3D; speed: number }[] = [];
  private orbs: THREE.Object3D[] = [];
  private phase = 0;
  private time = 0;
  private fallSpin = 0;
  private lastStepSign = 1;
  onStep: (() => void) | null = null;
  glowColor = 0x00f0ff;

  constructor(private assets: Assets, def: CharacterDef) {
    this.build(def);
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private build(def: CharacterDef) {
    const A = this.assets;
    this.glowColor = def.glow;
    const suit = this.mat(new THREE.MeshLambertMaterial({ color: def.suit, emissive: new THREE.Color(def.glow).multiplyScalar(0.05) }));
    const armor = this.mat(new THREE.MeshLambertMaterial({ color: def.armor, emissive: new THREE.Color(def.glow2).multiplyScalar(0.1) }));
    const glow = this.mat(new THREE.MeshBasicMaterial({ color: def.glow }));
    const glow2 = this.mat(new THREE.MeshBasicMaterial({ color: def.glow2 }));
    const visor = this.mat(new THREE.MeshBasicMaterial({ color: def.visor }));

    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const box = A.box.bind(A);
    const cyl = A.cyl.bind(A);
    const sphere = A.sphere.bind(A);

    this.root.scale.setScalar(0.88);
    this.root.add(this.pose);
    this.pose.position.y = HIP_Y;

    // hips + belt
    mk(box(0.34, 0.16, 0.2), suit, this.pose);
    mk(box(0.36, 0.03, 0.22), glow2, this.pose, 0, 0.07, 0);

    // torso
    this.torso.position.y = 0.08;
    this.pose.add(this.torso);
    const T = this.torso;
    mk(box(0.42, 0.5, 0.24), suit, T, 0, 0.25, 0);
    mk(box(0.36, 0.3, 0.06), armor, T, 0, 0.3, -0.14);
    mk(box(0.24, 0.03, 0.01), glow, T, 0, 0.4, -0.175);
    mk(box(0.025, 0.2, 0.01), glow2, T, -0.1, 0.27, -0.175);
    mk(box(0.025, 0.2, 0.01), glow2, T, 0.1, 0.27, -0.175);
    mk(box(0.26, 0.32, 0.1), armor, T, 0, 0.28, 0.17);
    mk(box(0.16, 0.04, 0.01), glow, T, 0, 0.36, 0.225);
    mk(box(0.1, 0.04, 0.01), glow2, T, 0, 0.27, 0.225);

    // arms
    const buildArm = (pivot: THREE.Group, elbow: THREE.Group, side: number) => {
      pivot.position.set(side * 0.29, 0.44, 0);
      T.add(pivot);
      mk(box(0.14, 0.1, 0.18), armor, pivot, 0, 0.02, 0);
      mk(box(0.145, 0.025, 0.19), glow, pivot, 0, 0.075, 0);
      mk(box(0.11, 0.3, 0.11), suit, pivot, 0, -0.16, 0);
      elbow.position.y = -0.31;
      pivot.add(elbow);
      mk(box(0.1, 0.28, 0.1), armor, elbow, 0, -0.14, 0);
      mk(box(0.12, 0.06, 0.12), glow2, elbow, 0, -0.08, 0);
      mk(sphere(0.065), suit, elbow, 0, -0.3, 0);
    };
    buildArm(this.armL, this.elbL, -1);
    buildArm(this.armR, this.elbR, 1);

    // legs
    const buildLeg = (pivot: THREE.Group, knee: THREE.Group, side: number) => {
      pivot.position.set(side * 0.11, -0.04, 0);
      this.pose.add(pivot);
      mk(box(0.16, 0.42, 0.16), suit, pivot, 0, -0.21, 0);
      mk(box(0.04, 0.3, 0.02), glow, pivot, 0, -0.2, -0.085);
      knee.position.y = -0.42;
      pivot.add(knee);
      mk(box(0.14, 0.08, 0.12), armor, knee, 0, 0, -0.045);
      mk(box(0.14, 0.4, 0.14), armor, knee, 0, -0.2, 0);
      mk(box(0.04, 0.3, 0.02), glow2, knee, 0, -0.2, -0.075);
      const foot = new THREE.Group();
      foot.position.y = -0.4;
      knee.add(foot);
      mk(box(0.16, 0.1, 0.3), suit, foot, 0, -0.055, -0.06);
      mk(box(0.165, 0.03, 0.32), glow, foot, 0, -0.105, -0.06);
      mk(box(0.12, 0.02, 0.1), glow2, foot, 0, 0.0, -0.12);
    };
    buildLeg(this.legL, this.kneeL, -1);
    buildLeg(this.legR, this.kneeR, 1);

    // head
    this.head.position.set(0, 0.5, 0);
    T.add(this.head);
    const H = this.head;
    mk(cyl(0.055, 0.065, 0.1, 8), suit, H, 0, 0.04, 0);
    mk(sphere(0.17), suit, H, 0, 0.2, 0);
    const helmet = mk(sphere(0.2), armor, H, 0, 0.22, 0.02);
    helmet.scale.set(1, 0.95, 1.05);
    mk(box(0.28, 0.075, 0.12), visor, H, 0, 0.2, -0.125);
    mk(box(0.3, 0.02, 0.125), glow, H, 0, 0.255, -0.125);
    mk(box(0.14, 0.06, 0.1), armor, H, 0, 0.07, -0.1);
    mk(box(0.03, 0.07, 0.1), glow, H, -0.2, 0.2, 0);
    mk(box(0.03, 0.07, 0.1), glow, H, 0.2, 0.2, 0);

    // variant accessories
    switch (def.variant) {
      case "ninja": {
        const band = mk(new THREE.TorusGeometry(0.2, 0.022, 6, 16), glow2, H, 0, 0.32, 0);
        band.rotation.x = Math.PI / 2;
        this.disposables.push(band.geometry);
        for (let k = 0; k < 2; k++) {
          const p = new THREE.Group();
          p.position.set(k ? 0.05 : -0.05, 0.3, 0.2);
          H.add(p);
          let parent: THREE.Object3D = p;
          for (let i = 0; i < 3; i++) {
            const seg = new THREE.Group();
            seg.position.z = i === 0 ? 0 : 0.17;
            parent.add(seg);
            mk(box(0.06, 0.02, 0.18), i % 2 ? glow : glow2, seg, 0, 0, 0.09);
            parent = seg;
            this.flappers.push({ g: seg, i: i + k * 2, kind: "scarf" });
          }
        }
        // scarf at neck
        mk(box(0.24, 0.08, 0.2), glow2, H, 0, 0.06, 0.01).scale.set(1, 1, 1);
        break;
      }
      case "hunter": {
        mk(box(0.26, 0.15, 0.3), armor, T, 0.38, 0.5, 0);
        mk(box(0.27, 0.025, 0.31), glow, T, 0.38, 0.58, 0);
        mk(cyl(0.012, 0.012, 0.4, 5), armor, H, 0.14, 0.5, 0.1);
        mk(sphere(0.035), glow, H, 0.14, 0.7, 0.1);
        mk(box(0.34, 0.04, 0.12), glow2, H, 0, 0.16, -0.13);
        mk(box(0.2, 0.18, 0.08), armor, T, -0.15, 0.1, 0.24);
        break;
      }
      case "shadow": {
        const hood = mk(cyl(0.0, 0.23, 0.34, 8), armor, H, 0, 0.42, 0.06);
        hood.rotation.x = 0.35;
        mk(box(0.42, 0.18, 0.12), suit, H, 0, 0.12, 0.18);
        const capePivot = new THREE.Group();
        capePivot.position.set(0, 0.5, 0.15);
        T.add(capePivot);
        mk(box(0.52, 0.95, 0.025), armor, capePivot, 0, -0.47, 0.02);
        mk(box(0.52, 0.025, 0.03), glow, capePivot, 0, -0.95, 0.02);
        mk(box(0.025, 0.9, 0.03), glow2, capePivot, 0, -0.47, 0.03);
        this.flappers.push({ g: capePivot, i: 0, kind: "cape" });
        break;
      }
      case "volt": {
        for (const s of [-1, 1]) {
          const fin = mk(box(0.04, 0.26, 0.1), glow, H, s * 0.19, 0.38, 0.04);
          fin.rotation.z = -s * 0.5;
          const fin2 = mk(box(0.03, 0.16, 0.08), glow2, H, s * 0.26, 0.5, 0.04);
          fin2.rotation.z = -s * 0.9;
          const arm = s < 0 ? this.armL : this.armR;
          mk(cyl(0.0, 0.05, 0.2, 5), glow, arm, 0, 0.14, 0);
        }
        // chest bolt
        const b1 = mk(box(0.05, 0.14, 0.01), glow, T, 0.03, 0.35, -0.178);
        b1.rotation.z = -0.5;
        const b2 = mk(box(0.05, 0.14, 0.01), glow, T, -0.03, 0.22, -0.178);
        b2.rotation.z = 0.5;
        break;
      }
      case "phantom": {
        const halo = mk(new THREE.TorusGeometry(0.28, 0.018, 6, 24), glow, H, 0, 0.3, 0.32);
        halo.rotation.x = 0.35;
        this.disposables.push(halo.geometry);
        this.spinners.push({ g: halo, speed: 2.4 });
        mk(box(0.24, 0.16, 0.01), glow2, H, 0, 0.2, -0.19).scale.set(1, 1, 1);
        for (let k = 0; k < 2; k++) {
          const orb = mk(sphere(0.06), k ? glow : glow2, this.pose, 0, 0.3, 0);
          this.orbs.push(orb);
        }
        break;
      }
    }
  }

  private disposables: THREE.BufferGeometry[] = [];

  setVisible(v: boolean) {
    this.root.visible = v;
  }

  update(a: RunnerAnim) {
    const dt = Math.min(a.dt, 0.05);
    this.time += dt;
    const k = 1 - Math.exp(-22 * dt);
    const T: Tgt = {
      poseX: -0.05,
      poseY: HIP_Y,
      poseZ: 0,
      torsoY: 0,
      legL: 0,
      legR: 0,
      kneeL: -0.1,
      kneeR: -0.1,
      armL: 0.1,
      armR: 0.1,
      elbL: 0.3,
      elbR: 0.3,
      armLz: -0.05,
      armRz: 0.05,
      headX: 0,
    };
    let kk = k;

    switch (a.mode) {
      case "run": {
        this.phase += dt * (10 + a.speed * 0.16);
        const p = this.phase;
        const s = Math.sin(p);
        const c = Math.cos(p);
        const amp = 0.95;
        const sign = s >= 0 ? 1 : -1;
        if (sign !== this.lastStepSign) {
          this.lastStepSign = sign;
          if (this.onStep && a.landT < 0.3) this.onStep();
        }
        T.legL = s * amp + 0.08;
        T.legR = -s * amp + 0.08;
        T.kneeL = -(0.3 + Math.max(0, c) * 1.25);
        T.kneeR = -(0.3 + Math.max(0, -c) * 1.25);
        T.armL = -s * 1.0;
        T.armR = s * 1.0;
        T.elbL = 1.15 + c * 0.25;
        T.elbR = 1.15 - c * 0.25;
        T.poseY = HIP_Y - 0.06 + Math.abs(s) * 0.07;
        T.poseX = -0.2 - Math.min(0.12, a.speed * 0.003);
        T.torsoY = s * 0.16;
        T.headX = 0.12;
        const l = a.landT;
        if (l > 0) {
          T.poseY -= 0.2 * l;
          T.poseX -= 0.25 * l;
          T.kneeL -= 0.9 * l;
          T.kneeR -= 0.9 * l;
          T.legL += 0.5 * l;
          T.legR += 0.5 * l;
          T.armL += 0.8 * l;
          T.armR += 0.8 * l;
        }
        break;
      }
      case "idle": {
        const b = Math.sin(this.time * 2.2);
        T.poseY = HIP_Y + b * 0.008;
        T.armL = 0.08 + b * 0.04;
        T.armR = 0.08 - b * 0.04;
        T.elbL = 0.35;
        T.elbR = 0.35;
        break;
      }
      case "jump": {
        const rising = a.vy > 0;
        T.poseX = rising ? -0.28 : -0.1;
        T.poseY = HIP_Y - 0.02;
        T.legL = rising ? 1.0 : 0.55;
        T.kneeL = rising ? -1.0 : -0.4;
        T.legR = rising ? -0.55 : 0.05;
        T.kneeR = rising ? -1.5 : -0.3;
        T.armL = rising ? 2.5 : 1.5;
        T.armR = rising ? 2.0 : 1.3;
        T.elbL = 0.4;
        T.elbR = 0.5;
        T.armLz = -0.35;
        T.armRz = 0.35;
        T.headX = 0.1;
        // front flip flourish on rising edge
        break;
      }
      case "slide": {
        const e = Math.min(1, a.modeT / 0.08);
        T.poseX = 1.38 * e;
        T.poseY = HIP_Y - 0.52 * e;
        T.legL = 0.15;
        T.legR = -0.05;
        T.kneeL = -0.1;
        T.kneeR = -0.25;
        T.armL = -0.9;
        T.armR = -0.7;
        T.elbL = 0.5;
        T.elbR = 0.7;
        T.armLz = -0.35;
        T.armRz = 0.35;
        T.headX = -1.2;
        kk = 1 - Math.exp(-30 * dt);
        break;
      }
      case "dead": {
        const t = a.modeT;
        const bounce = Math.abs(Math.sin(t * 7)) * 0.35 * Math.exp(-t * 3.2);
        T.poseX = 1.48 * Math.min(1, t / 0.25);
        T.poseY = HIP_Y - 0.62 + bounce;
        T.legL = 0.5;
        T.legR = -0.2;
        T.kneeL = -0.4;
        T.kneeR = -0.8;
        T.armL = 0.6;
        T.armR = -0.2;
        T.elbL = 0.3;
        T.elbR = 0.2;
        T.armLz = -1.3;
        T.armRz = 1.3;
        T.headX = -0.4;
        kk = 1 - Math.exp(-12 * dt);
        break;
      }
      case "fall": {
        this.fallSpin += dt * 6;
        const s = Math.sin(this.time * 16);
        T.poseX = -this.fallSpin * 0.35;
        T.poseY = HIP_Y;
        T.legL = s * 0.9;
        T.legR = -s * 0.9;
        T.kneeL = -0.7;
        T.kneeR = -0.7;
        T.armL = 2.8;
        T.armR = 2.6;
        T.armLz = -0.5;
        T.armRz = 0.5;
        kk = 1;
        break;
      }
    }
    if (a.mode !== "fall") this.fallSpin = 0;

    const P = this.pose;
    P.rotation.x = a.mode === "fall" ? T.poseX : damp(P.rotation.x, T.poseX, kk);
    P.position.y = damp(P.position.y, T.poseY, kk);
    P.position.z = damp(P.position.z, T.poseZ, kk);
    P.rotation.z = damp(P.rotation.z, -a.lean * 0.012, 1 - Math.exp(-12 * dt));
    this.root.rotation.y = damp(this.root.rotation.y, -a.lean * 0.02, 1 - Math.exp(-12 * dt));
    this.torso.rotation.y = damp(this.torso.rotation.y, T.torsoY, kk);
    this.head.rotation.x = damp(this.head.rotation.x, T.headX, kk);
    this.head.rotation.y = damp(this.head.rotation.y, -T.torsoY * 0.7, kk);
    this.legL.rotation.x = damp(this.legL.rotation.x, T.legL, kk);
    this.legR.rotation.x = damp(this.legR.rotation.x, T.legR, kk);
    this.kneeL.rotation.x = damp(this.kneeL.rotation.x, T.kneeL, kk);
    this.kneeR.rotation.x = damp(this.kneeR.rotation.x, T.kneeR, kk);
    this.armL.rotation.x = damp(this.armL.rotation.x, T.armL, kk);
    this.armR.rotation.x = damp(this.armR.rotation.x, T.armR, kk);
    this.armL.rotation.z = damp(this.armL.rotation.z, T.armLz, kk);
    this.armR.rotation.z = damp(this.armR.rotation.z, T.armRz, kk);
    this.elbL.rotation.x = damp(this.elbL.rotation.x, T.elbL, kk);
    this.elbR.rotation.x = damp(this.elbR.rotation.x, T.elbR, kk);

    // accessories
    const sp = Math.min(1, a.speed / 45);
    for (const f of this.flappers) {
      const flap = Math.sin(this.time * 13 + f.i * 1.1);
      if (f.kind === "scarf") {
        f.g.rotation.x = -0.18 - sp * 0.15 + flap * 0.22;
        f.g.rotation.y = Math.sin(this.time * 9 + f.i * 1.6) * 0.3;
      } else {
        f.g.rotation.x = -(0.2 + sp * 0.9) + flap * 0.07;
        f.g.rotation.z = Math.sin(this.time * 7) * 0.05;
      }
    }
    for (const s of this.spinners) s.g.rotation.z += dt * s.speed;
    this.orbs.forEach((o, i) => {
      const ang = this.time * 2.2 + i * Math.PI;
      o.position.set(Math.cos(ang) * 0.55, 0.35 + Math.sin(this.time * 3 + i) * 0.1, Math.sin(ang) * 0.55);
    });
  }

  dispose() {
    this.mats.forEach((m) => m.dispose());
    this.disposables.forEach((g) => g.dispose());
    this.root.removeFromParent();
  }
}
