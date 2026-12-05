import { LANE_X } from "./config";
import type { PowerId } from "./config";
import type { CoinField, ObKind, ObstacleField, PowerupField, SpawnOpts } from "./entities";

const AHEAD = 175; // spawn distance ahead of the player (metres)

interface Pattern {
  name: string;
  min: number; // min distance (m) before it can appear
  w: number; // weight
  fn: () => number; // builds the row, returns row length
}

const rnd = () => Math.random();
const ri = (n: number) => Math.floor(Math.random() * n);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Procedural, fairness-guaranteed pattern generator.
 * Every row keeps at least one lane passable (free lane, or jump / slide), and the free lane
 * shifts at most one lane between rows, with reaction-time based spacing.
 */
export class Spawner {
  private nextD = 0;
  private D = 0;
  private v = 20;
  private lastSafe = 1;
  private lastName = "";
  private nextPowerD = 260;
  private rowCounted = false;
  private patterns: Pattern[];

  constructor(
    private obs: ObstacleField,
    private coins: CoinField,
    private powers: PowerupField,
  ) {
    const p = (name: string, min: number, w: number, fn: () => number): Pattern => ({ name, min, w, fn });
    this.patterns = [
      p("barrier1", 0, 3, () => this.barrier1()),
      p("car1", 0, 3, () => this.car1()),
      p("overheadAll", 0, 2, () => this.allLane("overhead")),
      p("laserLowAll", 0, 2, () => this.allLane("laserLow")),
      p("car2", 250, 3, () => this.car2()),
      p("barrier2", 200, 2, () => this.barrier2()),
      p("energy1", 400, 3, () => this.energy1()),
      p("gap1", 350, 3, () => this.gaps(1)),
      p("laserHighAll", 550, 2, () => this.allLane("laserHigh")),
      p("truckCar", 650, 3, () => this.truckCar()),
      p("gap2", 800, 2, () => this.gaps(2)),
      p("energy2", 850, 2, () => this.energy2()),
      p("oncoming", 800, 3, () => this.oncoming()),
      p("drone", 1000, 3, () => this.drone()),
      p("gapAll", 1100, 2, () => this.gaps(3)),
      p("slalom", 1400, 3, () => this.slalom()),
      p("jumpSlide", 1600, 3, () => this.jumpSlide()),
      p("mixed", 1800, 3, () => this.mixed()),
      p("slideJumpGap", 2400, 2, () => this.slideJumpGap()),
    ];
  }

  reset() {
    this.nextD = 85;
    this.D = 0;
    this.lastSafe = 1;
    this.lastName = "";
    this.nextPowerD = 260;
    this.rowCounted = false;
    // opening coin trail so the first seconds are rewarding
    this.v = 20;
    this.snake(22, 55, 1);
  }

  // ------------------------------------------------------------------ main loop
  update(distance: number, speed: number) {
    this.D = distance;
    this.v = speed;
    let guard = 0;
    while (this.nextD - distance < AHEAD && guard++ < 6) {
      const avail = this.patterns.filter((q) => q.min <= distance && q.name !== this.lastName);
      let total = 0;
      for (const q of avail) total += q.w;
      let r = rnd() * total;
      let pick = avail[0];
      for (const q of avail) {
        r -= q.w;
        if (r <= 0) {
          pick = q;
          break;
        }
      }
      this.lastName = pick.name;
      const len = pick.fn();
      const diff = clamp(distance / 4500, 0, 1);
      const reaction = 1.5 - 0.55 * diff;
      const spacing = Math.max(20, speed * reaction);
      const rowEnd = this.nextD + len;
      // power-up in the middle of the gap between rows
      let powered = false;
      if (rowEnd + spacing * 0.5 > this.nextPowerD && distance > 120) {
        const kinds: PowerId[] = ["magnet", "shield", "double", "boost", "magnet", "shield", "double"];
        this.powers.spawn(kinds[ri(kinds.length)], LANE_X[this.lastSafe], -(rowEnd + spacing * 0.5 - distance));
        this.nextPowerD = rowEnd + 380 + rnd() * 520;
        powered = true;
      }
      if (!powered && rnd() < 0.75) this.snake(rowEnd + spacing * 0.18, spacing * 0.64, this.lastSafe);
      this.nextD = rowEnd + spacing;
    }
  }

  // ------------------------------------------------------------------ helpers
  private zAt(off: number) {
    return -(this.nextD + off - this.D);
  }

  private group() {
    this.rowCounted = false;
  }

  private ob(kind: ObKind, lane: number, off: number, o: SpawnOpts = {}) {
    const counts = !this.rowCounted;
    this.rowCounted = true;
    return this.obs.spawn(kind, LANE_X[lane], this.zAt(off), { counts, ...o });
  }

  private others(lane: number): number[] {
    return [0, 1, 2].filter((l) => l !== lane);
  }

  /** free lane: stays within one lane of the last safe lane */
  private pickFree(exclude: number[] = []): number {
    const opts = [this.lastSafe - 1, this.lastSafe, this.lastSafe + 1].filter((l) => l >= 0 && l <= 2 && !exclude.includes(l));
    if (!opts.length) return this.lastSafe;
    return opts[ri(opts.length)];
  }

  private coinLine(lane: number, off: number, n: number, sp = 1.7, y = 1.0) {
    for (let i = 0; i < n; i++) this.coins.spawn(LANE_X[lane], y, this.zAt(off + i * sp));
  }

  private coinArc(lane: number, off: number, n: number, sp = 1.7, peak = 1.45) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      this.coins.spawn(LANE_X[lane], 0.85 + Math.sin(Math.PI * t) * peak, this.zAt(off + i * sp));
    }
  }

  /** meandering coin trail that encourages lane changes */
  private snake(startD: number, length: number, startLane: number) {
    const n = Math.max(3, Math.floor(length / 1.8));
    let lane = startLane;
    let from = LANE_X[lane];
    let to = from;
    let switchAt = 2 + ri(4);
    let t = 1;
    const side = rnd() < 0.5 ? 1 : -1;
    let dir = side;
    for (let i = 0; i < n; i++) {
      if (i === switchAt && n - i > 4) {
        let nl = lane + dir;
        if (nl < 0 || nl > 2) {
          dir = -dir;
          nl = lane + dir;
        }
        from = LANE_X[lane];
        lane = nl;
        to = LANE_X[lane];
        t = 0;
        switchAt = i + 4 + ri(5);
        dir = rnd() < 0.5 ? 1 : -1;
      }
      if (t < 1) t = Math.min(1, t + 0.34);
      const e = t * t * (3 - 2 * t);
      const x = from + (to - from) * e;
      this.coins.spawn(x, 1.0, -(startD + i * 1.8 - this.D));
    }
    this.lastSafe = lane;
  }

  private gapLen() {
    return clamp(this.v * 0.25, 5.5, 11);
  }

  // ------------------------------------------------------------------ patterns
  private barrier1(): number {
    this.group();
    const lane = this.pickFree();
    this.ob("barrier", lane, 8);
    this.coinArc(lane, 2.5, 8, 1.55);
    this.lastSafe = lane;
    return 15;
  }

  private car1(): number {
    this.group();
    const c = ri(3);
    this.ob("car", c, 8, { variant: ri(6) });
    const f = this.pickFree([c]);
    this.coinLine(f, 3, 8, 1.7);
    this.lastSafe = f;
    return 16;
  }

  private allLane(kind: "overhead" | "laserLow" | "laserHigh"): number {
    this.group();
    for (let l = 0; l < 3; l++) {
      this.ob(kind, l, 8);
      this.rowCounted = true;
    }
    if (kind === "laserLow") this.coinArc(this.lastSafe, 2.5, 8, 1.55);
    else this.coinLine(this.lastSafe, 3.5, 7, 1.5, 0.55);
    return 15;
  }

  private car2(): number {
    this.group();
    const f = this.pickFree();
    const bl = this.others(f);
    bl.forEach((l, i) => {
      this.ob("car", l, 8 + i * 0.5, { variant: ri(6) });
    });
    this.coinLine(f, 3, 9, 1.7);
    this.lastSafe = f;
    return 17;
  }

  private barrier2(): number {
    this.group();
    const f = this.pickFree();
    this.others(f).forEach((l) => {
      this.ob("barrier", l, 8);
    });
    this.coinLine(f, 3, 8, 1.7);
    this.lastSafe = f;
    return 15;
  }

  private energy1(): number {
    this.group();
    const f = this.pickFree();
    const [a, b] = this.others(f);
    const e = rnd() < 0.5 ? a : b;
    const br = e === a ? b : a;
    this.ob("energy", e, 8);
    this.ob("barrier", br, 8);
    this.coinLine(f, 3, 8, 1.7);
    this.lastSafe = f;
    return 15;
  }

  private energy2(): number {
    this.group();
    const f = this.pickFree();
    this.others(f).forEach((l) => {
      this.ob("energy", l, 8);
    });
    this.coinLine(f, 3, 8, 1.7);
    this.lastSafe = f;
    return 15;
  }

  private gaps(count: number): number {
    this.group();
    const L = this.gapLen();
    const centre = 7 + L / 2;
    let lanes: number[];
    if (count >= 3) lanes = [0, 1, 2];
    else if (count === 2) {
      const f = this.pickFree();
      lanes = this.others(f);
      this.coinLine(f, 3, 8, 1.7);
      this.lastSafe = f;
    } else {
      const g = ri(3);
      lanes = [g];
      const f = this.pickFree([g]);
      this.coinLine(f, 3, 8, 1.7);
      this.lastSafe = f;
    }
    for (const l of lanes) this.ob("gap", l, centre, { gapLen: L });
    // jump arc coins over the chasm in the last gap lane
    const al = count >= 3 ? this.lastSafe : lanes[0];
    this.coinArc(al, 3.5, Math.floor((L + 8) / 1.8), 1.8, 1.5);
    return 7 + L + 5;
  }

  private truckCar(): number {
    this.group();
    const f = this.pickFree();
    const [a, b] = this.others(f);
    this.ob("truck", a, 9);
    this.ob("car", b, 8, { variant: ri(6) });
    this.coinLine(f, 3, 10, 1.7);
    this.lastSafe = f;
    return 18;
  }

  private oncoming(): number {
    this.group();
    const c = ri(3);
    this.ob("car", c, 4, { oncoming: true, extraV: 13, variant: ri(6) });
    const f = this.pickFree([c]);
    this.coinLine(f, 4, 8, 1.8);
    this.lastSafe = f;
    return 16;
  }

  private drone(): number {
    this.group();
    const end = ri(3);
    const start = end === 1 ? (rnd() < 0.5 ? 0 : 2) : 1;
    const d = this.ob("drone", start, 4, { toX: LANE_X[end] });
    d.moveZ = -62;
    const f = this.pickFree([end]);
    this.coinLine(f, 4, 8, 1.8);
    this.lastSafe = f;
    return 16;
  }

  private slalom(): number {
    const S = Math.max(24, this.v * 1.0);
    let free = this.lastSafe;
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      this.group();
      if (r > 0) {
        const opts = [free - 1, free + 1].filter((l) => l >= 0 && l <= 2);
        free = opts[ri(opts.length)];
      }
      const off = 6 + r * S;
      this.others(free).forEach((l, i) => {
        const kind: ObKind = rnd() < 0.3 ? "truck" : rnd() < 0.5 ? "car" : "energy";
        this.ob(kind, l, off + i * 0.3, { variant: ri(6) });
      });
      this.coinLine(free, off - 4, 4, 1.7);
    }
    this.lastSafe = free;
    return 6 + (rows - 1) * S + 6;
  }

  private jumpSlide(): number {
    const S = Math.max(26, this.v * 1.15);
    const first = rnd() < 0.5;
    const kinds: ObKind[] = first ? ["laserLow", "overhead"] : ["laserHigh", "laserLow"];
    kinds.forEach((k, r) => {
      this.group();
      const off = 8 + r * S;
      for (let l = 0; l < 3; l++) {
        this.ob(k, l, off);
        this.rowCounted = true;
      }
      if (k === "laserLow") this.coinArc(this.lastSafe, off - 5.5, 8, 1.55);
      else this.coinLine(this.lastSafe, off - 4.5, 7, 1.5, 0.55);
    });
    return 8 + S + 6;
  }

  private mixed(): number {
    this.group();
    const f = this.pickFree();
    const [a, b] = this.others(f);
    this.ob("truck", a, 9);
    this.ob("energy", b, 8);
    this.ob("barrier", f, 8);
    this.coinArc(f, 2.5, 8, 1.55);
    this.lastSafe = f;
    return 16;
  }

  private slideJumpGap(): number {
    // slide gate -> chasm across all lanes
    const S = Math.max(28, this.v * 1.2);
    const L = this.gapLen();
    this.group();
    for (let l = 0; l < 3; l++) {
      this.ob("overhead", l, 8);
      this.rowCounted = true;
    }
    this.coinLine(this.lastSafe, 4, 7, 1.5, 0.55);
    this.group();
    const off = 8 + S + L / 2;
    for (let l = 0; l < 3; l++) {
      this.ob("gap", l, off, { gapLen: L });
      this.rowCounted = true;
    }
    this.coinArc(this.lastSafe, off - L / 2 - 4, Math.floor((L + 8) / 1.8), 1.8, 1.5);
    return off + L / 2 + 5;
  }
}
