import { useEffect, useRef } from 'react';
import type { WeaponId } from '@/game/types';
import {
  INVULN_DURATION,
  LINE_ATTACK_AT,
  BOSS_AT,
  VIEW_H,
  VIEW_W,
} from '@/game/constants';

export interface HudData {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNeeded: number;
  coins: number;
  kills: number;
  time: number;
  weapon: WeaponId;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  barrierActive: boolean;
  invulnActive: boolean;
  invulnRemaining: number;
}

export function Hud({ hud }: { hud: HudData }) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const xpPct = Math.min(100, (hud.xp / hud.xpNeeded) * 100);
  const mm = Math.floor(hud.time / 60);
  const ss = Math.floor(hud.time % 60);
  const lowHp = hpPct < 30;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 sm:p-3 font-mono">
      {/* top bar */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          {/* health + xp */}
          <div className="flex flex-col gap-1 w-40 sm:w-52">
            <div className="h-3 w-full border-2 border-black bg-[#3a1f1f] pixelated">
              <div
                className={`h-full transition-all duration-150 ${lowHp ? 'bg-red-500 animate-pulse' : 'bg-[#57d94a]'}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <div className="h-1.5 w-full border border-black bg-[#1f2a3a]">
              <div
                className="h-full bg-cyan-400 transition-all duration-150"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="flex items-center gap-2 text-[10px] sm:text-xs text-white [text-shadow:1px_1px_0_#000]">
              <span>LVL {hud.level}</span>
              <span className="text-yellow-300">
                ◉ {hud.coins}
              </span>
              <span>☠ {hud.kills}</span>
            </div>
          </div>
          {/* timer */}
          <div className="text-right">
            <div className="inline-block bg-black/60 px-2 py-0.5 text-sm sm:text-base font-bold text-white border-2 border-black [text-shadow:1px_1px_0_#000]">
              {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
            </div>
            <div className="mt-1 text-[9px] sm:text-[10px] text-gray-300 [text-shadow:1px_1px_0_#000]">
              {hud.time < LINE_ATTACK_AT
                ? `LINE RUSH IN ${Math.ceil(LINE_ATTACK_AT - hud.time)}s`
                : hud.time < BOSS_AT
                  ? `BOSS IN ${Math.ceil(BOSS_AT - hud.time)}s`
                  : 'FINAL PHASE'}
            </div>
          </div>
        </div>
        {/* boss bar */}
        {hud.bossActive && (
          <div className="mx-auto w-3/4 sm:w-1/2">
            <div className="text-center text-[10px] sm:text-xs font-bold text-red-400 [text-shadow:1px_1px_0_#000] animate-pulse">
              ◆ OVERLORD ◆
            </div>
            <div className="h-3 w-full border-2 border-black bg-[#3a1f1f]">
              <div
                className="h-full bg-red-500 transition-all duration-200"
                style={{ width: `${(hud.bossHp / hud.bossMaxHp) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* bottom bar */}
      <div className="flex items-end justify-between">
        <div className="bg-black/60 border-2 border-black px-2 py-1 text-[10px] sm:text-xs text-white [text-shadow:1px_1px_0_#000]">
          {hud.weapon === 'laser' && '⚡ PHASER LASER'}
          {hud.weapon === 'axe' && '🪓 HOLO HATCHET'}
          {hud.weapon === 'orbs' && '✦ ORB SWARM'}
        </div>
        {hud.invulnActive && (
          <div className="bg-[#0affc2] border-2 border-black px-2 py-1 text-[10px] sm:text-xs font-bold text-black animate-pulse">
            INVINCIBLE {hud.invulnRemaining.toFixed(1)}s
          </div>
        )}
        {hud.barrierActive && !hud.invulnActive && (
          <div className="bg-red-900/80 border-2 border-black px-2 py-1 text-[10px] sm:text-xs font-bold text-red-200 animate-pulse">
            BARRIER CLOSING
          </div>
        )}
      </div>
    </div>
  );
}

export function CanvasHost({
  onReady,
}: {
  onReady: (ctx: CanvasRenderingContext2D) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (ctx) onReady(ctx);
  }, [onReady]);
  return (
    <canvas
      ref={ref}
      width={VIEW_W}
      height={VIEW_H}
      className="pixelated h-full w-full object-contain [image-rendering:pixelated]"
    />
  );
}

export function WeaponSelect({
  weapons,
  onPick,
}: {
  weapons: { id: WeaponId; name: string; tagline: string; desc: string[]; color: string }[];
  onPick: (w: WeaponId) => void;
}) {
  return (
    <Overlay title="CHOOSE YOUR WEAPON">
      <div className="grid w-full gap-3 sm:grid-cols-3">
        {weapons.map((w) => (
          <button
            key={w.id}
            onClick={() => onPick(w.id)}
            className="group flex flex-col items-center gap-1 border-4 border-black bg-[#1a2632] p-4 text-center transition-transform hover:-translate-y-1 hover:brightness-125 active:translate-y-0"
          >
            <div
              className="mb-1 h-10 w-10 border-2 border-black"
              style={{ backgroundColor: w.color }}
            />
            <span className="text-sm font-bold text-white">{w.name}</span>
            <span className="text-[10px] uppercase tracking-wide" style={{ color: w.color }}>
              {w.tagline}
            </span>
            <span className="mt-1 text-[10px] leading-relaxed text-gray-300">
              {w.desc.join(' ')}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-[10px] text-gray-400">WASD to move — your weapon fires on its own.</p>
    </Overlay>
  );
}

export function Overlay({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/80 p-4 font-mono">
      <h2 className="mb-2 text-xl font-bold tracking-widest text-[#6ee76e] [text-shadow:2px_2px_0_#000] sm:text-2xl">
        {title}
      </h2>
      {children}
    </div>
  );
}

export function PerkChoice({
  options,
  onPick,
}: {
  options: { id: string; name: string; desc: string; icon: string }[];
  onPick: (id: string) => void;
}) {
  return (
    <Overlay title="LEVEL UP — PICK ONE">
      <div className="grid w-full max-w-lg gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onPick(o.id)}
            className="flex items-center gap-3 border-4 border-black bg-[#1a2632] p-3 text-left transition hover:bg-[#24374a] hover:brightness-125"
          >
            <span className="text-2xl">{o.icon}</span>
            <span className="flex flex-col">
              <span className="text-sm font-bold text-white">{o.name}</span>
              <span className="text-[11px] text-gray-300">{o.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </Overlay>
  );
}

export function Shop({
  coins,
  items,
  onBuy,
  onDone,
}: {
  coins: number;
  items: { id: string; name: string; desc: string; cost: number; icon: string; soldOut?: boolean }[];
  onBuy: (id: string) => void;
  onDone: () => void;
}) {
  return (
    <Overlay title="COIN SHOP">
      <p className="text-xs text-yellow-300">Coins: {coins}</p>
      <div className="grid w-full max-w-lg gap-2">
        {items.map((o) => (
          <button
            key={o.id}
            disabled={o.soldOut || coins < o.cost}
            onClick={() => onBuy(o.id)}
            className="flex items-center gap-3 border-4 border-black bg-[#1a2632] p-3 text-left transition enabled:hover:bg-[#24374a] disabled:opacity-40"
          >
            <span className="text-2xl">{o.icon}</span>
            <span className="flex flex-1 flex-col">
              <span className="text-sm font-bold text-white">
                {o.name}
                {o.soldOut && <span className="ml-2 text-[10px] text-gray-400">SOLD OUT</span>}
              </span>
              <span className="text-[11px] text-gray-300">{o.desc}</span>
            </span>
            <span className="text-sm font-bold text-yellow-300">◉ {o.cost}</span>
          </button>
        ))}
      </div>
      <button
        onClick={onDone}
        className="mt-2 border-4 border-black bg-[#57d94a] px-6 py-2 text-sm font-bold text-black transition hover:brightness-110"
      >
        CONTINUE
      </button>
      <p className="text-[10px] text-gray-400">Shop opens every 25 seconds — spend coins on permanent-for-this-run boosts.</p>
    </Overlay>
  );
}

export function GameOver({
  victory,
  kills,
  time,
  permanentPower,
  onRestart,
}: {
  victory: boolean;
  kills: number;
  time: number;
  permanentPower: string | null;
  onRestart: () => void;
}) {
  const mm = Math.floor(time / 60);
  const ss = Math.floor(time % 60);
  return (
    <Overlay title={victory ? 'MAP CLEARED!' : 'YOU DIED'}>
      <div className="flex flex-col items-center gap-1 text-sm text-gray-200">
        <span>Kills: {kills}</span>
        <span>
          Survived: {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
        </span>
        {victory && permanentPower && (
          <span className="mt-1 border-2 border-[#6ee76e] px-3 py-1 text-[#6ee76e]">
            PERMANENT POWER: {permanentPower}
          </span>
        )}
      </div>
      <button
        onClick={onRestart}
        className="mt-3 border-4 border-black bg-[#57d94a] px-6 py-2 text-sm font-bold text-black transition hover:brightness-110"
      >
        PLAY AGAIN
      </button>
    </Overlay>
  );
}
