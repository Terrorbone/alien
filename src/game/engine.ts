import type {
  Coin,
  DamageNumber,
  Enemy,
  HudState,
  Particle,
  Player,
  PowerUp,
  Projectile,
  Vec,
  WeaponId,
} from './types';
import {
  AXE_COOLDOWN,
  AXE_DAMAGE,
  AXE_MAX_DIST,
  AXE_SPEED,
  BOSS_AT,
  BARRET_SHRINK_DELAY,
  COIN_LIFE,
  INVULN_CHANCE,
  INVULN_DURATION,
  LASER_BASE_COOLDOWN,
  LASER_BASE_DAMAGE,
  LASER_COOLDOWN_STEP,
  LASER_DAMAGE_STEP,
  LASER_V_LEVELS,
  ORB_COOLDOWN,
  ORB_COUNT,
  ORB_SPEED,
  PLAYER_BASE_SPEED,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  VIEW_H,
  VIEW_W,
  WORLD_H,
  WORLD_W,
  LINE_ATTACK_AT,
  TILE,
} from './constants';
import { drawCrate, drawGroundTile, drawRock, drawTree, getSprites } from './sprites';

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'rock' | 'tree' | 'crate';
}

export interface Stats {
  maxHpBonus: number;
  speedMul: number;
  damageMul: number;
  magnetRadius: number;
  coinBonus: number;
  shieldCharges: number;
}

export interface EngineCallbacks {
  onLevelUp: () => void;
  onDeath: (kills: number, time: number) => void;
  onVictory: (kills: number, time: number) => void;
}

let nextId = 1;
const uid = () => nextId++;

function dist2(a: Vec, b: Vec) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function approachVel(
  e: Enemy,
  target: Vec,
  speed: number,
  dt: number,
  obstacles: Obstacle[]
) {
  const dx = target.x - e.pos.x;
  const dy = target.y - e.pos.y;
  const d = Math.hypot(dx, dy) || 1;
  let vx = (dx / d) * speed;
  let vy = (dy / d) * speed;
  // simple obstacle slide: try axis-separated movement
  const testX = { ...e, pos: { x: e.pos.x + vx * dt, y: e.pos.y } };
  if (collidesObstacle(testX.pos, e.radius, obstacles)) vx = 0;
  const testY = { ...e, pos: { x: e.pos.x, y: e.pos.y + vy * dt } };
  if (collidesObstacle(testY.pos, e.radius, obstacles)) vy = 0;
  // separation from other enemies (light)
  return { vx, vy };
}

function collidesObstacle(p: Vec, r: number, obstacles: Obstacle[]) {
  for (const o of obstacles) {
    if (
      p.x + r > o.x &&
      p.x - r < o.x + o.w &&
      p.y + r > o.y &&
      p.y - r < o.y + o.h
    )
      return true;
  }
  return false;
}

export class GameEngine {
  // world
  obstacles: Obstacle[] = [];
  // entities
  player: Player;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  coins: Coin[] = [];
  powerUps: PowerUp[] = [];
  particles: Particle[] = [];
  damageNumbers: DamageNumber[] = [];
  // weapon
  weapon: WeaponId;
  laserFireRate = 0;
  laserDamage = 0;
  fireCooldown = 0;
  orbAngle = 0;
  // meta
  time = 0;
  kills = 0;
  coinsEarned = 0;
  level = 1;
  xp = 0;
  xpNeeded = 10;
  wave = 1;
  spawnTimer = 0;
  lineAttackActive = false;
  lineTimer = 0;
  bossSpawned = false;
  boss: Enemy | null = null;
  bossHp = 0;
  bossMaxHp = 1;
  barrierActive = false;
  barrierRadius = 0;
  barrierShrink = 0;
  ringCount = 0;
  camShake = 0;
  paused = false;
  over = false;
  victory = false;
  stats: Stats = {
    maxHpBonus: 0,
    speedMul: 1,
    damageMul: 1,
    magnetRadius: 28,
    coinBonus: 0,
    shieldCharges: 0,
  };
  keys = new Set<string>();
  private ctx: CanvasRenderingContext2D;
  private cbs: EngineCallbacks;
  private raf = 0;
  private last = 0;
  private frameAcc = 0;
  private running = false;

  constructor(
    ctx: CanvasRenderingContext2D,
    weapon: WeaponId,
    permanentPowers: string[],
    cbs: EngineCallbacks
  ) {
    this.ctx = ctx;
    this.weapon = weapon;
    this.cbs = cbs;
    // permanent powers
    if (permanentPowers.includes('tough_hide')) this.stats.maxHpBonus += 25;
    if (permanentPowers.includes('swift_legs')) this.stats.speedMul *= 1.12;
    if (permanentPowers.includes('lucky_charm')) this.stats.coinBonus += 0.25;
    if (permanentPowers.includes('adrenaline')) this.stats.shieldCharges = 1;

    this.player = {
      pos: { x: WORLD_W / 2, y: WORLD_H / 2 },
      vel: { x: 0, y: 0 },
      radius: PLAYER_RADIUS,
      maxHp: PLAYER_MAX_HP + this.stats.maxHpBonus,
      hp: PLAYER_MAX_HP + this.stats.maxHpBonus,
      speed: PLAYER_BASE_SPEED * this.stats.speedMul,
      invulnUntil: 0,
      hurtCooldown: 0,
    };
    if (this.stats.shieldCharges > 0) this.player.invulnUntil = 3;
    this.generateMap();
  }

  private generateMap() {
    // deterministic-ish scatter of obstacles, keeping spawn area clear
    const kinds: Obstacle['kind'][] = ['rock', 'tree', 'crate'];
    let tries = 0;
    while (this.obstacles.length < 26 && tries < 400) {
      tries++;
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const w = kind === 'tree' ? 26 : 22;
      const h = kind === 'tree' ? 34 : 20;
      const x = 40 + Math.random() * (WORLD_W - 80 - w);
      const y = 40 + Math.random() * (WORLD_H - 80 - h);
      // keep center clear
      if (
        Math.abs(x + w / 2 - WORLD_W / 2) < 90 &&
        Math.abs(y + h / 2 - WORLD_H / 2) < 90
      )
        continue;
      // avoid overlap
      let overlap = false;
      for (const o of this.obstacles) {
        if (
          x < o.x + o.w + 14 &&
          x + w + 14 > o.x &&
          y < o.y + o.h + 14 &&
          y + h + 14 > o.y
        ) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      this.obstacles.push({ x, y, w, h, kind });
    }
  }

  start() {
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      const dt = Math.min((t - this.last) / 1000, 0.05);
      this.last = t;
      this.frameAcc += dt;
      let steps = 0;
      while (this.frameAcc >= 1 / 60 && steps < 4) {
        this.update(1 / 60);
        this.frameAcc -= 1 / 60;
        steps++;
      }
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  // ================= UPDATE =================
  update(dt: number) {
    if (this.paused || this.over) return;
    this.time += dt;
    this.wave = 1 + Math.floor(this.time / 20);
    this.updatePlayer(dt);
    this.updateWeapon(dt);
    this.updateSpawning(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateCoins(dt);
    this.updatePowerUps(dt);
    this.updateBarrier(dt);
    this.updateParticles(dt);
    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 30);
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    const len = Math.hypot(dx, dy) || 1;
    p.vel.x = (dx / len) * p.speed;
    p.vel.y = (dy / len) * p.speed;
    const nx = p.pos.x + p.vel.x * dt;
    const ny = p.pos.y + p.vel.y * dt;
    if (!collidesObstacle({ x: nx, y: p.pos.y }, p.radius, this.obstacles))
      p.pos.x = nx;
    if (!collidesObstacle({ x: p.pos.x, y: ny }, p.radius, this.obstacles))
      p.pos.y = ny;
    p.pos.x = Math.max(p.radius, Math.min(WORLD_W - p.radius, p.pos.x));
    p.pos.y = Math.max(p.radius, Math.min(WORLD_H - p.radius, p.pos.y));
    if (p.hurtCooldown > 0) p.hurtCooldown -= dt;
    if (this.barrierActive) {
      const d = Math.hypot(
        p.pos.x - WORLD_W / 2,
        p.pos.y - WORLD_H / 2
      );
      if (d > this.barrierRadius) {
        this.hurtPlayer(12 * dt, true);
      }
    }
  }

  private updateWeapon(dt: number) {
    this.fireCooldown -= dt;
    if (this.weapon === 'laser') {
      if (this.fireCooldown <= 0) {
        this.fireLaser();
        this.fireCooldown = Math.max(
          0.08,
          LASER_BASE_COOLDOWN - this.laserFireRate * LASER_COOLDOWN_STEP
        );
      }
    } else if (this.weapon === 'axe') {
      if (this.fireCooldown <= 0) {
        this.fireAxe();
        this.fireCooldown = AXE_COOLDOWN;
      }
    } else {
      if (this.fireCooldown <= 0) {
        this.fireOrbs();
        this.fireCooldown = ORB_COOLDOWN;
      }
      this.orbAngle += dt * 0.9;
    }
  }

  private nearestEnemy(from: Vec, maxDist = 1e9): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxDist * maxDist;
    for (const e of this.enemies) {
      const d = dist2(from, e.pos);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private fireLaser() {
    const target = this.nearestEnemy(this.player.pos, 260);
    const baseAngle = target
      ? Math.atan2(target.pos.y - this.player.pos.y, target.pos.x - this.player.pos.x)
      : Math.atan2(this.player.vel.y, this.player.vel.x) || 0;
    const dmg = (LASER_BASE_DAMAGE + this.laserDamage * LASER_DAMAGE_STEP) * this.stats.damageMul;
    const angles: number[] = [baseAngle];
    if (this.laserDamage >= LASER_V_LEVELS) {
      angles.push(baseAngle - 0.3, baseAngle + 0.3);
    } else if (this.laserDamage >= 2) {
      angles.push(baseAngle - 0.18, baseAngle + 0.18);
    }
    for (const a of angles) {
      this.projectiles.push({
        id: uid(),
        pos: { x: this.player.pos.x, y: this.player.pos.y },
        vel: { x: Math.cos(a) * 320, y: Math.sin(a) * 320 },
        radius: 3,
        damage: dmg,
        kind: 'laser',
        fromPlayer: true,
        life: 1.2,
        hitIds: new Set(),
        pierce: 0,
      });
    }
  }

  private fireAxe() {
    const target = this.nearestEnemy(this.player.pos, 220);
    const a = target
      ? Math.atan2(target.pos.y - this.player.pos.y, target.pos.x - this.player.pos.x)
      : Math.random() * Math.PI * 2;
    this.projectiles.push({
      id: uid(),
      pos: { x: this.player.pos.x, y: this.player.pos.y },
      vel: { x: Math.cos(a) * AXE_SPEED, y: Math.sin(a) * AXE_SPEED },
      radius: 8,
      damage: AXE_DAMAGE * this.stats.damageMul,
      kind: 'axe',
      fromPlayer: true,
      life: 4,
      phase: 'out',
      origin: { x: this.player.pos.x, y: this.player.pos.y },
      maxDist: AXE_MAX_DIST,
      hitIds: new Set(),
    });
  }

  private fireOrbs() {
    const homing = this.level >= 4 ? 2.6 : 0;
    for (let i = 0; i < ORB_COUNT; i++) {
      const a = this.orbAngle + (i / ORB_COUNT) * Math.PI * 2;
      this.projectiles.push({
        id: uid(),
        pos: { x: this.player.pos.x, y: this.player.pos.y },
        vel: { x: Math.cos(a) * ORB_SPEED, y: Math.sin(a) * ORB_SPEED },
        radius: 4,
        damage: 8 * this.stats.damageMul,
        kind: 'orb',
        fromPlayer: true,
        life: 2.4,
        homing,
        hitIds: new Set(),
        pierce: 1,
      });
    }
  }

  private updateSpawning(dt: number) {
    if (this.over) return;
    // dynamic spawn rate: ramps with time
    const rate = 0.9 + this.time * 0.035; // enemies per second
    this.spawnTimer += dt * rate;
    while (this.spawnTimer >= 1) {
      this.spawnTimer -= 1;
      this.spawnGrunt();
    }
    // line attack after 60s every 12s
    if (this.time >= LINE_ATTACK_AT) {
      this.lineTimer -= dt;
      if (this.lineTimer <= 0) {
        this.lineTimer = 12;
        this.spawnLine();
      }
    }
    // boss at 120s
    if (this.time >= BOSS_AT && !this.bossSpawned) {
      this.spawnBoss();
    }
  }

  private spawnGrunt(atX?: number, atY?: number, kind: Enemy['kind'] = 'grunt') {
    let x = atX;
    let y = atY;
    if (x === undefined || y === undefined) {
      // spawn just outside camera view, clamped to world
      const camX = this.player.pos.x;
      const camY = this.player.pos.y;
      const ang = Math.random() * Math.PI * 2;
      const r = 220;
      x = Math.max(10, Math.min(WORLD_W - 10, camX + Math.cos(ang) * r));
      y = Math.max(10, Math.min(WORLD_H - 10, camY + Math.sin(ang) * r));
    }
    // early enemies die in one hit; HP scales up over time
    const hpScale = Math.max(1, this.time / 30);
    const hp = 10 * hpScale;
    this.enemies.push({
      id: uid(),
      pos: { x, y },
      vel: { x: 0, y: 0 },
      radius: 8,
      hp,
      maxHp: hp,
      speed: 24 + Math.random() * 10 + this.time * 0.05,
      damage: 8,
      kind,
      coinValue: 1 + Math.floor(this.time / 40),
      flashUntil: 0,
      slowUntil: 0,
    });
  }

  private spawnLine() {
    // enemies form a line on one edge and charge
    const side = Math.floor(Math.random() * 4);
    const camX = this.player.pos.x;
    const camY = this.player.pos.y;
    const count = 7;
    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      const off = (i - count / 2) * 26;
      if (side === 0) {
        x = camX + off;
        y = camY - 170;
      } else if (side === 1) {
        x = camX + off;
        y = camY + 170;
      } else if (side === 2) {
        x = camX - 170;
        y = camY + off;
      } else {
        x = camX + 170;
        y = camY + off;
      }
      x = Math.max(10, Math.min(WORLD_W - 10, x));
      y = Math.max(10, Math.min(WORLD_H - 10, y));
      this.spawnGrunt(x, y, 'line');
      const e = this.enemies[this.enemies.length - 1];
      e.speed *= 1.45;
      e.hp *= 1.2;
      e.maxHp = e.hp;
    }
  }

  private spawnBoss() {
    this.bossSpawned = true;
    const ang = Math.random() * Math.PI * 2;
    const x = this.player.pos.x + Math.cos(ang) * 200;
    const y = this.player.pos.y + Math.sin(ang) * 200;
    const hp = 900;
    const boss: Enemy = {
      id: uid(),
      pos: { x: Math.max(20, Math.min(WORLD_W - 20, x)), y: Math.max(20, Math.min(WORLD_H - 20, y)) },
      vel: { x: 0, y: 0 },
      radius: 22,
      hp,
      maxHp: hp,
      speed: 26,
      damage: 24,
      kind: 'boss',
      coinValue: 50,
      flashUntil: 0,
      slowUntil: 0,
    };
    this.enemies.push(boss);
    this.boss = boss;
    this.bossHp = hp;
    this.bossMaxHp = hp;
    this.barrierActive = true;
    this.barrierRadius = Math.hypot(WORLD_W, WORLD_H) / 2;
    this.barrierShrink = BARRET_SHRINK_DELAY;
    this.camShake = 8;
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.slowUntil > 0) e.slowUntil -= dt;
      const speed = Math.min(
        e.slowUntil > 0 ? e.speed * 0.45 : e.speed,
        PLAYER_BASE_SPEED * 0.85
      );
      const { vx, vy } = approachVel(e, p.pos, speed, dt, this.obstacles);
      e.pos.x += vx * dt;
      e.pos.y += vy * dt;
      // boss keeps inside barrier
      if (e.kind === 'boss') {
        this.bossHp = e.hp;
      }
      // contact damage
      const d2 = dist2(e.pos, p.pos);
      const rr = e.radius + p.radius;
      if (d2 < rr * rr) {
        const isBoss = e.kind === 'boss';
        this.hurtPlayer(e.damage * (isBoss ? 1 : 1), false);
        // knock enemy back slightly
        const a = Math.atan2(e.pos.y - p.pos.y, e.pos.x - p.pos.x);
        e.pos.x += Math.cos(a) * 6;
        e.pos.y += Math.sin(a) * 6;
      }
      if (e.hp <= 0) {
        this.killEnemy(i);
      }
    }
  }

  private killEnemy(index: number) {
    const e = this.enemies[index];
    this.enemies.splice(index, 1);
    this.kills++;
    // coins
    const n = e.coinValue;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 40;
      this.coins.push({
        id: uid(),
        pos: { x: e.pos.x, y: e.pos.y },
        value: 1,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: COIN_LIFE,
        magnet: false,
      });
    }
    // xp
    this.xp += e.kind === 'boss' ? 30 : e.kind === 'line' ? 3 : 2;
    while (this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.level++;
      this.xpNeeded = Math.floor(10 * Math.pow(1.35, this.level - 1));
      this.cbs.onLevelUp();
    }
    // invuln powerup drop
    if (Math.random() < INVULN_CHANCE) {
      this.powerUps.push({
        id: uid(),
        pos: { x: e.pos.x, y: e.pos.y },
        kind: 'invuln',
        life: 12,
      });
    }
    // particles
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 60;
      this.particles.push({
        pos: { x: e.pos.x, y: e.pos.y },
        vel: { x: Math.cos(a) * s, y: Math.sin(a) * s },
        life: 0.5,
        maxLife: 0.5,
        color: e.kind === 'boss' ? '#e03e3e' : '#c05aff',
        size: 2,
      });
    }
    if (e.kind === 'boss') {
      this.camShake = 10;
      this.boss = null;
      this.victory = true;
      this.over = true;
      this.cbs.onVictory(this.kills, this.time);
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.kind === 'axe' && pr.phase) {
        if (pr.phase === 'out') {
          const d = Math.hypot(pr.pos.x - (pr.origin?.x ?? 0), pr.pos.y - (pr.origin?.y ?? 0));
          if (d >= (pr.maxDist ?? 140)) {
            pr.phase = 'return';
          }
        } else {
          // home back to player
          const dx = this.player.pos.x - pr.pos.x;
          const dy = this.player.pos.y - pr.pos.y;
          const d = Math.hypot(dx, dy) || 1;
          pr.vel.x = (dx / d) * AXE_SPEED * 1.2;
          pr.vel.y = (dy / d) * AXE_SPEED * 1.2;
          if (d < 10) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      }
      if (pr.kind === 'orb' && pr.homing && pr.hitIds && pr.hitIds.size >= (pr.pierce ?? 0) + 1) {
        // exhausted pierce, seek new targets anyway
      }
      if (pr.kind === 'orb' && pr.homing) {
        const t = this.nearestEnemy(pr.pos, 140);
        if (t) {
          const dx = t.pos.x - pr.pos.x;
          const dy = t.pos.y - pr.pos.y;
          const d = Math.hypot(dx, dy) || 1;
          pr.vel.x += ((dx / d) * ORB_SPEED - pr.vel.x) * Math.min(1, pr.homing * dt);
          pr.vel.y += ((dy / d) * ORB_SPEED - pr.vel.y) * Math.min(1, pr.homing * dt);
        }
      }
      pr.pos.x += pr.vel.x * dt;
      pr.pos.y += pr.vel.y * dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      // obstacle hit for player projectiles (not axe)
      if (
        pr.fromPlayer &&
        pr.kind !== 'axe' &&
        collidesObstacle(pr.pos, pr.radius, this.obstacles)
      ) {
        for (let k = 0; k < 4; k++) {
          this.particles.push({
            pos: { x: pr.pos.x, y: pr.pos.y },
            vel: { x: (Math.random() - 0.5) * 60, y: (Math.random() - 0.5) * 60 },
            life: 0.2,
            maxLife: 0.2,
            color: '#ccc',
            size: 1,
          });
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      // collisions
      if (pr.fromPlayer) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (pr.hitIds?.has(e.id)) continue;
          const rr = e.radius + pr.radius;
          if (dist2(pr.pos, e.pos) < rr * rr) {
            // energy orbs deal 80% of the enemy's max HP per hit
            const dmg = pr.kind === 'orb' ? e.maxHp * 0.8 : pr.damage;
            if (dmg <= 0) continue;
            e.hp -= dmg;
            e.flashUntil = this.time + 0.08;
            this.damageNumbers.push({
              id: uid(),
              pos: { x: e.pos.x, y: e.pos.y - e.radius },
              value: Math.round(dmg),
              life: 0.6,
            });
            // leftover damage carries over to the next enemy
            const overflow = Math.max(0, -e.hp);
            if (pr.kind === 'orb') {
              // orbs burst on hit
              pr.pierce = (pr.pierce ?? 0) - 1;
              pr.hitIds?.add(e.id);
              if ((pr.pierce ?? 0) < 0) {
                this.projectiles.splice(i, 1);
                break;
              }
            } else if (pr.kind === 'axe') {
              pr.hitIds?.add(e.id);
              pr.damage = overflow;
            } else if (overflow > 0) {
              pr.hitIds?.add(e.id);
              pr.damage = overflow;
            } else {
              this.projectiles.splice(i, 1);
              break;
            }
            for (let k = 0; k < 4; k++) {
              this.particles.push({
                pos: { x: e.pos.x, y: e.pos.y },
                vel: { x: (Math.random() - 0.5) * 80, y: (Math.random() - 0.5) * 80 },
                life: 0.25,
                maxLife: 0.25,
                color: '#ffe14d',
                size: 2,
              });
            }
          }
        }
      } else {
        const rr = this.player.radius + pr.radius;
        if (dist2(pr.pos, this.player.pos) < rr * rr) {
          this.hurtPlayer(pr.damage, false);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private updateCoins(dt: number) {
    const p = this.player;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.life -= dt;
      const d = Math.hypot(c.pos.x - p.pos.x, c.pos.y - p.pos.y);
      if (d < this.stats.magnetRadius || c.magnet) {
        c.magnet = true;
        const a = Math.atan2(p.pos.y - c.pos.y, p.pos.x - c.pos.x);
        const sp = c.magnet ? 160 : 80;
        c.vx = Math.cos(a) * sp;
        c.vy = Math.sin(a) * sp;
      } else {
        c.vx *= 0.92;
        c.vy *= 0.92;
      }
      c.pos.x += c.vx * dt;
      c.pos.y += c.vy * dt;
      if (c.life <= 0) {
        this.coins.splice(i, 1);
        continue;
      }
      if (d < p.radius + 4) {
        const gain = Math.max(1, Math.round(c.value * (1 + this.stats.coinBonus)));
        this.coinsEarned += gain;
        this.coins.splice(i, 1);
      }
    }
  }

  private updatePowerUps(dt: number) {
    const p = this.player;
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.life -= dt;
      if (pu.life <= 0) {
        this.powerUps.splice(i, 1);
        continue;
      }
      if (dist2(pu.pos, p.pos) < 12 * 12) {
        p.invulnUntil = this.time + INVULN_DURATION;
        this.powerUps.splice(i, 1);
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          this.particles.push({
            pos: { x: p.pos.x, y: p.pos.y },
            vel: { x: Math.cos(a) * 70, y: Math.sin(a) * 70 },
            life: 0.4,
            maxLife: 0.4,
            color: '#0affc2',
            size: 2,
          });
        }
      }
    }
  }

  private updateBarrier(dt: number) {
    if (!this.barrierActive) return;
    if (this.barrierShrink > 0) {
      this.barrierShrink -= dt;
      return;
    }
    const target = 130;
    if (this.barrierRadius > target) {
      this.barrierRadius = Math.max(target, this.barrierRadius - 14 * dt);
      this.ringCount = Math.max(1, Math.round((this.barrierRadius - target) / 60) + 1);
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.pos.x += pt.vel.x * dt;
      pt.pos.y += pt.vel.y * dt;
      pt.vel.x *= 0.95;
      pt.vel.y *= 0.95;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const dn = this.damageNumbers[i];
      dn.life -= dt;
      dn.pos.y -= 20 * dt;
      if (dn.life <= 0) this.damageNumbers.splice(i, 1);
    }
  }

  hurtPlayer(amount: number, isBarrier: boolean) {
    const p = this.player;
    if (this.time < p.invulnUntil) return;
    if (p.hurtCooldown > 0 && !isBarrier) return;
    p.hp -= amount;
    if (!isBarrier) {
      p.hurtCooldown = 0.5;
      this.camShake = 4;
    }
    if (p.hp <= 0) {
      p.hp = 0;
      this.over = true;
      this.cbs.onDeath(this.kills, this.time);
    }
  }

  addStatBonuses(b: Partial<Stats>) {
    const before = this.player.maxHp;
    this.stats.maxHpBonus += b.maxHpBonus ?? 0;
    this.stats.speedMul *= b.speedMul ?? 1;
    this.stats.damageMul *= b.damageMul ?? 1;
    this.stats.magnetRadius += b.magnetRadius ?? 0;
    this.stats.coinBonus += b.coinBonus ?? 0;
    this.player.maxHp = PLAYER_MAX_HP + this.stats.maxHpBonus;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + (this.player.maxHp - before));
    this.player.speed = PLAYER_BASE_SPEED * this.stats.speedMul;
  }

  upgradeLaser(kind: 'fireRate' | 'damage') {
    if (kind === 'fireRate') this.laserFireRate = Math.min(3, this.laserFireRate + 1);
    else this.laserDamage = Math.min(LASER_V_LEVELS, this.laserDamage + 1);
  }

  getHud(): HudState {
    return {
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      level: this.level,
      xp: this.xp,
      xpNeeded: this.xpNeeded,
      coins: this.coinsEarned,
      kills: this.kills,
      time: this.time,
      weapon: this.weapon,
      laserFireRate: this.laserFireRate,
      laserDamage: this.laserDamage,
      wave: this.wave,
      bossActive: !!this.boss,
      bossHp: this.bossHp,
      bossMaxHp: this.bossMaxHp,
      barrierActive: this.barrierActive,
      barrierRadius: this.barrierRadius,
      lineAttackActive: this.lineTimer > 0 && this.time >= LINE_ATTACK_AT,
      invulnActive: this.time < this.player.invulnUntil,
      invulnRemaining: Math.max(0, this.player.invulnUntil - this.time),
      ringCount: this.ringCount,
    };
  }

  spendCoins(n: number) {
    if (this.coinsEarned < n) return false;
    this.coinsEarned -= n;
    return true;
  }

  healPlayer(n: number) {
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + n);
  }

  // ================= RENDER =================
  render() {
    const ctx = this.ctx;
    const p = this.player;
    ctx.imageSmoothingEnabled = false;
    // camera centered on player, clamped to world
    const camX = Math.max(
      0,
      Math.min(WORLD_W - VIEW_W, p.pos.x - VIEW_W / 2)
    );
    const camY = Math.max(
      0,
      Math.min(WORLD_H - VIEW_H, p.pos.y - VIEW_H / 2)
    );
    const shakeX = (Math.random() - 0.5) * this.camShake;
    const shakeY = (Math.random() - 0.5) * this.camShake;
    ctx.save();
    ctx.translate(-Math.round(camX + shakeX), -Math.round(camY + shakeY));

    // ground tiles (only visible ones)
    const t0x = Math.floor(camX / TILE);
    const t0y = Math.floor(camY / TILE);
    const tn = Math.ceil(VIEW_W / TILE) + 1;
    const tm = Math.ceil(VIEW_H / TILE) + 1;
    for (let ty = t0y; ty <= t0y + tm; ty++) {
      for (let tx = t0x; tx <= t0x + tn; tx++) {
        drawGroundTile(ctx, tx, ty);
      }
    }

    // obstacles
    for (const o of this.obstacles) {
      if (o.kind === 'rock') drawRock(ctx, o.x, o.y, o.w);
      else if (o.kind === 'tree') drawTree(ctx, o.x, o.y, o.w);
      else drawCrate(ctx, o.x, o.y, o.w);
    }

    // coins
    const sprites = getSprites();
    const coin = sprites.get('coin')!;
    for (const c of this.coins) {
      ctx.drawImage(coin, Math.round(c.pos.x - 4), Math.round(c.pos.y - 4));
    }

    // powerups
    for (const pu of this.powerUps) {
      const bob = Math.sin(this.time * 6) * 2;
      ctx.fillStyle = '#0affc2';
      ctx.fillRect(Math.round(pu.pos.x - 5), Math.round(pu.pos.y - 5 + bob), 10, 10);
      ctx.fillStyle = '#053b30';
      ctx.fillRect(Math.round(pu.pos.x - 2), Math.round(pu.pos.y - 3 + bob), 4, 6);
      ctx.fillRect(Math.round(pu.pos.x - 4), Math.round(pu.pos.y - 1 + bob), 8, 2);
    }

    // enemies
    for (const e of this.enemies) {
      if (e.kind === 'boss') {
        const sp = sprites.get('boss')!;
        ctx.drawImage(
          sp,
          Math.round(e.pos.x - sp.width / 2),
          Math.round(e.pos.y - sp.height / 2)
        );
      } else {
        const sp = sprites.get(this.time < e.flashUntil ? 'grunt1' : 'grunt0')!;
        ctx.drawImage(
          sp,
          Math.round(e.pos.x - sp.width / 2),
          Math.round(e.pos.y - sp.height / 2)
        );
        // small hp bar when damaged
        if (e.hp < e.maxHp) {
          ctx.fillStyle = '#000';
          ctx.fillRect(e.pos.x - 8, e.pos.y - 13, 16, 3);
          ctx.fillStyle = '#ff5a5a';
          ctx.fillRect(e.pos.x - 7, e.pos.y - 12, 14 * (e.hp / e.maxHp), 1);
        }
      }
    }

    // projectiles
    for (const pr of this.projectiles) {
      if (pr.kind === 'laser') {
        const a = Math.atan2(pr.vel.y, pr.vel.x);
        ctx.save();
        ctx.translate(pr.pos.x, pr.pos.y);
        ctx.rotate(a);
        ctx.fillStyle = '#ff5a5a';
        ctx.fillRect(-5, -1, 10, 2);
        ctx.fillStyle = '#ffe14d';
        ctx.fillRect(-2, -1, 4, 1);
        ctx.restore();
      } else if (pr.kind === 'axe') {
        ctx.save();
        ctx.translate(pr.pos.x, pr.pos.y);
        ctx.rotate(this.time * 14);
        ctx.fillStyle = '#7fe0ff';
        ctx.fillRect(-7, -2, 14, 4);
        ctx.fillStyle = '#c9f4ff';
        ctx.fillRect(-2, -6, 4, 12);
        ctx.fillStyle = '#1b5c37';
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      } else {
        const pulse = 3 + Math.sin(this.time * 12 + pr.id) * 1;
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(pr.pos.x, pr.pos.y, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff6d8';
        ctx.beginPath();
        ctx.arc(pr.pos.x, pr.pos.y, pulse * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // player
    const frame = Math.floor(this.time * 6) % 2 === 0 ? 'alien0' : 'alien1';
    const alien = sprites.get(frame)!;
    // shield ring
    if (this.time < p.invulnUntil) {
      ctx.strokeStyle = `rgba(10,255,194,${0.5 + Math.sin(this.time * 10) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, 13, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.drawImage(
      alien,
      Math.round(p.pos.x - alien.width / 2),
      Math.round(p.pos.y - alien.height / 2)
    );

    // barrier ring
    if (this.barrierActive) {
      const cx = WORLD_W / 2;
      const cy = WORLD_H / 2;
      ctx.strokeStyle = 'rgba(224,62,62,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, this.barrierRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,160,47,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, this.barrierRadius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.pos.x), Math.round(pt.pos.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // damage numbers
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    for (const dn of this.damageNumbers) {
      ctx.globalAlpha = Math.max(0, dn.life / 0.6);
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(`${dn.value}`, dn.pos.x, dn.pos.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // offscreen boss arrow
    if (this.boss) {
      const sx = this.boss.pos.x - camX;
      const sy = this.boss.pos.y - camY;
      if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) {
        const a = Math.atan2(this.boss.pos.y - p.pos.y, this.boss.pos.x - p.pos.x);
        const ax = VIEW_W / 2 + Math.cos(a) * (VIEW_W / 2 - 14);
        const ay = VIEW_H / 2 + Math.sin(a) * (VIEW_H / 2 - 14);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(a);
        ctx.fillStyle = '#e03e3e';
        ctx.fillRect(-6, -3, 10, 6);
        ctx.beginPath();
        ctx.moveTo(4, -6);
        ctx.lineTo(10, 0);
        ctx.lineTo(4, 6);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}
