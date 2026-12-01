// World-space particles, floating combat/harvest text, slash arcs, and ground impact rings.

export function createParticleSystem() {
  return {
    particles: [],
    popups: [],
    slashes: [],
    rings: [],
  };
}

export function spawnBurst(system, x, y, color, count, rng, options = {}) {
  const speedMin = options.speedMin ?? 45;
  const speedMax = options.speedMax ?? 150;
  const sizeMin = options.sizeMin ?? 2.5;
  const sizeMax = options.sizeMax ?? 5.8;
  const lifeMin = options.lifeMin ?? 0.3;
  const lifeMax = options.lifeMax ?? 0.68;
  const shape = options.shape ?? 'circle';
  const gravity = options.gravity ?? 120;

  for (let i = 0; i < count; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(speedMin, speedMax);
    const maxLife = rng.range(lifeMin, lifeMax);
    system.particles.push({
      x: x + rng.range(-6, 6),
      y: y + rng.range(-6, 6),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (options.lift ?? 26),
      size: rng.range(sizeMin, sizeMax),
      color,
      life: maxLife,
      maxLife,
      gravity,
      shape,
      rot: rng.range(0, Math.PI * 2),
      vrot: rng.range(-7, 7),
    });
  }
}

export function spawnEmber(system, x, y, rng) {
  const maxLife = rng.range(0.65, 1.35);
  system.particles.push({
    x: x + rng.range(-10, 10),
    y: y + rng.range(-6, 6),
    vx: rng.range(-14, 14),
    vy: rng.range(-54, -22),
    size: rng.range(1.8, 3.8),
    color: rng.chance(0.45) ? '#fff1a8' : '#ff8a2e',
    life: maxLife,
    maxLife,
    gravity: -8,
    shape: 'glow',
    rot: 0,
    vrot: 0,
  });
}

export function spawnPopup(system, x, y, text, color = '#f7ebd4', scale = 1) {
  system.popups.push({
    x,
    y,
    vy: -44,
    text,
    color,
    scale,
    life: 1.05,
    maxLife: 1.05,
  });
}

export function spawnSlash(system, x, y, angle, radius, color = '#f8e6c1', width = 5) {
  system.slashes.push({
    x,
    y,
    angle,
    radius,
    color,
    width,
    life: 0.22,
    maxLife: 0.22,
  });
}

export function spawnRing(system, x, y, maxRadius, color = '#f5d28c') {
  system.rings.push({
    x,
    y,
    radius: 8,
    maxRadius,
    color,
    life: 0.34,
    maxLife: 0.34,
  });
}

export function stepParticles(system, dt) {
  for (let i = system.particles.length - 1; i >= 0; i -= 1) {
    const p = system.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      system.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.rot += p.vrot * dt;
  }

  for (let i = system.popups.length - 1; i >= 0; i -= 1) {
    const pop = system.popups[i];
    pop.life -= dt;
    if (pop.life <= 0) {
      system.popups.splice(i, 1);
      continue;
    }
    pop.y += pop.vy * dt;
    pop.vy *= 0.94;
  }

  for (let i = system.slashes.length - 1; i >= 0; i -= 1) {
    system.slashes[i].life -= dt;
    if (system.slashes[i].life <= 0) system.slashes.splice(i, 1);
  }

  for (let i = system.rings.length - 1; i >= 0; i -= 1) {
    const r = system.rings[i];
    r.life -= dt;
    if (r.life <= 0) {
      system.rings.splice(i, 1);
      continue;
    }
    const u = 1 - r.life / r.maxLife;
    r.radius = 8 + (r.maxRadius - 8) * u;
  }
}
