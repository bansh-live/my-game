import { bridge } from "../game/bridge";
import { POWER_INFO } from "../game/config";
import { saveStore, uiStore, useStore } from "../game/store";
import { CoinIcon, fmt } from "./common";

function PowerGlyph({ id }: { id: keyof typeof POWER_INFO }) {
  const c = POWER_INFO[id].color;
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (id) {
    case "magnet":
      return (
        <svg {...common}>
          <path d="M5 4v9a7 7 0 0 0 14 0V4" />
          <path d="M5 8h4M15 8h4" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        </svg>
      );
    case "boost":
      return (
        <svg {...common}>
          <path d="M5 6l6 6-6 6M12 6l6 6-6 6" />
        </svg>
      );
    case "double":
      return (
        <svg {...common}>
          <circle cx="9" cy="12" r="6" />
          <path d="M17 7a6 6 0 0 1 0 10" />
        </svg>
      );
  }
}

export function Hud() {
  const hud = useStore(uiStore, (s) => s.hud);
  const screen = useStore(uiStore, (s) => s.screen);
  const touch = useStore(saveStore, (s) => s.settings.touch);
  const eng = () => bridge.engine;

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {/* top bar */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-5">
        <div className="min-w-0">
          <div className="text-[0.6rem] font-semibold uppercase tracking-[0.3em] text-cyan-200/70 sm:text-xs">Score</div>
          <div className="hud-text text-3xl text-white sm:text-5xl">{fmt(hud.score)}</div>
          <div className="hud-text mt-0.5 text-sm text-cyan-200 sm:text-xl">
            {fmt(hud.distance)}
            <span className="ml-1 text-xs text-cyan-200/70">M</span>
          </div>
        </div>

        <div className="flex items-start gap-2 sm:gap-4">
          <div className="text-right">
            <div className="flex items-center justify-end gap-2">
              <CoinIcon size={22} />
              <span className="hud-text text-2xl text-yellow-100 sm:text-4xl" style={{ textShadow: "0 0 14px rgba(255,194,26,0.9)" }}>
                {fmt(hud.coins)}
              </span>
              {hud.multiplier > 1 && <span className="hud-text rounded-sm bg-fuchsia-500/30 px-1.5 text-sm text-fuchsia-200 sm:text-lg">x{hud.multiplier}</span>}
            </div>
            <div className="hud-text mt-0.5 text-sm text-fuchsia-200 sm:text-xl">
              {hud.speed}
              <span className="ml-1 text-xs text-fuchsia-200/70">KM/H</span>
            </div>
          </div>
          <button
            aria-label="Pause"
            data-noswipe
            onClick={() => {
              eng()?.pause();
            }}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center border border-cyan-300/60 bg-[#05060f]/60 text-cyan-100 backdrop-blur transition hover:bg-cyan-400/20 sm:h-14 sm:w-14"
            style={{ clipPath: "polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)" }}
          >
            <span className="flex gap-1.5">
              <span className="h-5 w-1.5 bg-cyan-200" />
              <span className="h-5 w-1.5 bg-cyan-200" />
            </span>
          </button>
        </div>
      </div>

      {/* active power-ups */}
      <div className="absolute left-3 top-24 flex flex-col gap-2 sm:left-5 sm:top-32">
        {hud.effects.map((e) => {
          const info = POWER_INFO[e.id];
          const pct = Math.max(0, Math.min(1, e.remaining / e.max));
          return (
            <div key={e.id} className="anim-pop glass-soft w-40 px-2 py-1.5 sm:w-48" style={{ borderLeft: `3px solid ${info.color}`, boxShadow: `0 0 16px ${info.color}33` }}>
              <div className="flex items-center gap-2">
                <PowerGlyph id={e.id} />
                <span className="font-display text-[0.65rem] font-black tracking-widest sm:text-xs" style={{ color: info.color }}>
                  {info.name}
                </span>
                <span className="ml-auto font-display text-[0.65rem] text-white/70">{e.remaining.toFixed(1)}s</span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-white/10">
                <div className="h-full" style={{ width: `${pct * 100}%`, background: info.color, boxShadow: `0 0 8px ${info.color}`, opacity: pct < 0.25 ? 0.6 : 1 }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* zone banner */}
      {hud.zone && screen === "playing" && (
        <div key={hud.zone} className="absolute inset-x-0 top-[40%] flex justify-center">
          <div className="font-display text-sm font-black text-white sm:text-2xl" style={{ animation: "zoneIn 3.2s ease both", textShadow: "0 0 18px #00f0ff, 0 0 40px #ff2bd6", letterSpacing: "0.3em" }}>
            {hud.zone}
          </div>
        </div>
      )}

      {/* countdown */}
      {hud.countdown > 0 && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div key={hud.countdown} className="font-display text-9xl font-black text-white" style={{ animation: "countPop 1s ease-out both", textShadow: "0 0 30px #00f0ff, 0 0 70px #ff2bd6" }}>
            {hud.countdown}
          </div>
        </div>
      )}

      {/* touch controls */}
      {touch && screen === "playing" && (
        <>
          <div className="absolute bottom-4 left-3 flex gap-3 sm:bottom-8 sm:left-8">
            <TouchBtn label="◀" aria="Move left" onPress={() => eng()?.moveLane(-1)} />
            <TouchBtn label="▶" aria="Move right" onPress={() => eng()?.moveLane(1)} />
          </div>
          <div className="absolute bottom-4 right-3 flex flex-col gap-3 sm:bottom-8 sm:right-8">
            <TouchBtn label="▲" aria="Jump" onPress={() => eng()?.jump()} />
            <TouchBtn label="▼" aria="Slide" onPress={() => eng()?.slide()} />
          </div>
        </>
      )}
    </div>
  );
}

function TouchBtn({ label, aria, onPress }: { label: string; aria: string; onPress: () => void }) {
  return (
    <button
      aria-label={aria}
      data-noswipe
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      className="pointer-events-auto flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-cyan-300/50 bg-[#05060f]/45 font-display text-3xl text-cyan-100 backdrop-blur-sm active:scale-90 active:bg-cyan-400/30 sm:h-24 sm:w-24"
      style={{ boxShadow: "0 0 18px rgba(0,240,255,0.25), inset 0 0 18px rgba(0,240,255,0.1)", touchAction: "none" }}
    >
      {label}
    </button>
  );
}

export function Toasts() {
  const toasts = useStore(uiStore, (s) => s.toasts);
  const colors = { info: "#00f0ff", coin: "#ffc21a", mission: "#39ff88", power: "#ff2bd6", warn: "#ff2a4a" } as const;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-20 z-30 flex flex-col items-center gap-2 sm:top-24">
      {toasts.map((t) => (
        <div key={t.id} className="glass-soft px-4 py-2 font-display text-xs font-black tracking-widest text-white sm:text-sm" style={{ animation: "toastIn 2.6s ease both", borderLeft: `3px solid ${colors[t.kind]}`, textShadow: `0 0 12px ${colors[t.kind]}` }}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function Flash() {
  const flash = useStore(uiStore, (s) => s.flash);
  if (flash.id === 0) return null;
  return <div key={flash.id} className="pointer-events-none absolute inset-0 z-20" style={{ background: `radial-gradient(circle at center, transparent 10%, ${flash.color} 130%)`, animation: "flashOut 0.55s ease-out forwards" }} />;
}

