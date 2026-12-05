# Project memory

## Product intent & audience

- "Xeno Survivor": interactive top-down retro pixel-art survival game prototype; player is an alien fighting waves in an open field.
- Target: casual browser players who like Vampire-Survivors-style arcade loops (short runs, escalating difficulty).
- Core loop: pre-run weapon choice → WASD movement + auto/aimed attacks → coin drops → stat/perk upgrades → line-charge at 1 min → boss + shrinking barrier at 2 min → map completion grants permanent powers.

## Brand personality & voice

- Retro arcade energy; Dutch-language UI copy and player-facing responses (title "Xeno Survivor").
- Playful sci-fi naming: Phaser Laser, Holo Hatchet, Orb Swarm, Overlord boss.

## Visual design & UX direction

- Aesthetic: retro pixel art, sprites drawn programmatically on canvas (animated pixel-alien, rock/tree/crate obstacles, scrolling camera).
- Structure: canvas game host + React HUD overlays (stats above playfield), weapon-select screen, level-up perk screen (3 random choices), coin shop every ~25s (medkits, max HP, damage, speed, weapon upgrades).
- Interactions: WASD movement; coin magnet pickup; temp invincibility power-up drop (~5s).
- Keep HUD/overlays as React components; game logic in engine modules (types/constants, sprite renderer, engine, UI layer, App wiring).

## Decisions, constraints & rationale

- Stack: Vite + React, JSX + Tailwind + lucide-react; modules imported via `@/` alias (per `.bolt/prompt`).
- Persistence: Supabase table stores permanent bonuses (HP, speed, coin yield, start shield), total kills, maps completed, best survival time.
- Weapons (choose one pre-run):
  - Phaser Laser: fire-rate + damage upgrades; final upgrade fires V-shaped trio shot.
  - Holo Hatchet: thrown boomerang that returns.
  - Orb Swarm: six orbs; from level 4 they auto-seek enemies.
- Difficulty tuning (user-driven):
  - Enemy speed previously too high, now fine. Base enemy speed ~24–34 with slower growth; line-attack boost +45%; Overlord speed 26; enemies capped at 85% of player speed.
  - HP tuning: enemies start at 1-hit kill; HP scales gradually after ~30s, tankier after a few minutes; boss unchanged.
- **Pierce / overkill damage (user request):** projectiles with damage exceeding a target's remaining HP carry the surplus damage to the next enemy hit (laser and hatchet both; laser example: 25 dmg vs 10 HP → 15 carries over). Orb Swarm keeps its fixed 80%-of-max-HP rule but also carries excess to the next target. Boss barely affected; makes early minute crowd-clearing much stronger.
- Orb Swarm orbs deal fixed 80% of enemy max HP, independent of upgrades — shop's Plasma Charge damage upgrade affects laser/hatchet only (flagged to user).
- Map completion rewards permanent powers; upgrade choice screens show random options.

## Open questions & assumptions

- Should Orb Swarm damage scale with damage upgrades (e.g. percentage + flat bonus)? Awaiting user input.
- Overkill/pierce may make early waves too easy now that projectiles plow through groups — watch for rebalance requests (spawn rates, boss HP, shop prices unverified).
- Whether UI copy should be Dutch or English long-term is unconfirmed.