export type Vec = { x: number; y: number };

export type WeaponId = 'laser' | 'axe' | 'orbs';

export interface LaserUpgrades {
  fireRate: number; // levels 0..3
  damage: number; // levels 0..3
}

export interface Player {
  pos: Vec;
  vel: Vec;
  radius: number;
  maxHp: number;
  hp: number;
  speed: number;
  invulnUntil: number; // seconds
  hurtCooldown: number;
}

export interface Enemy {
  id: number;
  pos: Vec;
  vel: Vec;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  kind: 'grunt' | 'line' | 'boss';
  coinValue: number;
  flashUntil: number;
  slowUntil: number;
}

export type ProjectileKind = 'laser' | 'axe' | 'orb' | 'enemy';

export interface Projectile {
  id: number;
  pos: Vec;
  vel: Vec;
  radius: number;
  damage: number;
  kind: ProjectileKind;
  fromPlayer: boolean;
  life: number; // seconds remaining
  // axe boomerang state
  phase?: 'out' | 'return';
  origin?: Vec;
  maxDist?: number;
  homing?: number; // steering strength (orbs after upgrade)
  pierce?: number;
  hitIds?: Set<number>;
}

export interface Coin {
  id: number;
  pos: Vec;
  value: number;
  vx: number;
  vy: number;
  life: number;
  magnet: boolean;
}

export interface PowerUp {
  id: number;
  pos: Vec;
  kind: 'invuln';
  life: number;
}

export interface DamageNumber {
  id: number;
  pos: Vec;
  value: number;
  life: number;
  crit?: boolean;
}

export interface Particle {
  pos: Vec;
  vel: Vec;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface PerkOption {
  id: string;
  name: string;
  desc: string;
  icon: string;
}

export interface ShopItem {
  id: string;
  name: string;
  desc: string;
  cost: number;
  icon: string;
  soldOut?: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNeeded: number;
  coins: number;
  kills: number;
  time: number;
  weapon: WeaponId;
  laserFireRate: number;
  laserDamage: number;
  wave: number;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  barrierActive: boolean;
  barrierRadius: number;
  lineAttackActive: boolean;
  invulnActive: boolean;
  invulnRemaining: number;
  ringCount: number;
}

export type GamePhase =
  | 'weapon-select'
  | 'playing'
  | 'perk'
  | 'shop'
  | 'victory'
  | 'game-over';

export interface RunResult {
  victory: boolean;
  kills: number;
  coinsEarned: number;
  time: number;
  permanentPowerEarned: string | null;
}
