import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { audio } from "../game/audio";
import { bridge } from "../game/bridge";
import { CHARACTERS, MISSIONS, UPGRADES, charById, upgradeValue } from "../game/config";
import type { Quality } from "../game/store";
import { buyCharacter, buyUpgrade, missionProgress, resetSave, saveStore, selectCharacter, setScreen, uiStore, updateSave, upgradeCost, useStore } from "../game/store";
import { CoinIcon, NeonButton, Panel, Slider, Toggle, click, fmt } from "./common";

function CoinsBadge() {
  const coins = useStore(saveStore, (s) => s.totalCoins);
  return (
    <div className="glass-soft flex items-center gap-2 px-3 py-2 font-display text-sm font-black text-yellow-100 sm:text-lg" style={{ borderLeft: "3px solid #ffc21a" }}>
      <CoinIcon size={22} />
      {fmt(coins)}
    </div>
  );
}

export function setSetting(patch: Partial<ReturnType<typeof saveStore.get>["settings"]>) {
  updateSave((d) => {
    Object.assign(d.settings, patch);
  });
  bridge.engine?.applySettings();
}

// ============================================================== CHARACTERS
export function CharactersPanel() {
  const save = useStore(saveStore, (s) => s);
  const previewId = useStore(uiStore, (s) => s.previewId);
  const def = charById(previewId);
  const owned = save.unlocked.includes(def.id);
  const equipped = save.selected === def.id;
  const [msg, setMsg] = useState("");

  useEffect(() => {
    bridge.engine?.setMenuView(1);
    bridge.engine?.previewCharacter(uiStore.get().previewId);
    return () => bridge.engine?.setMenuView(0);
  }, []);

  const preview = (id: string) => {
    uiStore.patch({ previewId: id });
    bridge.engine?.previewCharacter(id);
    setMsg("");
  };

  const back = () => {
    const sel = saveStore.get().selected;
    uiStore.patch({ previewId: sel });
    bridge.engine?.previewCharacter(sel);
    setScreen("menu");
  };

  const action = () => {
    if (owned) {
      if (!equipped && selectCharacter(def.id)) {
        audio.sfx("power");
        setMsg(`${def.name} equipped`);
      }
    } else if (buyCharacter(def.id)) {
      audio.sfx("unlock");
      setMsg(`${def.name} unlocked!`);
      bridge.engine?.previewCharacter(def.id);
    } else {
      audio.sfx("error");
      setMsg(`Need ${fmt(def.price - save.totalCoins)} more coins`);
    }
  };

  return (
    <Panel title="CHARACTERS" subtitle="Pick your runner. Unlock new suits with coins." onBack={back} right={<CoinsBadge />} wide>
      <div className="flex min-h-0 flex-1 flex-col justify-end gap-3">
        <div className="glass anim-fade-up flex flex-col gap-3 p-4 sm:max-w-md sm:p-5">
          <div>
            <div className="gradient-text font-display text-2xl font-black tracking-widest sm:text-3xl" style={{ "--c1": def.css[0], "--c2": def.css[1] } as CSSProperties}>
              {def.name}
            </div>
            <div className="text-sm text-white/65">{def.tagline}</div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-white/50">Palette</span>
            {[def.css[0], def.css[1], "#" + def.armor.toString(16).padStart(6, "0"), "#" + def.suit.toString(16).padStart(6, "0")].map((c, i) => (
              <span key={i} className="h-5 w-5 rotate-45 border border-white/30" style={{ background: c, boxShadow: i < 2 ? `0 0 10px ${c}` : "none" }} />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <NeonButton variant={owned && !equipped ? "primary" : "default"} disabled={owned && equipped} onClick={action} silent className="flex-1">
              {owned ? (equipped ? "✓ Equipped" : "Equip") : (
                <span className="inline-flex items-center justify-center gap-2">
                  Unlock <CoinIcon size={16} /> {fmt(def.price)}
                </span>
              )}
            </NeonButton>
          </div>
          <div className="h-5 text-sm font-semibold text-cyan-200">{msg}</div>
        </div>

        <div className="scroll-x flex gap-3 pb-2">
          {CHARACTERS.map((c) => {
            const has = save.unlocked.includes(c.id);
            const sel = save.selected === c.id;
            const active = previewId === c.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  click();
                  preview(c.id);
                }}
                className="glass relative w-36 shrink-0 p-3 text-left transition-transform hover:-translate-y-1 sm:w-44"
                style={{
                  borderColor: active ? c.css[0] : undefined,
                  boxShadow: active ? `0 0 26px ${c.css[0]}66, inset 0 0 24px ${c.css[1]}22` : undefined,
                }}
              >
                <div className="mb-2 h-14 w-full" style={{ background: `linear-gradient(120deg, ${c.css[0]}, ${c.css[1]})`, clipPath: "polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)", opacity: has ? 1 : 0.35 }}>
                  <div className="flex h-full items-center justify-center font-display text-2xl font-black text-black/70">
                    {has ? (
                      "◆"
                    ) : (
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#e8f4ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="5" y="11" width="14" height="10" rx="1.5" />
                        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                      </svg>
                    )}
                  </div>
                </div>
                <div className="font-display text-[0.7rem] font-black tracking-wider text-white sm:text-xs">{c.name}</div>
                <div className="mt-1 text-xs font-semibold">
                  {sel ? (
                    <span className="text-cyan-300">EQUIPPED</span>
                  ) : has ? (
                    <span className="text-emerald-300">OWNED</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-yellow-200">
                      <CoinIcon size={12} />
                      {fmt(c.price)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}

// ============================================================== UPGRADES
export function UpgradesPanel() {
  const save = useStore(saveStore, (s) => s);
  const [msg, setMsg] = useState("");
  return (
    <Panel title="UPGRADES" subtitle="Permanent boosts for your power-ups." onBack={() => setScreen("menu")} right={<CoinsBadge />}>
      <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 pb-4">
        {UPGRADES.map((u, idx) => {
          const lvl = save.upgrades[u.id];
          const cost = upgradeCost(u.id, lvl);
          const maxed = cost === null;
          const can = !maxed && save.totalCoins >= cost;
          const cur = upgradeValue(u, lvl);
          const next = upgradeValue(u, lvl + 1);
          return (
            <div key={u.id} className="glass anim-fade-up flex flex-col gap-3 p-4 sm:flex-row sm:items-center" style={{ animationDelay: `${idx * 0.06}s` }}>
              <div className="flex flex-1 items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center font-display text-2xl font-black text-black/80" style={{ background: u.color, boxShadow: `0 0 22px ${u.color}`, clipPath: "polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)" }}>
                  {u.id === "magnet" ? "U" : u.id === "shield" ? "◇" : u.id === "double" ? "2x" : "»"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-base font-black tracking-widest text-white sm:text-lg">{u.name}</div>
                  <div className="text-sm text-white/60">{u.desc}</div>
                  <div className="mt-2 flex items-center gap-1.5">
                    {Array.from({ length: u.costs.length }).map((_, i) => (
                      <span key={i} className="h-2.5 flex-1 max-w-10 skew-x-[-20deg]" style={{ background: i < lvl ? u.color : "rgba(255,255,255,0.12)", boxShadow: i < lvl ? `0 0 8px ${u.color}` : "none" }} />
                    ))}
                    <span className="ml-2 text-xs font-bold tracking-wider text-white/70">
                      {cur.toFixed(1)}
                      {u.unit}
                      {!maxed && (
                        <span className="text-cyan-300">
                          {" "}
                          → {next.toFixed(1)}
                          {u.unit}
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
              <NeonButton
                silent
                variant={can ? "primary" : "default"}
                disabled={maxed}
                className="sm:w-44"
                onClick={() => {
                  if (buyUpgrade(u.id)) {
                    audio.sfx("unlock");
                    setMsg(`${u.name} upgraded to level ${lvl + 1}`);
                  } else {
                    audio.sfx("error");
                    setMsg(`Not enough coins for ${u.name}`);
                  }
                }}
              >
                {maxed ? (
                  "MAX LEVEL"
                ) : (
                  <span className="inline-flex items-center justify-center gap-2">
                    <CoinIcon size={16} /> {fmt(cost)}
                  </span>
                )}
              </NeonButton>
            </div>
          );
        })}
        <div className="h-5 text-center text-sm font-semibold text-cyan-200">{msg}</div>
      </div>
    </Panel>
  );
}

// ============================================================== MISSIONS
export function MissionsPanel() {
  const save = useStore(saveStore, (s) => s);
  const done = MISSIONS.filter((m) => save.completed[m.id]).length;
  return (
    <Panel title="MISSIONS" subtitle={`${done} of ${MISSIONS.length} completed · rewards are paid automatically`} onBack={() => setScreen("menu")} right={<CoinsBadge />} wide>
      <div className="scroll-y grid min-h-0 flex-1 grid-cols-1 content-start gap-3 pb-4 md:grid-cols-2">
        {MISSIONS.map((m, idx) => {
          const complete = !!save.completed[m.id];
          const prog = complete ? m.target : Math.min(m.target, missionProgress(m, save.life, null));
          const pct = (prog / m.target) * 100;
          const perRun = m.kind === "coinsRun" || m.kind === "scoreRun" || m.kind === "cleanRun";
          return (
            <div key={m.id} className="glass anim-fade-up p-4" style={{ animationDelay: `${idx * 0.035}s`, borderColor: complete ? "rgba(57,255,136,0.6)" : undefined }}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-display text-sm font-black tracking-widest text-white">{m.title.toUpperCase()}</div>
                  <div className="text-sm text-white/65">{m.desc}</div>
                </div>
                <div className={`flex shrink-0 items-center gap-1.5 font-display text-sm font-black ${complete ? "text-emerald-300" : "text-yellow-200"}`}>
                  {complete ? "✓ DONE" : <><CoinIcon size={15} /> +{m.reward}</>}
                </div>
              </div>
              <div className="mt-3 h-2.5 w-full skew-x-[-20deg] bg-white/10">
                <div className="h-full transition-all" style={{ width: `${pct}%`, background: complete ? "#39ff88" : "linear-gradient(90deg,#00f0ff,#ff2bd6)", boxShadow: "0 0 10px rgba(0,240,255,0.6)" }} />
              </div>
              <div className="mt-1 flex justify-between text-xs font-semibold tracking-wider text-white/55">
                <span>{perRun ? "SINGLE RUN" : "TOTAL"}</span>
                <span>
                  {fmt(prog)} / {fmt(m.target)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

// ============================================================== SETTINGS
export function AudioControls() {
  const s = useStore(saveStore, (d) => d.settings);
  return (
    <div className="flex flex-col gap-3">
      <Slider label="Master" value={s.master} onChange={(v) => setSetting({ master: v })} />
      <Slider label="Music" value={s.music} onChange={(v) => setSetting({ music: v })} />
      <Slider label="Effects" value={s.sfx} onChange={(v) => setSetting({ sfx: v })} />
      <Toggle label="Mute all audio" value={s.muted} onChange={(v) => setSetting({ muted: v })} />
    </div>
  );
}

export function SettingsPanel() {
  const s = useStore(saveStore, (d) => d.settings);
  const from = useStore(uiStore, (u) => u.settingsFrom);
  const [confirm, setConfirm] = useState(false);
  const qualities: Quality[] = ["low", "medium", "high"];
  return (
    <Panel title="SETTINGS" subtitle="Audio, graphics and controls" onBack={() => setScreen(from === "paused" ? "paused" : "menu")}>
      <div className="scroll-y flex min-h-0 flex-1 flex-col gap-4 pb-4">
        <section className="glass anim-fade-up p-4 sm:p-5">
          <h3 className="mb-3 font-display text-sm font-black tracking-[0.25em] text-cyan-300">AUDIO</h3>
          <AudioControls />
        </section>
        <section className="glass anim-fade-up p-4 sm:p-5" style={{ animationDelay: "0.06s" }}>
          <h3 className="mb-3 font-display text-sm font-black tracking-[0.25em] text-fuchsia-300">GRAPHICS &amp; CONTROLS</h3>
          <div className="mb-3">
            <div className="mb-2 text-sm font-semibold uppercase tracking-widest text-cyan-100/80">Quality</div>
            <div className="grid grid-cols-3 gap-2">
              {qualities.map((q) => (
                <NeonButton key={q} small variant={s.quality === q ? "primary" : "default"} onClick={() => setSetting({ quality: q })} className="!px-2">
                  {q}
                </NeonButton>
              ))}
            </div>
            <p className="mt-1 text-xs text-white/45">Lower quality reduces resolution and effects for smoother play on integrated graphics &amp; phones.</p>
          </div>
          <Toggle label="On-screen touch buttons" hint="Large arrows for accessibility (swipes always work)" value={s.touch} onChange={(v) => setSetting({ touch: v })} />
          <Toggle label="Camera shake" hint="Impact and shield-break shake" value={s.shake} onChange={(v) => setSetting({ shake: v })} />
        </section>
        <section className="glass anim-fade-up p-4 text-sm sm:p-5" style={{ animationDelay: "0.12s" }}>
          <h3 className="mb-3 font-display text-sm font-black tracking-[0.25em] text-orange-300">CONTROLS</h3>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-white/75">
            <span>Move left / right</span>
            <span className="font-semibold text-white">← → / A D / swipe</span>
            <span>Jump</span>
            <span className="font-semibold text-white">↑ / W / Space / swipe up</span>
            <span>Slide</span>
            <span className="font-semibold text-white">↓ / S / swipe down</span>
            <span>Pause</span>
            <span className="font-semibold text-white">Esc / P / pause button</span>
          </div>
        </section>
        {from !== "paused" && (
          <section className="glass anim-fade-up p-4 sm:p-5" style={{ animationDelay: "0.18s" }}>
            <h3 className="mb-2 font-display text-sm font-black tracking-[0.25em] text-red-300">DATA</h3>
            <p className="mb-3 text-sm text-white/55">Progress is saved automatically in this browser (LocalStorage).</p>
            {!confirm ? (
              <NeonButton small variant="danger" onClick={() => setConfirm(true)}>
                Reset all progress
              </NeonButton>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold text-red-200">This erases coins, characters, upgrades and records.</span>
                <NeonButton
                  small
                  variant="danger"
                  onClick={() => {
                    resetSave();
                    uiStore.patch({ previewId: saveStore.get().selected });
                    bridge.engine?.previewCharacter(saveStore.get().selected);
                    bridge.engine?.applySettings();
                    setConfirm(false);
                  }}
                >
                  Confirm
                </NeonButton>
                <NeonButton small onClick={() => setConfirm(false)}>
                  Cancel
                </NeonButton>
              </div>
            )}
          </section>
        )}
      </div>
    </Panel>
  );
}
