import { useEffect, useRef } from "react";
import { GameEngine } from "./game/engine";
import { bridge } from "./game/bridge";
import { audio } from "./game/audio";
import { saveStore, uiStore, useStore } from "./game/store";
import { MainMenu } from "./ui/Menu";
import { CharactersPanel, MissionsPanel, SettingsPanel, UpgradesPanel } from "./ui/Panels";
import { Flash, Hud, Toasts } from "./ui/Hud";
import { ErrorScreen, GameOver, Loading, PauseMenu } from "./ui/Overlays";

export default function App() {
  const mount = useRef<HTMLDivElement>(null);
  const screen = useStore(uiStore, (s) => s.screen);
  const ready = useStore(uiStore, (s) => s.ready);
  const error = useStore(uiStore, (s) => s.error);

  useEffect(() => {
    let cancelled = false;
    let engine: GameEngine | null = null;

    const boot = async () => {
      try {
        // give the bundled display font a moment so canvas signs use it
        await Promise.race([document.fonts?.load("900 40px Orbitron"), new Promise((r) => setTimeout(r, 700))]);
      } catch {
        /* fonts are optional */
      }
      if (cancelled || !mount.current) return;
      try {
        engine = new GameEngine(mount.current);
        bridge.engine = engine;
        audio.apply(saveStore.get().settings);
        uiStore.patch({ ready: true, error: null });
      } catch (err) {
        console.error(err);
        uiStore.patch({ error: "Could not start the 3D engine (WebGL is unavailable or failed to initialise)." });
      }
    };
    void boot();

    return () => {
      cancelled = true;
      engine?.dispose();
      bridge.engine = null;
      uiStore.patch({ ready: false });
    };
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#05060f]">
      <div ref={mount} className="absolute inset-0" />

      {ready && (
        <>
          {screen === "menu" && <MainMenu />}
          {screen === "characters" && <CharactersPanel />}
          {screen === "upgrades" && <UpgradesPanel />}
          {screen === "missions" && <MissionsPanel />}
          {screen === "settings" && <SettingsPanel />}
          {(screen === "playing" || screen === "paused") && <Hud />}
          {screen === "paused" && <PauseMenu />}
          {screen === "gameover" && <GameOver />}
          <Toasts />
          <Flash />
        </>
      )}

      {!ready && !error && <Loading />}
      {error && <ErrorScreen message={error} />}
    </div>
  );
}
