import { bridge } from "../game/bridge";
import { saveStore, setScreen, uiStore, useStore } from "../game/store";
import { CoinIcon, NeonButton, Stat, fmt } from "./common";
import { AudioControls } from "./Panels";

export function PauseMenu() {
  return (
    <div className="anim-fade-in absolute inset-0 z-10 flex items-center justify-center bg-[#02030c]/70 p-4 backdrop-blur-sm" data-noswipe>
      <div className="glass anim-pop flex w-full max-w-md flex-col gap-4 p-5 sm:p-7">
        <h2 className="text-center font-display text-3xl font-black tracking-[0.3em] text-white" style={{ textShadow: "0 0 20px #00f0ff" }}>
          PAUSED
        </h2>
        <NeonButton variant="primary" onClick={() => bridge.engine?.resume()} className="w-full">
          ▶ Resume
        </NeonButton>
        <div className="grid grid-cols-2 gap-3">
          <NeonButton onClick={() => bridge.engine?.restart()} className="!px-2 !text-xs">
            ↻ Restart
          </NeonButton>
          <NeonButton onClick={() => bridge.engine?.toMenu()} className="!px-2 !text-xs">
            ⌂ Main Menu
          </NeonButton>
        </div>
        <div className="border-t border-white/10 pt-3">
          <div className="mb-3 font-display text-xs font-black tracking-[0.3em] text-cyan-300">SOUND</div>
          <AudioControls />
        </div>
        <NeonButton
          small
          onClick={() => {
            uiStore.patch({ settingsFrom: "paused" });
            setScreen("settings");
          }}
        >
          All Settings
        </NeonButton>
      </div>
    </div>
  );
}

export function GameOver() {
  const r = useStore(uiStore, (s) => s.result);
  const coins = useStore(saveStore, (s) => s.totalCoins);
  if (!r) return null;
  return (
    <div className="anim-fade-in absolute inset-0 z-10 flex items-center justify-center overflow-hidden bg-[#02030c]/60 p-3 sm:p-6" data-noswipe>
      <div className="vignette pointer-events-none absolute inset-0" />
      <div className="glass anim-pop scroll-y relative flex max-h-full w-full max-w-xl flex-col gap-4 p-5 sm:p-8">
        <div className="text-center">
          <div className="font-display text-xs font-bold tracking-[0.5em] text-red-300/90">SIGNAL LOST</div>
          <h2 className="font-display text-4xl font-black tracking-[0.15em] text-white sm:text-5xl" style={{ textShadow: "0 0 24px #ff2a4a, 0 0 50px #ff2bd6" }}>
            GAME OVER
          </h2>
          <div className="mt-1 text-sm text-white/60">{r.cause}</div>
        </div>

        {r.newRecord && (
          <div className="anim-pop text-center font-display text-lg font-black tracking-[0.25em] text-yellow-300 sm:text-xl" style={{ animation: "recordShine 1.2s ease-in-out infinite" }}>
            ★ NEW RECORD ★
          </div>
        )}

        <div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.35em] text-white/55">Final Score</div>
          <div className="font-display text-5xl font-black text-white sm:text-6xl" style={{ textShadow: "0 0 26px #00f0ff" }}>
            {fmt(r.score)}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Stat label="Best" value={fmt(r.best)} accent="#ff2bd6" />
          <Stat label="Distance" value={`${fmt(r.distance)} m`} accent="#a24bff" />
          <Stat
            label="Coins"
            value={
              <span className="flex items-center gap-1.5">
                <CoinIcon size={16} />
                {fmt(r.coins)}
              </span>
            }
            accent="#ffc21a"
          />
        </div>

        {r.missions.length > 0 && (
          <div className="border border-emerald-400/40 bg-emerald-400/10 p-3 text-center">
            <div className="font-display text-xs font-black tracking-[0.3em] text-emerald-300">MISSIONS COMPLETED</div>
            {r.missions.map((m) => (
              <div key={m} className="text-sm font-semibold text-emerald-100">
                ✓ {m}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-center gap-2 text-sm text-white/65">
          Wallet: <CoinIcon size={16} /> <span className="font-display font-black text-yellow-100">{fmt(coins)}</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <NeonButton variant="primary" onClick={() => bridge.engine?.restart()}>
            ↻ Restart
          </NeonButton>
          <NeonButton onClick={() => bridge.engine?.toMenu()}>⌂ Main Menu</NeonButton>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NeonButton
            small
            onClick={() => {
              bridge.engine?.toMenu();
              setScreen("upgrades");
            }}
          >
            Upgrades
          </NeonButton>
          <NeonButton
            small
            onClick={() => {
              bridge.engine?.toMenu();
              setScreen("characters");
            }}
          >
            Characters
          </NeonButton>
        </div>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#05060f]">
      <div className="logo-main text-4xl sm:text-6xl">NEON RUNNER</div>
      <div className="logo-year text-2xl">2099</div>
      <div className="mt-4 h-12 w-12 rounded-full border-4 border-cyan-400/30 border-t-cyan-300" style={{ animation: "spin 0.9s linear infinite" }} />
      <div className="text-xs font-semibold uppercase tracking-[0.4em] text-cyan-200/70">Initializing grid...</div>
    </div>
  );
}

export function ErrorScreen({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#05060f] p-6">
      <div className="glass flex max-w-md flex-col gap-4 p-6 text-center">
        <h2 className="font-display text-2xl font-black tracking-widest text-red-300">SYSTEM ERROR</h2>
        <p className="text-white/80">{message}</p>
        <p className="text-sm text-white/50">NEON RUNNER 2099 needs WebGL. Try enabling hardware acceleration or using a recent version of Chrome.</p>
        <NeonButton variant="primary" onClick={() => window.location.reload()}>
          Reload
        </NeonButton>
      </div>
    </div>
  );
}
