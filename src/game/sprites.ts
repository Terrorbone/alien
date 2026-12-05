// Procedural pixel-art sprites, drawn on offscreen canvases once and blitted.
import { TILE } from './constants';

const cache = new Map<string, HTMLCanvasElement>();

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// rows: array of strings, one char per pixel; key maps char->color, '.' or ' ' = transparent
function fromPattern(
  key: string,
  rows: string[],
  palette: Record<string, string>
): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  void key;
  return c;
}

const ALIEN_PALETTE = {
  g: '#6ee76e',
  d: '#2fae4f',
  k: '#0d3320',
  e: '#0affc2',
  w: '#eafff2',
  m: '#1b5c37',
};

function alienFrame(legsSpread: boolean, armsUp: boolean): HTMLCanvasElement {
  return fromPattern(
    'alien',
    [
      '....ggggg...',
      '...ggggggg..',
      '..ggggggggg.',
      '..gkeewkeeg.',
      '..gkeewkeeg.',
      '..ggggggggg.',
      '..ggdmmmdgg.',
      '...ggggggg..',
      armsUp ? '.w.ggggggg.w' : '..wgggggggw.',
      armsUp ? '.w.ggggggg.w' : '..wgggggggw.',
      '....ddgdd...',
      legsSpread ? '...dd..dd...' : '....d..d....',
    ],
    ALIEN_PALETTE
  );
}

const GRUNT_PALETTE = {
  p: '#c05aff',
  d: '#7a2fa0',
  k: '#2b0b3a',
  e: '#ffe14d',
  w: '#ffffff',
};

function gruntFrame(): HTMLCanvasElement {
  return fromPattern(
    'grunt',
    [
      '...pppp...',
      '..pppppp..',
      '.pppppppp.',
      '.pkeppkep.',
      '.pkeppkep.',
      '.pppppppp.',
      '.pppddppp.',
      '..pppppp..',
      '.d.pppp.d.',
      '.d..dd..d.',
    ],
    GRUNT_PALETTE
  );
}

const BOSS_PALETTE = {
  r: '#e03e3e',
  d: '#8a1f1f',
  k: '#2a0505',
  e: '#ffe14d',
  h: '#ffa02f',
  w: '#ffffff',
};

function bossSprite(): HTMLCanvasElement {
  return fromPattern(
    'boss',
    [
      '....rrrrrr....',
      '...rrrrrrrr...',
      '..rrhrrrrhrr..',
      '.rrrrrrrrrrrr.',
      '.rrkeerreekrr.',
      '.rrrrrrrrrrrr.',
      'rrrrrddddrrrrr',
      'rrrrddddddrrrr',
      '.rrrrddddrrrr.',
      '.hrrrrrrrrrrh.',
      'h..rr....rr..h',
      'h...r....r...h',
    ],
    BOSS_PALETTE
  );
}

const COIN_SPRITE = fromPattern(
  'coin',
  [
    '..yyyy..',
    '.yooooy.',
    'yoyyoyoy',
    'yoy..ooy',
    'yoyyoyoy',
    '.yooooy.',
    '..yyyy..',
  ],
  { y: '#ffd166', o: '#ffb020' }
);

export function getSprites() {
  if (cache.size === 0) {
    cache.set('alien0', alienFrame(false, false));
    cache.set('alien1', alienFrame(true, true));
    cache.set('grunt0', gruntFrame());
    cache.set('grunt1', gruntFrame());
    cache.set('boss', bossSprite());
    cache.set('coin', COIN_SPRITE);
  }
  return cache;
}

// Draw a tile-based ground pattern directly (cheap, no sprite cache needed)
export function drawGroundTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number
) {
  const px = tx * TILE;
  const py = ty * TILE;
  const v = (Math.sin(tx * 127.1 + ty * 311.7) + 1) / 2;
  const base = v > 0.8 ? '#2c4a32' : v > 0.55 ? '#294731' : '#26422d';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // darker grid edges for a tiled pixel look
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(px, py + TILE - 2, TILE, 2);
  ctx.fillRect(px + TILE - 2, py, 2, TILE);
  // scattered "grass" specks
  if (v > 0.9) {
    ctx.fillStyle = '#3a6b41';
    ctx.fillRect(px + 4, py + 6, 2, 2);
    ctx.fillRect(px + 14, py + 16, 2, 2);
  } else if (v < 0.08) {
    // small rock
    ctx.fillStyle = '#5b6b5e';
    ctx.fillRect(px + 8, py + 12, 4, 3);
    ctx.fillStyle = '#43523f';
    ctx.fillRect(px + 9, py + 14, 3, 2);
  }
}

// Static obstacle sprites (simple pixel shapes, drawn inline each frame)
export function drawRock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#4a5548';
  ctx.fillRect(x, y + 2, s, s - 4);
  ctx.fillStyle = '#5f6d5c';
  ctx.fillRect(x + 2, y, s - 4, s - 2);
  ctx.fillStyle = '#39443a';
  ctx.fillRect(x + 2, y + s - 5, s - 6, 3);
}

export function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#4a3524';
  ctx.fillRect(x + s / 2 - 3, y + s - 8, 6, 8);
  ctx.fillStyle = '#1f4d2a';
  ctx.fillRect(x + 3, y + 4, s - 6, s - 10);
  ctx.fillStyle = '#2f6b38';
  ctx.fillRect(x + 6, y, s - 12, s - 6);
  ctx.fillStyle = '#163820';
  ctx.fillRect(x + 8, y + s - 14, s - 16, 4);
}

export function drawCrate(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#7a5a30';
  ctx.fillRect(x, y, s, s);
  ctx.fillStyle = '#5c431f';
  ctx.fillRect(x, y, s, 3);
  ctx.fillRect(x, y + s - 3, s, 3);
  ctx.fillRect(x, y, 3, s);
  ctx.fillRect(x + s - 3, y, 3, s);
  ctx.strokeStyle = '#8f6c3d';
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 3);
  ctx.lineTo(x + s - 3, y + s - 3);
  ctx.moveTo(x + s - 3, y + 3);
  ctx.lineTo(x + 3, y + s - 3);
  ctx.stroke();
}
