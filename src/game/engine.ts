import * as THREE from "three";
import { Assets } from "./assets";
import { World } from "./world";
import { Runner } from "./runner";
import type { RunnerMode } from "./runner";
import { Dust, Particles, Rings, SpeedLines, Trail } from "./fx";
import { CoinField, ObstacleField, PowerupField } from "./entities";
import type { Obstacle } from "./entities";
import { Spawner } from "./spawner";
import { audio } from "./audio";
import { BOOST_DURATION, LANE_X, POWER_INFO, THEMES, THEME_LENGTH, UPGRADES, charById, upgradeValue } from "./config";
import type { PowerId } from "./config";
import { checkMissions, flashScreen, pushToast, saveStore, setScreen, uiStore, updateSave } from "./store";
import type { HudEffect, RunStats } from "./store";

const MAX_SPEED = 54;
const GRAVITY = 34;
const JUMP_V = 11.2;
const STAND_H = 1.65;
const SLIDE_H = 0.75;
const SLIDE_TIME = 0.75;

type State = "menu" | "countdown" | "running" | "paused" | "dying" | "over";

interface RunState {
  distance: number;
  speed: number;
  coins: number;
  coinPts: number;
  score: number;
  bonus: number;
  obstacles: number;
  powerups: number;
  time: number;
  cleanDist: number;
  hit: boolean;
  nextMilestone: number;
  missions: string[];
}

interface Effects {
  magnet: number;
  shield: number;
  boost: number;
  double: number;
  invuln: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

const CAUSES: Record<string, string> = {
  barrier: "Hit a road barrier",
  car: "Crashed into traffic",
  truck: "Crashed into a cargo hauler",
  laserLow: "Sliced by a laser gate",
  laserHigh: "Sliced by a laser gate",
  energy: "Fried by an energy wall",
  overhead: "Smashed into an overhead barrier",
  drone: "Struck by a patrol drone",
  gap: "Fell into the void",
};

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private fog: THREE.Fog;
  private hemi: THREE.HemisphereLight;
  private dir: THREE.DirectionalLight;
  private glowLight: THREE.PointLight;
  private assets: Assets;
  private world: World;
  private runner: Runner;
  private modelId = "";
  private obstacles: ObstacleField;
  private coins: CoinField;
  private powers: PowerupField;
  private spawner: Spawner;
  private particles: Particles;
  private dust: Dust;
  private lines: SpeedLines;
  private trailA: Trail;
  private trailB: Trail;
  private rings: Rings;
  private shieldGroup = new THREE.Group();
  private shieldMats: THREE.Material[] = [];
  private shieldGeos: THREE.BufferGeometry[] = [];
  private boostAura: THREE.Mesh;
  private boostMat: THREE.MeshBasicMaterial;
  private boostGeo: THREE.BufferGeometry;
  private shadow: THREE.Mesh;
  private shadowMat: THREE.MeshBasicMaterial;
  private shadowGeo: THREE.BufferGeometry;

  private state: State = "menu";
  private raf = 0;
  private last = performance.now();
  private time = 0;
  private disposed = false;
  private lost = false;
  private resizeObs: ResizeObserver;

  // game state
  private run: RunState = this.freshRun();
  private eff: Effects = { magnet: 0, shield: 0, boost: 0, double: 0, invuln: 0 };
  private effMax = { magnet: 1, shield: 1, boost: BOOST_DURATION, double: 1 };
  private shieldOn = false;
  private boostMul = 1;
  private themeBase = 0;
  private menuTheme = 0;
  private curTheme = 0;
  private dyingT = 0;
  private dyingMode: RunnerMode = "dead";
  private cause = "";
  private knock = 0;
  private knockZ = 0;
  private countdown = 0;
  private lastCount = 0;
  private missionTimer = 0;
  private hudTimer = 0;
  private hudForce = false;
  private magnetPulse = 0;
  private stepCount = 0;
  private hover = 0;
  private p = {
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    vx: 0,
    grounded: true,
    sliding: false,
    slideT: 0,
    jumpBuf: 0,
    slideBuf: 0,
    landT: 0,
    mode: "run" as RunnerMode,
    modeT: 0,
  };

  // camera
  private camMix = 0;
  private menuZoom = 0;
  private gamePos = new THREE.Vector3(0, 3.4, 7.2);
  private gameLook = new THREE.Vector3(0, 1.3, -10);
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private shake = 0;
  private fov = 62;
  private viewW = 1;
  private viewH = 1;

  // perf
  private renderScale = 1;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private goodWindows = 0;

  // input
  private swipe: { id: number; x: number; y: number } | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    const s = saveStore.get().settings;
    const lowStart = s.quality === "low";
    this.renderer = new THREE.WebGLRenderer({
      antialias: !lowStart,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setClearColor(0x05060f, 1);
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1000);
    this.camera.position.copy(this.gamePos);
    this.fog = new THREE.Fog(THEMES[0].fog, 40, 230);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x05060f);

    this.hemi = new THREE.HemisphereLight(THEMES[0].hemiSky, THEMES[0].hemiGround, 3.0);
    this.dir = new THREE.DirectionalLight(0xb8c4ff, 2.4);
    this.dir.position.set(3, 8, 7);
    this.glowLight = new THREE.PointLight(0x00f0ff, 45, 15, 2);
    this.scene.add(this.hemi, this.dir, this.glowLight);

    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.assets = new Assets(aniso);
    this.world = new World(this.assets, s.quality);
    this.scene.add(this.world.group, this.world.getSky());
    this.obstacles = new ObstacleField(this.assets);
    this.coins = new CoinField(this.assets, s.quality === "low" ? 160 : 240);
    this.powers = new PowerupField(this.assets);
    this.spawner = new Spawner(this.obstacles, this.coins, this.powers);
    this.particles = new Particles(this.assets, s.quality === "low" ? 220 : 420);
    this.dust = new Dust(this.assets, s.quality === "low" ? 50 : 130);
    this.lines = new SpeedLines(s.quality === "low" ? 30 : 56);
    this.trailA = new Trail(0.1, 0.2);
    this.trailB = new Trail(0.95, 0.07);
    this.rings = new Rings(this.assets);
    this.scene.add(this.obstacles.group, this.coins.group, this.powers.group, this.particles.points, this.dust.points, this.lines.lines, this.trailA.mesh, this.trailB.mesh, this.rings.group);

    // shadow blob
    this.shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: this.assets.tex.glow, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false });
    this.shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.04;
    this.scene.add(this.shadow);

    // shield bubble
    const sg1 = new THREE.IcosahedronGeometry(1.25, 1);
    const sg2 = new THREE.SphereGeometry(1.2, 16, 12);
    const sm1 = new THREE.MeshBasicMaterial({ color: 0x00f0ff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    const sm2 = new THREE.MeshBasicMaterial({ color: 0x00c8ff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.shieldGeos.push(sg1, sg2);
    this.shieldMats.push(sm1, sm2);
    this.shieldGroup.add(new THREE.Mesh(sg1, sm1), new THREE.Mesh(sg2, sm2));
    this.shieldGroup.visible = false;
    this.scene.add(this.shieldGroup);

    // boost aura
    this.boostGeo = new THREE.ConeGeometry(0.95, 4.2, 14, 1, true);
    this.boostMat = new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.boostAura = new THREE.Mesh(this.boostGeo, this.boostMat);
    this.boostAura.rotation.x = Math.PI / 2;
    this.boostAura.visible = false;
    this.scene.add(this.boostAura);

    // runner
    this.runner = new Runner(this.assets, charById(saveStore.get().selected));
    this.modelId = saveStore.get().selected;
    this.runner.onStep = this.onStep;
    this.scene.add(this.runner.root);
    this.glowLight.color.setHex(this.runner.glowColor);

    this.trailA.reset(0);
    this.trailB.reset(0);
    this.curTheme = this.world.themeAtPlayer();
    this.themeBase = this.curTheme;

    this.applySettings();
    this.resize();
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    document.addEventListener("visibilitychange", this.onVisibility);

    // pre-compile shaders (avoid first-use hitches)
    try {
      this.obstacles.list.forEach((o) => (o.group.visible = true));
      this.powers.group.children.forEach((c) => (c.visible = true));
      this.shieldGroup.visible = true;
      this.boostAura.visible = true;
      this.renderer.compile(this.scene, this.camera);
    } catch {
      /* ignore */
    }
    this.obstacles.list.forEach((o) => (o.group.visible = false));
    this.powers.group.children.forEach((c) => (c.visible = false));
    this.shieldGroup.visible = false;
    this.boostAura.visible = false;

    audio.setMode("menu");
    this.raf = requestAnimationFrame(this.loop);
    (window as unknown as { __nr?: GameEngine }).__nr = this;
  }

  // ================================================================ public API
  get currentState() {
    return this.state;
  }

  setMenuView(zoom: number) {
    this.menuZoom = zoom;
  }

  previewCharacter(id: string) {
    this.setModel(id);
  }

  applySettings() {
    const s = saveStore.get().settings;
    audio.apply(s);
    this.applyQuality();
  }

  startRun() {
    if (this.state === "running" || this.state === "dying") return;
    const save = saveStore.get();
    this.setModel(save.selected);
    this.menuTheme = 0;
    this.world.reset(0);
    this.themeBase = 0;
    this.curTheme = 0;
    this.obstacles.clear();
    this.coins.clear();
    this.powers.clear();
    this.particles.clear();
    this.rings.clear();
    this.spawner.reset();
    this.run = this.freshRun();
    this.run.speed = 10;
    this.eff = { magnet: 0, shield: 0, boost: 0, double: 0, invuln: 0 };
    this.shieldOn = false;
    this.boostMul = 1;
    this.knock = 0;
    this.knockZ = 0;
    this.hover = 0;
    this.shake = 0;
    const p = this.p;
    p.lane = 1;
    p.x = 0;
    p.y = 0;
    p.vy = 0;
    p.vx = 0;
    p.grounded = true;
    p.sliding = false;
    p.slideT = 0;
    p.jumpBuf = 0;
    p.slideBuf = 0;
    p.landT = 0;
    p.mode = "run";
    p.modeT = 0;
    this.trailA.reset(0);
    this.trailB.reset(0);
    const bl = save.upgrades.boost;
    if (bl > 0) {
      const d = upgradeValue(UPGRADES.find((u) => u.id === "boost")!, bl);
      this.eff.boost = d;
      this.effMax.boost = d;
      this.eff.invuln = 0.5;
      pushToast("STARTING BOOST!", "power");
    }
    this.state = "running";
    this.missionTimer = 0;
    this.hudTimer = 0;
    this.hudForce = true;
    this.countdown = 0;
    audio.setMode("game");
    audio.setIntensity(0);
    audio.setDuck(false);
    audio.sfx("whoosh");
    (document.activeElement as HTMLElement | null)?.blur?.();
    uiStore.patch({ screen: "playing", result: null });
    this.pushHud();
  }

  pause() {
    if (this.state !== "running" && this.state !== "countdown") return;
    this.state = "paused";
    this.countdown = 0;
    audio.setDuck(true);
    setScreen("paused");
  }

  resume() {
    if (this.state !== "paused") return;
    this.state = "countdown";
    this.countdown = 3;
    this.lastCount = 4;
    setScreen("playing");
    this.hudForce = true;
  }

  restart() {
    if (this.state === "dying") return;
    this.state = "menu"; // allow startRun guard to pass
    this.startRun();
  }

  toMenu() {
    this.state = "menu";
    this.obstacles.clear();
    this.coins.clear();
    this.powers.clear();
    this.particles.clear();
    this.rings.clear();
    this.eff = { magnet: 0, shield: 0, boost: 0, double: 0, invuln: 0 };
    this.shieldOn = false;
    this.boostMul = 1;
    this.hover = 0;
    this.knockZ = 0;
    this.p.x = 0;
    this.p.y = 0;
    this.p.lane = 1;
    this.p.mode = "run";
    this.p.modeT = 0;
    this.run.speed = 0;
    this.menuTheme = 0;
    this.setModel(saveStore.get().selected);
    uiStore.patch({ screen: "menu", previewId: saveStore.get().selected });
    audio.setMode("menu");
    audio.setDuck(false);
  }

  moveLane(dir: number) {
    if (this.state !== "running") return;
    const p = this.p;
    const n = clamp(p.lane + dir, 0, 2);
    if (n !== p.lane) {
      p.lane = n;
      audio.sfx("whoosh");
    }
  }

  jump() {
    if (this.state !== "running") return;
    const p = this.p;
    if (p.grounded) {
      p.vy = JUMP_V;
      p.grounded = false;
      p.sliding = false;
      p.slideT = 0;
      audio.sfx("jump");
      this.particles.emit(p.x, 0.1, 0.2, 10, 0x00f0ff, 3, 0.35, 1, 0);
    } else p.jumpBuf = 0.14;
  }

  slide() {
    if (this.state !== "running") return;
    const p = this.p;
    if (p.grounded) {
      if (!p.sliding) audio.sfx("slide");
      p.sliding = true;
      p.slideT = SLIDE_TIME;
    } else {
      p.vy = Math.min(p.vy, -22);
      p.slideBuf = 0.3;
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    this.resizeObs.disconnect();
    this.runner.dispose();
    this.world.dispose();
    this.obstacles.dispose();
    this.coins.dispose();
    this.powers.dispose();
    this.particles.dispose();
    this.dust.dispose();
    this.lines.dispose();
    this.trailA.dispose();
    this.trailB.dispose();
    this.rings.dispose();
    this.shieldGeos.forEach((g) => g.dispose());
    this.shieldMats.forEach((m) => m.dispose());
    this.boostGeo.dispose();
    this.boostMat.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.assets.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    const w = window as unknown as { __nr?: GameEngine };
    if (w.__nr === this) delete w.__nr;
  }

  // ================================================================ internals
  private freshRun(): RunState {
    return { distance: 0, speed: 0, coins: 0, coinPts: 0, score: 0, bonus: 0, obstacles: 0, powerups: 0, time: 0, cleanDist: 0, hit: false, nextMilestone: 500, missions: [] };
  }

  private setModel(id: string) {
    if (id === this.modelId) return;
    this.runner.dispose();
    this.runner = new Runner(this.assets, charById(id));
    this.runner.onStep = this.onStep;
    this.scene.add(this.runner.root);
    this.modelId = id;
    this.glowLight.color.setHex(this.runner.glowColor);
    this.particles.emit(0, 1, 0, 24, this.runner.glowColor, 3, 0.5, 0, 0);
    this.rings.pulse(0, 1, 0.3, this.runner.glowColor, 3.5, 0.5);
  }

  private onStep = () => {
    if (this.state === "running") audio.sfx("step", this.stepCount++);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    uiStore.patch({ error: "The WebGL graphics context was lost. Reload the page to continue." });
  };

  private onVisibility = () => {
    if (document.hidden) {
      if (this.state === "running" || this.state === "countdown") this.pause();
      audio.suspend();
    } else audio.resume();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    audio.unlock();
    if (e.repeat && e.code !== "Escape") {
      if (this.state === "running" && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
      return;
    }
    const screen = uiStore.get().screen;
    if (e.code === "Escape" || e.code === "KeyP") {
      if (screen === "playing") {
        this.pause();
        e.preventDefault();
      } else if (screen === "paused") {
        this.resume();
        e.preventDefault();
      }
      return;
    }
    if (this.state !== "running") return;
    switch (e.code) {
      case "ArrowLeft":
      case "KeyA":
        this.moveLane(-1);
        break;
      case "ArrowRight":
      case "KeyD":
        this.moveLane(1);
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
        this.jump();
        break;
      case "ArrowDown":
      case "KeyS":
        this.slide();
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent) => {
    audio.unlock();
    if (this.state !== "running") return;
    const t = e.target as HTMLElement | null;
    if (t && t.closest("button, [data-noswipe]")) return;
    this.swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    const sw = this.swipe;
    if (!sw || sw.id !== e.pointerId || this.state !== "running") return;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    if (Math.abs(dx) > Math.abs(dy)) this.moveLane(dx > 0 ? 1 : -1);
    else if (dy < 0) this.jump();
    else this.slide();
    this.swipe = null; // one action per swipe gesture
  };

  private onPointerUp = () => {
    this.swipe = null;
  };

  private applyQuality() {
    const q = saveStore.get().settings.quality;
    const cap = q === "low" ? 1 : q === "medium" ? 1.5 : 2;
    const pr = Math.min(window.devicePixelRatio || 1, cap) * this.renderScale;
    this.renderer.setPixelRatio(Math.max(0.5, pr));
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.glowLight.visible = q !== "low";
    this.dust.points.visible = q !== "low";
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.viewW = w;
    this.viewH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyQuality();
  }

  private perfTick(dt: number) {
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc >= 2) {
      const fps = this.fpsFrames / this.fpsAcc;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      if (fps < 40 && this.renderScale > 0.55) {
        this.renderScale = Math.max(0.55, this.renderScale - 0.1);
        this.goodWindows = 0;
        this.applyQuality();
      } else if (fps > 57 && this.renderScale < 1) {
        if (++this.goodWindows >= 5) {
          this.renderScale = Math.min(1, this.renderScale + 0.05);
          this.goodWindows = 0;
          this.applyQuality();
        }
      } else this.goodWindows = 0;
    }
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.lost) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (dt <= 0) return;
    this.time += dt;
    this.perfTick(dt);
    try {
      this.step(dt);
      this.renderer.render(this.scene, this.camera);
    } catch (err) {
      console.error(err);
    }
  };

  private step(dt: number) {
    switch (this.state) {
      case "menu":
        this.updateIdle(dt);
        break;
      case "paused":
        break;
      case "countdown": {
        this.countdown -= dt;
        const c = Math.ceil(this.countdown);
        if (c !== this.lastCount && c > 0) {
          this.lastCount = c;
          audio.sfx("count", 0);
          this.hudForce = true;
        }
        if (this.countdown <= 0) {
          this.state = "running";
          this.countdown = 0;
          audio.setDuck(false);
          audio.sfx("count", 1);
        }
        this.pushHud();
        break;
      }
      case "running":
      case "dying":
        this.updateRun(dt);
        break;
      case "over":
        this.updateOver(dt);
        break;
    }
    this.updateCamera(dt);
  }

  // ---------------------------------------------------------------- idle / menu
  private updateIdle(dt: number) {
    const speed = 14;
    this.world.advance(speed * dt, () => this.menuTheme);
    this.setRunnerPose(dt, "run", speed);
    this.visuals(dt, dt, speed, false);
  }

  private updateOver(dt: number) {
    const gdt = dt * 0.5;
    this.dyingT += dt;
    this.run.speed *= Math.exp(-4 * dt);
    this.world.advance(this.run.speed * gdt, () => this.themeFor(this.run.distance));
    this.p.modeT += gdt;
    this.knockZ += this.knock * gdt;
    this.knock *= Math.exp(-3 * gdt);
    this.setRunnerPose(gdt, this.dyingMode, 0);
    this.visuals(dt, gdt, this.run.speed, false);
  }

  private themeFor(dist: number) {
    return (this.themeBase + Math.floor(dist / THEME_LENGTH)) % 4;
  }

  private setRunnerPose(dt: number, mode: RunnerMode, speed: number) {
    const p = this.p;
    if (mode !== p.mode) {
      p.mode = mode;
      p.modeT = 0;
    }
    this.runner.update({ mode, speed, vy: p.vy, lean: p.vx, modeT: p.modeT, landT: p.landT, dt });
    const hov = this.hover;
    this.runner.root.position.set(p.x, p.y + hov, this.knockZ);
    this.shadow.position.set(p.x, 0.04, this.knockZ);
    const sc = clamp(1.15 - p.y * 0.3, 0.45, 1.2);
    this.shadow.scale.setScalar(sc * (mode === "slide" ? 1.3 : 1));
    this.shadowMat.opacity = clamp(0.62 - p.y * 0.18 - hov * 0.4, 0.15, 0.62);
    this.glowLight.position.set(p.x, 2.4, 2.2);
  }

  // ---------------------------------------------------------------- run
  private updateRun(dt: number) {
    const dying = this.state === "dying";
    const r = this.run;
    const p = this.p;
    const e = this.eff;
    if (dying) this.dyingT += dt;
    const gdt = dying ? dt * 0.3 : dt;

    // --- speed
    if (!dying) {
      const base = Math.min(MAX_SPEED, 19 + r.distance * 0.0072);
      const ramp = smooth(clamp(r.time / 1.6, 0, 1));
      this.boostMul += ((e.boost > 0 ? 1.55 : 1) - this.boostMul) * (1 - Math.exp(-4 * dt));
      const target = (8 + (base - 8) * ramp) * this.boostMul;
      r.speed += (target - r.speed) * (1 - Math.exp(-3.5 * dt));
      r.time += dt;
    } else {
      r.speed *= Math.exp(-6 * gdt);
    }
    const dz = r.speed * gdt;
    if (!dying) {
      r.distance += dz;
      if (!r.hit) r.cleanDist = r.distance;
    }

    // --- world
    this.world.advance(dz, (ahead) => this.themeFor(r.distance + ahead));
    if (!dying) this.spawner.update(r.distance, r.speed);
    const passed = this.obstacles.update(gdt, r.speed);
    if (passed && !dying) {
      r.obstacles += passed;
    }

    // --- player physics
    if (!dying) {
      const target = LANE_X[p.lane];
      const prevX = p.x;
      p.x += (target - p.x) * (1 - Math.exp(-17 * dt));
      p.vx = (p.x - prevX) / Math.max(dt, 1e-4);
      p.jumpBuf = Math.max(0, p.jumpBuf - dt);
      p.slideBuf = Math.max(0, p.slideBuf - dt);
      p.landT = Math.max(0, p.landT - dt * 4.5);
      if (!p.grounded) {
        p.vy -= GRAVITY * dt;
        p.y += p.vy * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
          p.grounded = true;
          p.landT = 1;
          audio.sfx("land");
          this.particles.emit(p.x, 0.1, 0.2, 12, 0x9aa8ff, 2.8, 0.4, 1, 0);
          if (p.jumpBuf > 0) {
            p.jumpBuf = 0;
            this.jump();
          } else if (p.slideBuf > 0) {
            p.slideBuf = 0;
            this.slide();
          }
        }
      }
      if (p.sliding) {
        p.slideT -= dt;
        if (p.slideT <= 0) p.sliding = false;
      }
    } else {
      this.knockZ += this.knock * gdt;
      this.knock *= Math.exp(-3 * gdt);
      p.vx *= 0.9;
      if (this.dyingMode === "fall") {
        p.vy -= GRAVITY * gdt;
        p.y += p.vy * gdt;
      } else if (!p.grounded) {
        p.vy -= GRAVITY * gdt;
        p.y += p.vy * gdt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
          p.grounded = true;
        }
      }
    }

    // --- effects timers
    if (!dying) {
      this.tickEffects(dt);
      this.hover += ((e.boost > 0 ? 0.28 : 0) - this.hover) * (1 - Math.exp(-8 * dt));
    } else this.hover *= 0.9;

    // --- pickups
    const ph = p.sliding ? SLIDE_H : STAND_H;
    const cx = dying ? 1e5 : p.x;
    this.coins.update(gdt, r.speed, this.time, cx, p.y, ph, e.magnet > 0 && !dying, this.onCoin);
    this.powers.update(gdt, r.speed, this.time, cx, p.y, ph, this.onPower);

    // --- collisions
    if (!dying) {
      const hitOb = this.obstacles.test(p.x, p.y, ph);
      if (hitOb) this.handleHit(hitOb);
    }

    // --- score, milestones, missions
    if (!dying) {
      r.score = Math.floor(r.distance * 2) + r.coinPts + r.bonus;
      if (r.distance >= r.nextMilestone) {
        const pts = 500;
        r.bonus += pts;
        pushToast(`${r.nextMilestone} M  +${pts}`, "info");
        audio.sfx("milestone");
        r.nextMilestone += 500;
        this.hudForce = true;
      }
      this.missionTimer += dt;
      if (this.missionTimer > 0.5) {
        this.missionTimer = 0;
        this.evalMissions();
      }
      audio.setIntensity(clamp((r.speed - 19) / 30, 0, 1));
    }

    // --- visual state
    this.setRunnerPose(gdt, dying ? this.dyingMode : p.sliding && p.grounded ? "slide" : !p.grounded ? "jump" : "run", r.speed);
    p.modeT += gdt;
    this.visuals(dt, gdt, r.speed, true);

    // --- HUD
    if (!dying) {
      this.hudTimer += dt;
      if (this.hudForce || this.hudTimer > 0.09) this.pushHud();
    }
    if (dying && this.dyingT > 1.5) this.finishRun();
  }

  private tickEffects(dt: number) {
    const e = this.eff;
    const keys: PowerId[] = ["magnet", "shield", "boost", "double"];
    for (const k of keys) {
      if (e[k] > 0) {
        e[k] -= dt;
        if (e[k] <= 0) {
          e[k] = 0;
          if (k === "shield" && this.shieldOn) {
            this.shieldOn = false;
            audio.sfx("shieldBreak");
          }
          if (k === "boost") e.invuln = Math.max(e.invuln, 1.0);
          this.hudForce = true;
        }
      }
    }
    if (e.invuln > 0) e.invuln = Math.max(0, e.invuln - dt);
    if (e.magnet > 0) {
      this.magnetPulse -= dt;
      if (this.magnetPulse <= 0) {
        this.magnetPulse = 0.5;
        this.rings.pulse(this.p.x, 1.0, 0.2, POWER_INFO.magnet.hex, 5.5, 0.55);
      }
    }
  }

  private onCoin = (x: number, y: number, z: number) => {
    const r = this.run;
    const mul = this.eff.double > 0 ? 2 : 1;
    r.coins += mul;
    r.coinPts += 10 * mul;
    audio.sfx("coin");
    this.particles.emit(x, y, z, 7, mul > 1 ? 0xff7bea : 0xffc21a, 4.2, 0.45, 0, 1);
    this.hudForce = true;
  };

  private onPower = (kind: PowerId, x: number, y: number, z: number) => {
    const save = saveStore.get();
    const info = POWER_INFO[kind];
    const e = this.eff;
    const get = (id: "magnet" | "shield" | "double") => upgradeValue(UPGRADES.find((u) => u.id === id)!, save.upgrades[id]);
    switch (kind) {
      case "magnet":
        e.magnet = this.effMax.magnet = get("magnet");
        break;
      case "shield":
        e.shield = this.effMax.shield = get("shield");
        this.shieldOn = true;
        break;
      case "double":
        e.double = this.effMax.double = get("double");
        break;
      case "boost":
        e.boost = this.effMax.boost = BOOST_DURATION;
        e.invuln = Math.max(e.invuln, 0.4);
        this.shake = Math.max(this.shake, 0.35);
        break;
    }
    this.run.powerups++;
    audio.sfx("power");
    this.particles.emit(x, y, z, 30, info.hex, 6, 0.7, 0, 0);
    this.rings.pulse(this.p.x, 1.0, 0.2, info.hex, 7, 0.6);
    pushToast(`${info.name} ACTIVATED`, "power");
    this.hudForce = true;
  };

  private handleHit(o: Obstacle) {
    const r = this.run;
    const p = this.p;
    const e = this.eff;
    const smashing = e.boost > 0 || e.invuln > 0;
    if (o.kind === "gap") {
      if (smashing) return; // dash carries the runner across
      if (this.shieldOn) {
        this.breakShield();
        p.vy = JUMP_V * 1.08;
        p.grounded = false;
        p.sliding = false;
        e.invuln = 1.2;
        r.hit = true;
        return;
      }
      this.die("fall", o);
      return;
    }
    if (smashing) {
      this.smash(o, e.boost > 0 ? 0xff8a1e : 0x00f0ff);
      r.hit = true;
      return;
    }
    if (this.shieldOn) {
      this.breakShield();
      e.invuln = 1.2;
      r.hit = true;
      this.smash(o, 0x00f0ff);
      return;
    }
    this.die("hit", o);
  }

  private smash(o: Obstacle, color: number) {
    this.obstacles.release(o);
    if (o.counts) this.run.obstacles++;
    this.particles.emit(o.x, 1.0, o.z, 34, color, 9, 0.7, 0, 5);
    this.particles.emit(o.x, 0.6, o.z, 16, 0xffffff, 6, 0.5, 0, 3);
    this.rings.pulse(o.x, 1.0, o.z, color, 6, 0.45);
    this.shake = Math.max(this.shake, 0.5);
    audio.sfx("shieldBreak");
  }

  private breakShield() {
    this.shieldOn = false;
    this.eff.shield = 0;
    this.shake = Math.max(this.shake, 0.7);
    flashScreen("#00f0ff");
    this.particles.emit(this.p.x, 1, 0, 40, 0x00f0ff, 8, 0.7, 0, 0);
    this.rings.pulse(this.p.x, 1, 0, 0x00f0ff, 9, 0.6);
    audio.sfx("shieldBreak");
    this.hudForce = true;
  }

  private die(kind: "hit" | "fall", o: Obstacle) {
    if (this.state !== "running") return;
    const p = this.p;
    this.state = "dying";
    this.dyingT = 0;
    this.cause = CAUSES[o.kind] ?? "Crashed";
    this.dyingMode = kind === "fall" ? "fall" : "dead";
    p.modeT = 0;
    this.knock = kind === "hit" ? 9 : 0;
    this.shake = 1.5;
    this.eff.boost = 0;
    audio.sfx("hit");
    audio.setMode("off");
    flashScreen(kind === "fall" ? "#a24bff" : "#ff2a4a");
    if (kind === "hit") {
      this.particles.emit(p.x, p.y + 1, 0, 80, 0xff3b6b, 10, 0.9, 0, 6);
      this.particles.emit(p.x, p.y + 1, 0, 40, this.runner.glowColor, 8, 0.8, 0, 4);
      this.particles.emit(p.x, p.y + 1, 0, 25, 0xffffff, 12, 0.5, 0, 3);
    } else {
      this.particles.emit(p.x, 0.2, 0, 40, 0xff2bd6, 5, 0.9, 0, 0, 0, 6, 0);
    }
    this.rings.pulse(p.x, p.y + 1, 0, 0xff2a4a, 9, 0.65);
  }

  private evalMissions() {
    const r = this.run;
    const done = checkMissions(this.stats());
    for (const m of done) {
      r.bonus += 500;
      r.missions.push(m.title);
      pushToast(`MISSION COMPLETE: ${m.title.toUpperCase()}  +${m.reward}`, "mission");
      audio.sfx("mission");
    }
    if (done.length) this.hudForce = true;
  }

  private stats(): RunStats {
    const r = this.run;
    return { coins: r.coins, distance: r.distance, obstacles: r.obstacles, powerups: r.powerups, score: r.score, cleanDistance: r.cleanDist };
  }

  private finishRun() {
    if (this.state !== "dying") return;
    const r = this.run;
    this.evalMissions();
    r.score = Math.floor(r.distance * 2) + r.coinPts + r.bonus;
    const prevBest = saveStore.get().highScore;
    const newRecord = r.score > prevBest && r.score > 0;
    updateSave((d) => {
      d.totalCoins += r.coins;
      d.highScore = Math.max(d.highScore, r.score);
      d.bestDistance = Math.max(d.bestDistance, Math.floor(r.distance));
      d.life.coins += r.coins;
      d.life.distance += r.distance;
      d.life.obstacles += r.obstacles;
      d.life.powerups += r.powerups;
      d.life.runs += 1;
    });
    this.state = "over";
    audio.setMode("menu");
    uiStore.patch({
      screen: "gameover",
      result: {
        score: r.score,
        best: saveStore.get().highScore,
        distance: Math.floor(r.distance),
        coins: r.coins,
        newRecord,
        cause: this.cause,
        missions: [...r.missions],
        bonus: r.bonus,
      },
    });
    if (newRecord) audio.sfx("unlock");
  }

  private pushHud() {
    this.hudTimer = 0;
    this.hudForce = false;
    const r = this.run;
    const e = this.eff;
    const effects: HudEffect[] = [];
    if (this.shieldOn && e.shield > 0) effects.push({ id: "shield", remaining: e.shield, max: this.effMax.shield });
    if (e.boost > 0) effects.push({ id: "boost", remaining: e.boost, max: this.effMax.boost });
    if (e.magnet > 0) effects.push({ id: "magnet", remaining: e.magnet, max: this.effMax.magnet });
    if (e.double > 0) effects.push({ id: "double", remaining: e.double, max: this.effMax.double });
    const th = THEMES[this.curTheme];
    uiStore.patch({
      hud: {
        score: r.score,
        distance: Math.floor(r.distance),
        coins: r.coins,
        speed: Math.round(r.speed * 3.6),
        effects,
        countdown: this.countdown > 0 ? Math.ceil(this.countdown) : 0,
        zone: th.name,
        multiplier: e.double > 0 ? 2 : 1,
      },
    });
  }

  // ---------------------------------------------------------------- visuals shared by all states
  private visuals(dt: number, gdt: number, speed: number, playing: boolean) {
    const q = saveStore.get().settings.quality;
    const th = this.world.themeAtPlayer();
    if (th !== this.curTheme) {
      this.curTheme = th;
      if (this.state === "running") {
        pushToast(`ENTERING: ${THEMES[th].name}`, "info");
        audio.sfx("whoosh");
        this.hudForce = true;
      }
    }
    this.world.updateEnv(dt, th, this.camera, this.fog, this.hemi, this.time, speed, q);
    this.world.animate(this.time);
    this.obstacles.animate(this.time);
    this.particles.update(gdt, speed);
    this.rings.update(gdt, speed);
    const tun = th === 1;
    this.dust.update(gdt, speed, THEMES[th].accent, tun);
    const e = this.eff;
    const dyingOrOver = this.state === "dying" || this.state === "over";
    const sf = clamp((speed - 18) / 34, 0, 1);
    const boosting = e.boost > 0 && playing;
    this.lines.update(gdt, speed, playing && !dyingOrOver ? sf * 0.7 + (boosting ? 0.35 : 0) : 0, boosting ? 0xffb060 : 0x9ff8ff, tun);

    const glow = this.runner.glowColor;
    const tInt = playing && !dyingOrOver ? 0.35 + sf * 0.5 + (boosting ? 0.4 : 0) : this.state === "menu" ? 0.35 : 0;
    this.trailA.update(gdt, this.p.x, this.hover, speed, boosting ? 0xff8a1e : glow, tInt);
    this.trailB.update(gdt, this.p.x, this.hover, speed, boosting ? 0xffc27a : 0xa24bff, tInt * 0.8);

    // shield bubble
    const sh = this.shieldGroup;
    sh.visible = this.shieldOn && playing && !dyingOrOver;
    if (sh.visible) {
      const low = e.shield < 2;
      const pulse = 1 + Math.sin(this.time * 6) * 0.04;
      sh.position.set(this.p.x, 0.95 + this.p.y + this.hover, 0);
      sh.rotation.y += gdt * 1.5;
      sh.rotation.x += gdt * 0.7;
      sh.scale.setScalar(pulse * (this.p.sliding ? 0.8 : 1));
      sh.visible = !low || Math.sin(this.time * 20) > -0.3;
    }
    // boost aura
    const au = this.boostAura;
    au.visible = boosting && !dyingOrOver;
    if (au.visible) {
      au.position.set(this.p.x, 0.9 + this.p.y + this.hover, 2.2);
      const f = 1 + Math.sin(this.time * 40) * 0.08;
      au.scale.set(f, 1, f);
      this.boostMat.opacity = 0.28 + Math.sin(this.time * 30) * 0.08;
      if (Math.random() < 0.8) this.particles.emit(this.p.x + (Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.8 + this.p.y, 0.8, 1, 0xff9a3a, 2, 0.45, 1, 0);
    }
    this.dir.color.setHex(0xb8c4ff);
  }

  // ---------------------------------------------------------------- camera
  private updateCamera(dt: number) {
    const inMenu = this.state === "menu";
    const target = inMenu ? 0 : 1;
    this.camMix += (target - this.camMix) * (1 - Math.exp(-2.4 * dt));
    if (Math.abs(target - this.camMix) < 0.001) this.camMix = target;
    const p = this.p;
    const speed = this.run.speed;
    const sf = clamp((speed - 18) / 36, 0, 1);
    const aspect = this.camera.aspect;
    const pf = clamp(1 - aspect, 0, 0.6);

    // follow camera (always simulated so transitions are seamless)
    const gx = p.x * 0.6;
    const gy = 3.3 + p.y * 0.5 + pf * 3.6 + sf * 0.2;
    const gz = 6.9 + sf * 1.5 + pf * 10 + (this.eff.boost > 0 ? 0.8 : 0);
    const lx = p.x * 0.38;
    const ly = 1.3 + p.y * 0.42;
    const kx = 1 - Math.exp(-9 * dt);
    const ky = 1 - Math.exp(-6 * dt);
    const kz = 1 - Math.exp(-4 * dt);
    this.gamePos.x += (gx - this.gamePos.x) * kx;
    this.gamePos.y += (gy - this.gamePos.y) * ky;
    this.gamePos.z += (gz - this.gamePos.z) * kz;
    this.gameLook.x += (lx - this.gameLook.x) * kx;
    this.gameLook.y += (ly - this.gameLook.y) * ky;
    this.gameLook.z = -10;

    // keep the camera inside tunnels
    const th = THEMES[this.curTheme];
    const pos = this.tmpA.copy(this.gamePos);
    if (th.ceiling > 0) pos.y = Math.min(pos.y, th.ceiling - 0.8);
    if (th.wall > 0) pos.x = clamp(pos.x, -th.wall + 0.9, th.wall - 0.9);

    // menu orbit camera
    const z = this.menuZoom;
    const R = (4.8 - z * 0.9) * (aspect < 1 ? 1.55 : 1);
    const ang = 2.2 + Math.sin(this.time * 0.25) * 0.5;
    const mh = 1.55 - z * 0.3 + Math.sin(this.time * 0.4) * 0.08;
    const mp = this.tmpB.set(Math.sin(ang) * R, mh, Math.cos(ang) * R);
    const e = smooth(this.camMix);
    this.camera.position.set(mp.x + (pos.x - mp.x) * e, mp.y + (pos.y - mp.y) * e, mp.z + (pos.z - mp.z) * e);
    const mlx = 0;
    const mly = 1.05 - z * 0.1;
    const mlz = 0;
    const lookX = mlx + (this.gameLook.x - mlx) * e;
    const lookY = mly + (this.gameLook.y - mly) * e;
    const lookZ = mlz + (this.gameLook.z - mlz) * e;

    // shake
    const settings = saveStore.get().settings;
    if (this.shake > 0.001) {
      if (settings.shake) {
        const s = this.shake * 0.35;
        this.camera.position.x += (Math.random() - 0.5) * s;
        this.camera.position.y += (Math.random() - 0.5) * s;
      }
      this.shake *= Math.exp(-3.2 * dt);
    }
    this.camera.lookAt(lookX, lookY, lookZ);
    if (this.state === "running" && Math.abs(p.vx) > 0.5) this.camera.rotation.z = clamp(-p.vx * 0.003, -0.03, 0.03);

    // field of view widens with speed
    const gameFov = 60 + sf * 14 + (this.eff.boost > 0 ? 7 : 0) + pf * 22;
    const menuFov = 42;
    const tf = menuFov + (gameFov - menuFov) * e;
    this.fov += (tf - this.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    // fog tighter in the menu (hides road ends behind the orbit camera)
    const fogNear = 12 + (40 - 12) * e;
    const fogFar = 120 + (230 - 120) * e;
    this.fog.near = fogNear;
    this.fog.far = fogFar;

    // shift the character to the side of the menu panels
    const menuAmt = 1 - e;
    if (menuAmt > 0.002) {
      const W = this.viewW;
      const H = this.viewH;
      if (aspect >= 1) this.camera.setViewOffset(W, H, -W * 0.17 * menuAmt * (z > 0.5 ? 0.6 : 1), 0, W, H);
      else this.camera.setViewOffset(W, H, 0, H * 0.14 * menuAmt, W, H);
    } else if (this.camera.view && this.camera.view.enabled) {
      this.camera.clearViewOffset();
    }
  }
}
