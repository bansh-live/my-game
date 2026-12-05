import type { ButtonHTMLAttributes, ReactNode } from "react";
import { audio } from "../game/audio";

export function click() {
  audio.unlock();
  audio.sfx("click");
}

interface BtnProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onClick?: () => void;
  variant?: "default" | "primary" | "danger";
  small?: boolean;
  silent?: boolean;
}

export function NeonButton({ onClick, variant = "default", small, silent, className = "", children, ...rest }: BtnProps) {
  const cls = ["nr-btn", variant === "primary" ? "nr-btn-primary" : "", variant === "danger" ? "nr-btn-danger" : "", small ? "nr-btn-sm" : "", className].join(" ");
  return (
    <button
      {...rest}
      className={cls}
      onMouseEnter={() => {
        if (!rest.disabled) audio.sfx("hover");
      }}
      onClick={() => {
        if (rest.disabled) return;
        if (!silent) click();
        onClick?.();
      }}
    >
      {children}
    </button>
  );
}

export function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-black text-[#7a3b00]"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.55,
        background: "radial-gradient(circle at 35% 30%, #fff6b0, #ffc21a 60%, #ff8a00)",
        boxShadow: "0 0 10px rgba(255,194,26,0.75)",
      }}
    >
      N
    </span>
  );
}

export function fmt(n: number) {
  return Math.floor(n).toLocaleString("en-US");
}

export function Panel({ title, subtitle, onBack, right, children, wide }: { title: string; subtitle?: string; onBack: () => void; right?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="anim-fade-in absolute inset-0 flex flex-col p-3 sm:p-6" data-noswipe>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#05060f]/80 via-[#05060f]/30 to-[#05060f]/70" />
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <NeonButton small onClick={onBack} aria-label="Back">
            ◀ Back
          </NeonButton>
          <div>
            <h2 className="font-display text-lg font-black tracking-[0.18em] text-white sm:text-2xl" style={{ textShadow: "0 0 16px rgba(0,240,255,0.7)" }}>
              {title}
            </h2>
            {subtitle && <p className="hidden text-sm tracking-wider text-cyan-200/70 sm:block">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
      <div className={`relative z-10 mx-auto mt-3 flex min-h-0 w-full flex-1 flex-col ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</div>
    </div>
  );
}

export function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-24 shrink-0 text-sm font-semibold uppercase tracking-widest text-cyan-100/80">{label}</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onPointerUp={() => audio.sfx("click")}
        className="min-w-0 flex-1"
        style={{ background: `linear-gradient(90deg, #00f0ff ${value * 100}%, rgba(255,255,255,0.14) ${value * 100}%)` }}
      />
      <span className="w-10 text-right font-display text-xs text-white/80">{Math.round(value * 100)}</span>
    </label>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        click();
        onChange(!value);
      }}
      className="flex w-full items-center justify-between gap-3 py-1 text-left"
      aria-pressed={value}
    >
      <span>
        <span className="block text-sm font-semibold uppercase tracking-widest text-cyan-100/80">{label}</span>
        {hint && <span className="block text-xs text-white/45">{hint}</span>}
      </span>
      <span className={`relative h-6 w-12 shrink-0 rounded-full border transition-colors ${value ? "border-cyan-300 bg-cyan-400/30" : "border-white/20 bg-white/5"}`}>
        <span className={`absolute top-0.5 h-4.5 w-4.5 rounded-full transition-all ${value ? "left-6.5 bg-cyan-300 shadow-[0_0_10px_#00f0ff]" : "left-0.5 bg-white/50"}`} style={{ height: 18, width: 18 }} />
      </span>
    </button>
  );
}

export function Stat({ label, value, accent = "#00f0ff", big }: { label: string; value: ReactNode; accent?: string; big?: boolean }) {
  return (
    <div className="glass-soft px-4 py-2" style={{ borderLeft: `3px solid ${accent}` }}>
      <div className="text-[0.65rem] font-semibold uppercase tracking-[0.25em] text-white/55">{label}</div>
      <div className={`font-display font-black text-white ${big ? "text-3xl" : "text-lg"}`} style={{ textShadow: `0 0 14px ${accent}` }}>
        {value}
      </div>
    </div>
  );
}
