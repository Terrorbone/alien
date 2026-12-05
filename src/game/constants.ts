import type { WeaponId } from './types';

// ---- Canvas / world ----
export const VIEW_W = 480;
export const VIEW_H = 270; // 16:9 retro viewport, scaled up by CSS
export const TILE = 24;
export const WORLD_TILES = 40; // 40x40 tiles => 960x960 world
export const WORLD_W = VIEW_W * 2;
export const WORLD_H = VIEW_H * 2;

// ---- Timing / difficulty ----
export const LINE_ATTACK_AT = 60; // seconds: line rush begins
export const BOSS_AT = 120; // seconds: shrinking barrier + final boss
export const BARRET_SHRINK_DELAY = 20; // seconds after boss spawn before ring shrinks

// ---- Player ----
export const PLAYER_RADIUS = 7;
export const PLAYER_BASE_SPEED = 78;
export const PLAYER_MAX_HP = 100;

// ---- Weapons ----
export const LASER_BASE_DAMAGE = 10;
export const LASER_BASE_COOLDOWN = 0.55;
export const LASER_COOLDOWN_STEP = 0.09; // per fireRate level
export const LASER_DAMAGE_STEP = 6;
export const LASER_V_LEVELS = 3; // final upgrade level: V-shape shot

export const AXE_DAMAGE = 18;
export const AXE_COOLDOWN = 1.15;
export const AXE_SPEED = 190;
export const AXE_MAX_DIST = 150;

export const ORB_DAMAGE = 8;
export const ORB_COUNT = 6;
export const ORB_COOLDOWN = 2.2;
export const ORB_SPEED = 120;

// ---- Coins / economy ----
export const COIN_LIFE = 14;
export const XP_PER_LEVEL_BASE = 10;

// ---- Power-up ----
export const INVULN_CHANCE = 0.035; // per kill
export const INVULN_DURATION = 5;

// ---- Weapon metadata ----
export const WEAPONS: Record<
  WeaponId,
  { name: string; tagline: string; desc: string[]; color: string }
> = {
  laser: {
    name: 'Phaser Laser',
    tagline: 'Zap from afar',
    color: '#ff5a5a',
    desc: [
      'Fires straight energy bolts.',
      'Upgrade fire rate and damage —',
      'the final upgrade splits your shot',
      'into a wide V-shaped burst.',
    ],
  },
  axe: {
    name: 'Holo Hatchet',
    tagline: 'Throw & return',
    color: '#7fe0ff',
    desc: [
      'A heavy axe that flies out and',
      'boomerangs back, hitting twice.',
      'Great when enemies close in —',
      'always comes home to your hand.',
    ],
  },
  orbs: {
    name: 'Orb Swarm',
    tagline: 'Six seekers',
    color: '#ffd166',
    desc: [
      'Launches six energy orbs around you.',
      'They unlock homing that auto-seeks',
      'enemies on their own.',
      'A full autofighting swarm.',
    ],
  },
};

// ---- Permanent powers (earned per completed map) ----
export const PERMANENT_POWERS: { id: string; name: string; desc: string }[] = [
  { id: 'tough_hide', name: 'Tough Hide', desc: '+25 max HP on every run' },
  { id: 'swift_legs', name: 'Swift Legs', desc: '+12% move speed on every run' },
  { id: 'lucky_charm', name: 'Lucky Charm', desc: 'Coins are worth +25% more' },
  { id: 'adrenaline', name: 'Adrenaline', desc: 'Start each map with a shield charge' },
];

export type HudLike = {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNeeded: number;
  coins: number;
  kills: number;
  time: number;
  wave: number;
};
