import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameEngine, type Stats } from '@/game/engine';
import type { PerkOption, RunResult, ShopItem, WeaponId } from '@/game/types';
import { WEAPONS } from '@/game/constants';
import {
  CanvasHost,
  GameOver,
  Hud,
  PerkChoice,
  Shop,
  WeaponSelect,
  type HudData,
} from '@/components/GameUI';
import {
  loadMeta,
  saveMeta,
  type MetaProgress,
} from '@/lib/supabase';

type Phase = 'menu' | 'weapon-select' | 'playing' | 'perk' | 'shop' | 'game-over';

const PERK_POOL: PerkOption[] = [
  { id: 'hp', name: 'Thick Skin', desc: '+20 max HP and heal that much', icon: '❤' },
  { id: 'speed', name: 'Fast Legs', desc: '+10% movement speed', icon: '👟' },
  { id: 'damage', name: 'Power Core', desc: '+15% weapon damage', icon: '⚔' },
  { id: 'magnet', name: 'Coin Magnet', desc: '+40% coin pickup range', icon: '🧲' },
  { id: 'fire', name: 'Rapid Fire', desc: 'Weapon fires faster / orb homing', icon: '⚡' },
];

function rollPerks(n: number): PerkOption[] {
  const pool = [...PERK_POOL];
  const out: PerkOption[] = [];
  for (let i = 0; i < n && pool.length > 0; i++) {
    out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return out;
}

export default function App() {
  const engineRef = useRef<GameEngine | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const [phase, setPhase] = useState<Phase>('menu');
  const [meta, setMeta] = useState<MetaProgress | null>(null);
  const [hud, setHud] = useState<HudData | null>(null);
  const [perkOptions, setPerkOptions] = useState<PerkOption[]>([]);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const laserUpRef = useRef<{ fireRate: number; damage: number }>({ fireRate: 0, damage: 0 });
  const lastShopTimeRef = useRef(0);

  useEffect(() => {
    loadMeta().then(setMeta);
  }, []);

  const startRun = useCallback(() => {
    setResult(null);
    setPhase('weapon-select');
  }, []);

  const onReady = useCallback((ctx: CanvasRenderingContext2D) => {
    ctxRef.current = ctx;
  }, []);

  const pickWeapon = useCallback(
    (w: WeaponId) => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      laserUpRef.current = { fireRate: 0, damage: 0 };
      lastShopTimeRef.current = 0;
      const engine = new GameEngine(ctx, w, meta?.permanent_powers ?? [], {
        onLevelUp: () => {
          setPerkOptions(rollPerks(3));
          setPhase((p) => (p === 'playing' ? 'perk' : p));
          engine.paused = true;
        },
        onDeath: (kills, time) => finishRun(false, kills, time),
        onVictory: (kills, time) => finishRun(true, kills, time),
      });
      engineRef.current = engine;
      setPhase('playing');
      setShopOpen(false);
      engine.start();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [meta]
  );

  const finishRun = useCallback(
    (victory: boolean, kills: number, time: number) => {
      const engine = engineRef.current;
      engine?.stop();
      let permanentPowerEarned: string | null = null;
      if (victory && meta) {
        const powers = [...meta.permanent_powers];
        const nextPower = ['tough_hide', 'swift_legs', 'lucky_charm', 'adrenaline'][
          meta.maps_completed % 4
        ];
        if (!powers.includes(nextPower)) {
          powers.push(nextPower);
          permanentPowerEarned = nextPower;
        }
        const updated: MetaProgress = {
          maps_completed: meta.maps_completed + 1,
          permanent_powers: powers,
          total_kills: meta.total_kills + kills,
          best_survival_seconds: Math.max(meta.best_survival_seconds, Math.floor(time)),
        };
        setMeta(updated);
        saveMeta(updated);
      } else if (meta) {
        const updated: MetaProgress = {
          ...meta,
          total_kills: meta.total_kills + kills,
          best_survival_seconds: Math.max(meta.best_survival_seconds, Math.floor(time)),
        };
        setMeta(updated);
        saveMeta(updated);
      }
      setResult({
        victory,
        kills,
        time,
        coinsEarned: engine?.coinsEarned ?? 0,
        permanentPowerEarned,
      });
      setPhase('game-over');
    },
    [meta]
  );

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k))
        e.preventDefault();
      engineRef.current?.keys.add(k);
    };
    const up = (e: KeyboardEvent) => {
      engineRef.current?.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // hud polling
  useEffect(() => {
    if (phase !== 'playing' && phase !== 'perk' && phase !== 'shop') return;
    const iv = setInterval(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const h = engine.getHud();
      setHud(h);
      // auto-open shop every 25 seconds
      if (
        phase === 'playing' &&
        !engine.paused &&
        engine.time - lastShopTimeRef.current >= 25 &&
        engine.time > 5
      ) {
        lastShopTimeRef.current = engine.time;
        setShopItems(buildShop(engine));
        engine.paused = true;
        setShopOpen(true);
        setPhase('shop');
      }
    }, 100);
    return () => clearInterval(iv);
  }, [phase]);

  const applyPerk = useCallback(
    (id: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      const b: Partial<Stats> = {};
      if (id === 'hp') b.maxHpBonus = 20;
      if (id === 'speed') b.speedMul = 1.1;
      if (id === 'damage') b.damageMul = 1.15;
      if (id === 'magnet') b.magnetRadius = 20;
      if (id === 'fire') {
        if (engine.weapon === 'laser') engine.upgradeLaser(Math.random() < 0.5 ? 'fireRate' : 'damage');
        else engine.stats.damageMul *= 1.1;
      }
      engine.addStatBonuses(b);
      engine.paused = false;
      setPhase('playing');
    },
    []
  );

  const buildShop = (engine: GameEngine): ShopItem[] => {
    const items: ShopItem[] = [
      { id: 'heal', name: 'Field Medkit', desc: 'Heal 40 HP now', cost: 6, icon: '💉' },
      { id: 'hp', name: 'Iron Carapace', desc: '+15 max HP', cost: 10, icon: '❤' },
      { id: 'damage', name: 'Plasma Charge', desc: '+15% weapon damage', cost: 12, icon: '⚔' },
      { id: 'speed', name: 'Thruster Boots', desc: '+10% move speed', cost: 10, icon: '👟' },
    ];
    if (engine.weapon === 'laser') {
      if (laserUpRef.current.fireRate < 3)
        items.push({
          id: 'laser_rate',
          name: 'Overclock Laser',
          desc: 'Faster laser fire rate',
          cost: 14,
          icon: '⚡',
        });
      if (laserUpRef.current.damage < 3)
        items.push({
          id: 'laser_dmg',
          name: 'Focus Lens',
          desc: 'More laser damage (V-shape at max)',
          cost: 14,
          icon: '🔺',
        });
    }
    if (engine.weapon === 'orbs') {
      items.push({
        id: 'orb_homing',
        name: 'Seeker Cores',
        desc: 'Orbs home in on enemies',
        cost: 15,
        icon: '🎯',
      });
    }
    if (engine.weapon === 'axe') {
      items.push({
        id: 'axe_big',
        name: 'Heavy Head',
        desc: '+25% axe damage',
        cost: 12,
        icon: '🪓',
      });
    }
    return items.map((it) => ({ ...it, soldOut: boughtRef.current.has(it.id + shopCycleRef.current) ? true : undefined }));
  };

  const boughtRef = useRef<Set<string>>(new Set());
  const shopCycleRef = useRef(0);

  const buyItem = useCallback((id: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    const items = shopItems;
    const item = items.find((i) => i.id === id);
    if (!item) return;
    if (!engine.spendCoins(item.cost)) return;
    boughtRef.current.add(id + shopCycleRef.current);
    if (id === 'heal') engine.healPlayer(40);
    else if (id === 'laser_rate') {
      engine.upgradeLaser('fireRate');
      laserUpRef.current.fireRate++;
    } else if (id === 'laser_dmg') {
      engine.upgradeLaser('damage');
      laserUpRef.current.damage++;
    } else if (id === 'orb_homing') {
      engine.stats.damageMul *= 1.1;
      engine.level = Math.max(engine.level, 4);
    } else if (id === 'axe_big') {
      engine.stats.damageMul *= 1.25;
    } else {
      const b: Partial<Stats> = {};
      if (id === 'hp') b.maxHpBonus = 15;
      if (id === 'damage') b.damageMul = 1.15;
      if (id === 'speed') b.speedMul = 1.1;
      engine.addStatBonuses(b);
    }
    setShopItems(buildShop(engine));
    setHud(engine.getHud());
  }, [shopItems]);

  const closeShop = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    shopCycleRef.current++;
    engine.paused = false;
    setShopOpen(false);
    setPhase('playing');
  }, []);

  useEffect(() => {
    return () => {
      engineRef.current?.stop();
    };
  }, []);

  const showCanvas = phase === 'playing' || phase === 'perk' || phase === 'shop' || phase === 'weapon-select';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0b0f14] p-4">
      <h1 className="mb-3 font-mono text-2xl font-bold tracking-widest text-[#6ee76e] [text-shadow:3px_3px_0_#000] sm:text-3xl">
        XENO SURVIVOR
      </h1>
      {meta && (
        <p className="mb-3 font-mono text-[11px] text-gray-400">
          Maps cleared: {meta.maps_completed} · Best: {meta.best_survival_seconds}s · Total kills: {meta.total_kills}
          {meta.permanent_powers.length > 0 && (
            <span className="text-[#6ee76e]"> · Powers: {meta.permanent_powers.length}/4</span>
          )}
        </p>
      )}
      <div className="relative aspect-video w-full max-w-3xl border-4 border-[#2a3a4a] bg-black shadow-[0_0_40px_rgba(110,231,110,0.15)]">
        {showCanvas && (
          <>
            <CanvasHost onReady={onReady} />
            {hud && <Hud hud={hud} />}
            {phase === 'perk' && (
              <PerkChoice options={perkOptions} onPick={applyPerk} />
            )}
            {phase === 'shop' && shopOpen && (
              <Shop
                coins={hud?.coins ?? 0}
                items={shopItems}
                onBuy={buyItem}
                onDone={closeShop}
              />
            )}
          </>
        )}
        {phase === 'menu' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/90 p-6 font-mono">
            <p className="max-w-md text-center text-xs leading-relaxed text-gray-300 sm:text-sm">
              Survive the xeno swarm. Pick one weapon before the drop.
              Kill for coins, level up for perks, and hold out until the
              Overlord falls.
            </p>
            <button
              onClick={startRun}
              className="border-4 border-black bg-[#57d94a] px-8 py-3 text-base font-bold text-black transition hover:brightness-110 active:scale-95"
            >
              START RUN
            </button>
            <p className="text-[10px] text-gray-500">WASD / arrows to move</p>
          </div>
        )}
        {phase === 'weapon-select' && (
          <WeaponSelect
            weapons={Object.entries(WEAPONS).map(([id, w]) => ({
              id: id as WeaponId,
              name: w.name,
              tagline: w.tagline,
              desc: w.desc,
              color: w.color,
            }))}
            onPick={pickWeapon}
          />
        )}
        {phase === 'game-over' && result && (
          <GameOver
            victory={result.victory}
            kills={result.kills}
            time={result.time}
            permanentPower={
              result.permanentPowerEarned
                ? result.permanentPowerEarned.replace('_', ' ').toUpperCase()
                : null
            }
            onRestart={() => {
              engineRef.current?.stop();
              engineRef.current = null;
              setHud(null);
              setPhase('menu');
            }}
          />
        )}
      </div>
    </div>
  );
}
