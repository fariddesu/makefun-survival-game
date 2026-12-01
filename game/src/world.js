// Deterministic boreal terrain generator: meadow clearing, creek, pines, flint, berry thickets.
import { RESOURCE_TYPES, WORLD } from './config.js';
import { valueNoise2D } from './random.js';

export function createWorld(rng) {
  const cx = WORLD.width * 0.5;
  const cy = WORLD.height * 0.5;

  const patches = generateGroundPatches(rng, cx, cy);
  const creek = generateCreekPath(rng, cx, cy);
  const resources = generateResources(rng, cx, cy, creek);
  const flora = generateGroundFlora(rng, cx, cy, creek);

  return {
    width: WORLD.width,
    height: WORLD.height,
    centerX: cx,
    centerY: cy,
    patches,
    creek,
    resources,
    flora,
    structures: [],
    creatures: [],
    pickups: [],
    nextId: 1,
  };
}

function generateGroundPatches(rng, cx, cy) {
  const patches = [];
  patches.push({ x: cx, y: cy, rx: 195, ry: 155, rot: -0.15, kind: 'glade' });

  for (let i = 0; i < 64; i += 1) {
    const x = rng.range(120, WORLD.width - 120);
    const y = rng.range(120, WORLD.height - 120);
    const n = valueNoise2D(x * 0.003, y * 0.003, 19);
    const kind = n > 0.62 ? 'moss' : n < 0.34 ? 'pinefloor' : 'loam';
    patches.push({
      x,
      y,
      rx: rng.range(75, 210),
      ry: rng.range(55, 150),
      rot: rng.range(0, Math.PI),
      kind,
    });
  }
  return patches;
}

function generateCreekPath(rng, cx, cy) {
  const pts = [];
  const startY = cy - 460;
  for (let i = 0; i <= 14; i += 1) {
    const u = i / 14;
    const x = 140 + u * (WORLD.width - 280);
    const wave = Math.sin(u * Math.PI * 2.2 + 0.6) * 165 + Math.cos(u * Math.PI * 4.5) * 45;
    const y = Math.max(160, Math.min(WORLD.height - 180, startY + wave + (u > 0.55 ? (u - 0.55) * 420 : 0)));
    pts.push({ x, y, width: rng.range(34, 48) });
  }
  return pts;
}

export function distanceToCreek(x, y, creek) {
  let minD = Infinity;
  for (let i = 0; i < creek.length - 1; i += 1) {
    const a = creek[i];
    const b = creek[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / lenSq));
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const d = Math.hypot(x - px, y - py) - a.width * 0.5;
    if (d < minD) minD = d;
  }
  return minD;
}

function generateResources(rng, cx, cy, creek) {
  const nodes = [];
  let nextId = 1;

  const tryPlace = (kind, x, y, minSpacing) => {
    if (x < WORLD.borderPadding || x > WORLD.width - WORLD.borderPadding) return false;
    if (y < WORLD.borderPadding || y > WORLD.height - WORLD.borderPadding) return false;
    if (distanceToCreek(x, y, creek) < 28) return false;
    for (let i = 0; i < nodes.length; i += 1) {
      const other = nodes[i];
      if (Math.hypot(x - other.x, y - other.y) < minSpacing + other.radius) return false;
    }
    const spec = RESOURCE_TYPES[kind];
    nodes.push({
      id: nextId++,
      kind,
      x,
      y,
      radius: spec.radius,
      hp: spec.hp,
      maxHp: spec.hp,
      depleted: false,
      regrowTimer: 0,
      shake: 0,
      shakeDir: 0,
      hitFlash: 0,
      scale: rng.range(0.88, 1.18),
      variant: rng.int(0, 3),
      swayPhase: rng.range(0, Math.PI * 2),
      berries: kind === 'bush' ? rng.int(5, 8) : 0,
    });
    return true;
  };

  const starterRing = [
    { kind: 'tree', angle: -2.4, dist: 195 },
    { kind: 'tree', angle: -1.7, dist: 235 },
    { kind: 'tree', angle: -0.55, dist: 188 },
    { kind: 'tree', angle: 0.48, dist: 220 },
    { kind: 'tree', angle: 2.1, dist: 215 },
    { kind: 'tree', angle: 2.8, dist: 245 },
    { kind: 'rock', angle: 1.15, dist: 210 },
    { kind: 'rock', angle: -0.98, dist: 250 },
    { kind: 'rock', angle: 2.55, dist: 295 },
    { kind: 'bush', angle: -2.95, dist: 175 },
    { kind: 'bush', angle: 0.12, dist: 168 },
    { kind: 'bush', angle: 1.68, dist: 185 },
  ];

  for (const s of starterRing) {
    tryPlace(s.kind, cx + Math.cos(s.angle) * s.dist, cy + Math.sin(s.angle) * s.dist, 36);
  }

  const quotas = [
    { kind: 'tree', target: 155, spacing: 46, tries: 680 },
    { kind: 'rock', target: 54, spacing: 42, tries: 340 },
    { kind: 'bush', target: 68, spacing: 36, tries: 360 },
  ];

  for (const q of quotas) {
    let placed = 0;
    for (let attempt = 0; attempt < q.tries && placed < q.target; attempt += 1) {
      const x = rng.range(WORLD.borderPadding, WORLD.width - WORLD.borderPadding);
      const y = rng.range(WORLD.borderPadding, WORLD.height - WORLD.borderPadding);
      const dCenter = Math.hypot(x - cx, y - cy);
      if (dCenter < WORLD.clearingRadius - 20) continue;

      const groveNoise = valueNoise2D(x * 0.0045, y * 0.0045, q.kind === 'tree' ? 7 : q.kind === 'rock' ? 31 : 53);
      if (q.kind === 'tree' && groveNoise < 0.32 && rng.chance(0.75)) continue;
      if (q.kind === 'rock' && groveNoise < 0.48 && rng.chance(0.7)) continue;

      if (tryPlace(q.kind, x, y, q.spacing)) placed += 1;
    }
  }

  return nodes;
}

function generateGroundFlora(rng, cx, cy, creek) {
  const items = [];
  for (let i = 0; i < 240; i += 1) {
    const x = rng.range(60, WORLD.width - 60);
    const y = rng.range(60, WORLD.height - 60);
    if (distanceToCreek(x, y, creek) < 8) continue;
    const nearClearing = Math.hypot(x - cx, y - cy) < 280;
    const kind = rng.chance(0.56) ? 'grass' : rng.chance(0.5) ? 'flower' : nearClearing ? 'pebble' : 'mushroom';
    items.push({
      x,
      y,
      kind,
      scale: rng.range(0.75, 1.35),
      colorIdx: rng.int(0, 2),
      rot: rng.range(-0.4, 0.4),
    });
  }
  return items;
}

export function resolveSolidCollisions(world, entity, radius) {
  entity.x = Math.max(WORLD.borderPadding * 0.5, Math.min(world.width - WORLD.borderPadding * 0.5, entity.x));
  entity.y = Math.max(WORLD.borderPadding * 0.5, Math.min(world.height - WORLD.borderPadding * 0.5, entity.y));

  for (let i = 0; i < world.resources.length; i += 1) {
    const node = world.resources[i];
    if (node.depleted) continue;
    const solidR = node.kind === 'bush' ? node.radius * 0.55 : node.radius * 0.72;
    pushOutOfCircle(entity, radius, node.x, node.y, solidR);
  }

  for (let i = 0; i < world.structures.length; i += 1) {
    const st = world.structures[i];
    if (st.hp <= 0 || st.type === 'spike_trap') continue;
    const solidR = st.type === 'campfire' ? st.radius * 0.62 : st.radius * 0.92;
    pushOutOfCircle(entity, radius, st.x, st.y, solidR);
  }
}

function pushOutOfCircle(entity, rA, bx, by, rB) {
  const dx = entity.x - bx;
  const dy = entity.y - by;
  const minDist = rA + rB;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return;
  const dist = Math.sqrt(distSq) || 0.001;
  const push = minDist - dist;
  entity.x += (dx / dist) * push;
  entity.y += (dy / dist) * push;
}

export function isNearLitCampfire(world, x, y, extraMargin = 0) {
  for (let i = 0; i < world.structures.length; i += 1) {
    const st = world.structures[i];
    if (st.type === 'campfire' && st.hp > 0 && st.fuel > 0) {
      const r = getCampfireLightRadius(st) + extraMargin;
      if (Math.hypot(x - st.x, y - st.y) <= r) return st;
    }
  }
  return null;
}

export function getCampfireLightRadius(campfire) {
  const ratio = Math.max(0.28, Math.min(1, campfire.fuel / campfire.fuelMax));
  return campfire.lightRadius * (0.58 + 0.42 * ratio);
}
