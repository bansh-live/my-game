import { bridge } from "../game/bridge";
import { saveStore, setScreen, uiStore, useStore } from "../game/store";
import { MISSIONS } from "../game/config";
import { CoinIcon, NeonButton, Stat, fmt } from "./common";

export function MainMenu() {
  const save = useStore(saveStore, (s) => s);
  const doneCount = MISSIONS.filter((m) => save.completed[m.id]).length;

  return (
    <div className="anim-fade-in absolute inset-0 flex flex-col justify-between overflow-hidden p-4 sm:p-8 md:justify-center md:gap-8 md:pl-16" data-noswipe>
      <div className="vignette pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-b from-[#05060f]/70 via-transparent to-[#05060f]/85 md:w-3/5 md:bg-gradient-to-r md:from-[#05060f]/90 md:via-[#05060f]/45 md:to-transparent" />

      <div className="relative z-10 flex flex-col gap-4 sm:gap-6 md:max-w-xl md:pl-6">
        <header className="anim-fade-up">
          <div className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.5em] text-cyan-300/80 sm:text-xs">Cyberpunk Endless Runner</div>
          <h1 className="logo-main text-5xl sm:text-7xl md:text-[5.5rem]">
            NEON
            <br />
            RUNNER
          </h1>
          <div className="logo-year mt-2 text-3xl sm:text-5xl">2099</div>
        </header>

        <div className="hidden gap-3 sm:flex md:flex-wrap anim-fade-up" style={{ animationDelay: "0.1s" }}>
          <Stat label="Best Score" value={fmt(save.highScore)} accent="#ff2bd6" />
          <Stat label="Best Distance" value={`${fmt(save.bestDistance)} m`} accent="#a24bff" />
          <Stat
            label="Total Coins"
            value={
              <span className="flex items-center gap-2">
                <CoinIcon size={20} />
                {fmt(save.totalCoins)}
              </span>
            }
            accent="#ffc21a"
          />
        </div>
      </div>

      <div className="relative z-10 mt-auto flex flex-col gap-3 md:mt-0 md:w-[26rem] md:pl-6">
        <div className="mb-1 flex items-center justify-between gap-2 sm:hidden">
          <span className="glass-soft px-3 py-1 text-xs font-bold tracking-wider text-fuchsia-200">BEST {fmt(save.highScore)}</span>
          <span className="glass-soft flex items-center gap-2 px-3 py-1 text-xs font-bold tracking-wider text-yellow-200">
            <CoinIcon size={14} />
            {fmt(save.totalCoins)}
          </span>
        </div>
        <NeonButton variant="primary" className="anim-fade-up w-full !py-4 !text-lg" onClick={() => bridge.engine?.startRun()} style={{ animationDelay: "0.15s" }}>
          ▶ Play
        </NeonButton>
        <div className="grid grid-cols-2 gap-3">
          <NeonButton onClick={() => setScreen("characters")} className="anim-fade-up !px-3 !text-xs sm:!text-sm" style={{ animationDelay: "0.2s" }}>
            Characters
          </NeonButton>
          <NeonButton onClick={() => setScreen("upgrades")} className="anim-fade-up !px-3 !text-xs sm:!text-sm" style={{ animationDelay: "0.25s" }}>
            Upgrades
          </NeonButton>
          <NeonButton onClick={() => setScreen("missions")} className="anim-fade-up !px-3 !text-xs sm:!text-sm" style={{ animationDelay: "0.3s" }}>
            Missions {doneCount}/{MISSIONS.length}
          </NeonButton>
          <NeonButton
            onClick={() => {
              uiStore.patch({ settingsFrom: "menu" });
              setScreen("settings");
            }}
            className="anim-fade-up !px-3 !text-xs sm:!text-sm"
            style={{ animationDelay: "0.35s" }}
          >
            Settings
          </NeonButton>
        </div>
        <p className="hidden text-center text-xs uppercase tracking-[0.2em] text-white/40 sm:block">←/→ or A/D lanes · ↑/W/Space jump · ↓/S slide · Esc pause</p>
        <p className="text-center text-[0.65rem] uppercase tracking-[0.2em] text-white/40 sm:hidden">Swipe to move · jump · slide</p>
      </div>
    </div>
  );
}
