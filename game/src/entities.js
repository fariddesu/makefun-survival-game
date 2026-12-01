// Player controller, resource harvesting, creature spawning/AI, and melee combat.
import { CREATURE_TYPES, FOOD_EFFECTS, PLAYER_CFG, RESOURCE_TYPES } from './config.js';
import { getCampfireLightRadius, isNearLitCampfire, resolveSolidCollisions } from './world.js';
import { spawnBurst, spawnPopup, spawnRing, spawnSlash } from './particles.js';

export function createPlayer(world) {
  return {
    x: world.centerX,
    y: world.centerY + 18,
    vx: 0,
    vy: 0,
    radius: PLAYER_CFG.radius,
    facing: 0,
    walkCycle: 0,
    health: PLAYER_CFG.maxHealth,
    maxHealth: PLAYER_CFG.maxHealth,
    hunger: PLAYER_CFG.maxHunger,
    maxHunger: PLAYER_CFG.maxHunger,
    warmth: PLAYER_CFG.maxWarmth,
    maxWarmth: PLAYER_CFG.maxWarmth,
    inventory: {
      wood: 4,
      stone: 2,
      berries: 3,
      meat: 0,
      stew: 0,
    },
    hasSpear: false,
    swingTimer: 0,
    swingCooldown: 0,
    swingAngle: 0,
    invulnTimer: 0,
    hitFlash: 0,
    nearCampfire: false,
    alive: true,
    causeOfDeath: '',
  };
}

export function stepPlayer(world, player, input, atmo, dt, particles, rng, audio, stats) {
  if (!player.alive) return;

  let mx = 0;
  let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;

  const mag = Math.hypot(mx, my);
  if (mag > 0) {
    mx /= mag;
    my /= mag;
    player.walkCycle += dt * 10.5;
  }

  const speedScale = player.warmth < 20 ? 0.84 : 1;
  player.vx = mx * PLAYER_CFG.speed * speedScale;
  player.vy = my * PLAYER_CFG.speed * speedScale;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  resolveSolidCollisions(world, player, player.radius);

  if (input.mouseMoved) {
    player.facing = Math.atan2(input.worldMouseY - player.y, input.worldMouseX - player.x);
  } else if (mag > 0) {
    player.facing = Math.atan2(my, mx);
  }

  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.swingCooldown > 0) player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt * 4);

  const hungerMult = mag > 0 ? 1.15 : 0.85;
  player.hunger = Math.max(0, player.hunger - PLAYER_CFG.hungerDrainPerSec * hungerMult * dt);
  if (player.hunger <= 0) {
    player.health -= PLAYER_CFG.starveDamagePerSec * dt;
    if (player.health <= 0) {
      killPlayer(player, 'Starved in the boreal wilds');
      return;
    }
  } else if (player.hunger >= PLAYER_CFG.regenHungerThreshold && player.warmth >= 35 && player.health < player.maxHealth) {
    player.health = Math.min(player.maxHealth, player.health + PLAYER_CFG.regenHealthPerSec * dt);
  }

  const campfire = isNearLitCampfire(world, player.x, player.y, 0);
  player.nearCampfire = Boolean(campfire);
  if (campfire) {
    player.warmth = Math.min(player.maxWarmth, player.warmth + PLAYER_CFG.warmthFireRecoverPerSec * dt);
  } else if (atmo.phase === 'NIGHT' || atmo.weather === 'SNOW') {
    const chill = (atmo.phase === 'NIGHT' ? PLAYER_CFG.warmthNightDrainPerSec : 0.9) * (atmo.weather === 'SNOW' ? 1.35 : 1);
    player.warmth = Math.max(0, player.warmth - chill * dt);
  } else {
    player.warmth = Math.min(player.maxWarmth, player.warmth + PLAYER_CFG.warmthDayRecoverPerSec * dt);
  }

  if (player.warmth <= 0) {
    player.health -= PLAYER_CFG.freezeDamagePerSec * dt;
    if (player.health <= 0) {
      killPlayer(player, 'Claimed by the night frost');
      return;
    }
  }

  for (let i = world.pickups.length - 1; i >= 0; i -= 1) {
    const p = world.pickups[i];
    p.age += dt;
    const d = Math.hypot(player.x - p.x, player.y - p.y);
    if (d < 66) {
      const pull = Math.min(1, dt * 11);
      p.x += (player.x - p.x) * pull;
      p.y += (player.y - p.y) * pull;
    }
    if (d < player.radius + 16) {
      player.inventory[p.item] = (player.inventory[p.item] ?? 0) + p.amount;
      stats.gathered += p.amount;
      spawnPopup(particles, p.x, p.y - 16, `+${p.amount} ${capitalize(p.item)}`, pickupColor(p.item), 0.98);
      audio?.playPickup();
      world.pickups.splice(i, 1);
    }
  }
}

export function performPrimaryAction(world, player, particles, rng, audio, stats, cameraShake) {
  if (!player.alive || player.swingCooldown > 0) return false;

  const reach = player.hasSpear ? PLAYER_CFG.spearReach : PLAYER_CFG.baseReach;
  const damage = player.hasSpear ? PLAYER_CFG.spearDamage : PLAYER_CFG.baseDamage;
  player.swingTimer = PLAYER_CFG.swingDuration;
  player.swingCooldown = PLAYER_CFG.swingCooldown;
  player.swingAngle = player.facing;

  const strikeX = player.x + Math.cos(player.facing) * (reach * 0.62);
  const strikeY = player.y + Math.sin(player.facing) * (reach * 0.62);

  spawnSlash(
    particles,
    player.x,
    player.y,
    player.facing,
    reach * 0.85,
    player.hasSpear ? '#d5f1fa' : '#f7e5be',
    player.hasSpear ? 6 : 4.5,
  );
  audio?.playSwing(player.hasSpear);

  let hitCreature = false;
  for (let i = 0; i < world.creatures.length; i += 1) {
    const c = world.creatures[i];
    if (c.hp <= 0) continue;
    const dist = Math.hypot(c.x - player.x, c.y - player.y);
    if (dist > reach + c.radius) continue;
    const angleDiff = Math.abs(normalizeAngle(Math.atan2(c.y - player.y, c.x - player.x) - player.facing));
    if (angleDiff > 1.05 && dist > 36) continue;

    c.hp -= damage;
    c.hitFlash = 1;
    c.aggroTimer = 9;
    const pushAngle = Math.atan2(c.y - player.y, c.x - player.x);
    c.knockX = Math.cos(pushAngle) * 240;
    c.knockY = Math.sin(pushAngle) * 240;
    hitCreature = true;
    cameraShake(6);
    spawnBurst(particles, c.x, c.y, '#e35d49', 10, rng);
    spawnPopup(particles, c.x, c.y - 26, `-${damage}`, '#ff947d', 1.08);
    audio?.playHit();

    if (c.hp <= 0) {
      stats.slain += 1;
      const spec = CREATURE_TYPES[c.type];
      spawnPickup(world, c.x, c.y, spec.dropItem, spec.dropAmount, rng);
      spawnBurst(particles, c.x, c.y, '#f2d3b1', 14, rng);
      spawnPopup(particles, c.x, c.y - 40, `${spec.name} Slain!`, '#ffe19e', 1.12);
    }
  }
  if (hitCreature) return true;

  let bestNode = null;
  let bestScore = Infinity;
  for (let i = 0; i < world.resources.length; i += 1) {
    const node = world.resources[i];
    if (node.depleted) continue;
    const dist = Math.hypot(node.x - strikeX, node.y - strikeY);
    const pDist = Math.hypot(node.x - player.x, node.y - player.y);
    if (pDist > reach + node.radius + 14) continue;
    if (dist < node.radius + 54 && dist < bestScore) {
      bestScore = dist;
      bestNode = node;
    }
  }

  if (bestNode) {
    harvestResourceNode(world, player, bestNode, particles, rng, audio, stats, cameraShake);
    return true;
  }
  return false;
}

export function harvestResourceNode(world, player, node, particles, rng, audio, stats, cameraShake) {
  const spec = RESOURCE_TYPES[node.kind];
  node.hp -= 1;
  node.shake = 1;
  node.shakeDir = Math.cos(player.facing) >= 0 ? 1 : -1;
  node.hitFlash = 1;
  cameraShake(3.2);

  if (node.kind === 'tree') {
    spawnBurst(particles, node.x, node.y - 12, '#c89b66', 9, rng, { shape: 'chip' });
    spawnBurst(particles, node.x, node.y - 28, '#4f7d57', 7, rng, { shape: 'leaf', gravity: 45 });
    audio?.playChop();
  } else if (node.kind === 'rock') {
    spawnBurst(particles, node.x, node.y - 6, '#cfd6d9', 10, rng, { shape: 'spark', speedMax: 180 });
    spawnBurst(particles, node.x, node.y - 4, '#ffd98e', 5, rng, { shape: 'glow', gravity: 60 });
    audio?.playMine();
  } else {
    spawnBurst(particles, node.x, node.y - 4, '#ee6543', 8, rng, { shape: 'circle', gravity: 85 });
    spawnBurst(particles, node.x, node.y - 8, '#3f734b', 5, rng, { shape: 'leaf', gravity: 40 });
    audio?.playPick();
  }

  player.inventory[spec.yieldItem] = (player.inventory[spec.yieldItem] ?? 0) + spec.hitYield;
  stats.gathered += spec.hitYield;
  spawnPopup(particles, node.x, node.y - 34, `+${spec.hitYield} ${capitalize(spec.yieldItem)}`, pickupColor(spec.yieldItem), 1.05);

  if (node.hp <= 0) {
    node.depleted = true;
    node.regrowTimer = spec.regrowSec;
    const bonus = Math.max(1, spec.yieldAmount - spec.hitYield);
    spawnPickup(world, node.x + rng.range(-12, 12), node.y + rng.range(-8, 12), spec.yieldItem, bonus, rng);
    spawnRing(particles, node.x, node.y, 44, pickupColor(spec.yieldItem));
  }
}

export function eatFood(player, itemKey, particles, rng, audio) {
  if (!player.alive) return false;
  if ((player.inventory[itemKey] ?? 0) <= 0) return false;
  const effect = FOOD_EFFECTS[itemKey];
  if (!effect) return false;

  player.inventory[itemKey] -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + effect.hunger);
  player.health = Math.min(player.maxHealth, player.health + effect.health);
  if (effect.warmth) player.warmth = Math.min(player.maxWarmth, player.warmth + effect.warmth);

  spawnBurst(particles, player.x, player.y - 8, itemKey === 'stew' ? '#ffca6b' : '#f06e50', 9, rng, { gravity: 40 });
  spawnPopup(particles, player.x, player.y - 30, `+${effect.hunger} Hunger`, '#ffe08a', 1.02);
  audio?.playEat();
  return true;
}

export function cookMeatAtCampfire(world, player, particles, rng, audio) {
  if (!player.alive) return false;
  if (!isNearLitCampfire(world, player.x, player.y, -40)) return false;
  if ((player.inventory.meat ?? 0) >= 1) {
    player.inventory.meat -= 1;
    player.inventory.stew = (player.inventory.stew ?? 0) + 1;
    spawnBurst(particles, player.x, player.y - 10, '#ffba59', 10, rng, { shape: 'glow', gravity: -20 });
    spawnPopup(particles, player.x, player.y - 34, 'Roasted +1 Stew', '#ffd784', 1.05);
    audio?.playCraft();
    return true;
  }
  if ((player.inventory.berries ?? 0) >= 2) {
    player.inventory.berries -= 2;
    player.inventory.stew = (player.inventory.stew ?? 0) + 1;
    spawnBurst(particles, player.x, player.y - 10, '#ffba59', 10, rng, { shape: 'glow', gravity: -20 });
    spawnPopup(particles, player.x, player.y - 34, 'Cooked +1 Stew', '#ffd784', 1.05);
    audio?.playCraft();
    return true;
  }
  return false;
}

export function stepResources(world, dt) {
  for (let i = 0; i < world.resources.length; i += 1) {
    const node = world.resources[i];
    if (node.shake > 0) node.shake = Math.max(0, node.shake - dt * 4.2);
    if (node.hitFlash > 0) node.hitFlash = Math.max(0, node.hitFlash - dt * 5);
    if (node.depleted) {
      node.regrowTimer -= dt;
      if (node.regrowTimer <= 0) {
        node.depleted = false;
        node.hp = node.maxHp;
      }
    }
  }
}

export function spawnCreature(world, type, x, y, rng) {
  const spec = CREATURE_TYPES[type];
  const creature = {
    id: world.nextId++,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: spec.radius,
    hp: spec.hp,
    maxHp: spec.hp,
    facing: rng.range(0, Math.PI * 2),
    stride: rng.range(0, Math.PI * 2),
    state: 'prowl',
    stateTimer: rng.range(1.2, 2.8),
    attackCooldown: 0,
    hitFlash: 0,
    slowTimer: 0,
    aggroTimer: 0,
    knockX: 0,
    knockY: 0,
    wanderAngle: rng.range(0, Math.PI * 2),
  };
  world.creatures.push(creature);
  return creature;
}

export function maintainCreatures(world, player, atmo, dt, rng, audio) {
  const isNight = atmo.phase === 'NIGHT';
  const isDusk = atmo.phase === 'DUSK';
  const targetWolves = isNight ? Math.min(7, 3 + atmo.day) : isDusk ? 2 : 1;
  const targetBoars = 3;
  const targetStalkers = isNight && atmo.day >= 2 ? Math.min(3, atmo.day - 1) : 0;

  let wolves = 0;
  let boars = 0;
  let stalkers = 0;
  for (let i = 0; i < world.creatures.length; i += 1) {
    const c = world.creatures[i];
    if (c.type === 'wolf') wolves += 1;
    else if (c.type === 'boar') boars += 1;
    else if (c.type === 'stalker') stalkers += 1;
  }

  const spawnNearRing = (type) => {
    const angle = rng.range(0, Math.PI * 2);
    const dist = rng.range(540, 740);
    const x = Math.max(120, Math.min(world.width - 120, player.x + Math.cos(angle) * dist));
    const y = Math.max(120, Math.min(world.height - 120, player.y + Math.sin(angle) * dist));
    spawnCreature(world, type, x, y, rng);
  };

  if (wolves < targetWolves && rng.chance(dt * (isNight ? 0.9 : 0.25))) spawnNearRing('wolf');
  if (boars < targetBoars && rng.chance(dt * 0.35)) spawnNearRing('boar');
  if (stalkers < targetStalkers && rng.chance(dt * 0.5)) spawnNearRing('stalker');

  if (isDusk && !atmo.duskHowlTriggered) {
    atmo.duskHowlTriggered = true;
    audio?.playWolfHowl();
  }
}

export function stepCreatures(world, player, atmo, dt, particles, rng, audio, cameraShake) {
  for (let i = world.creatures.length - 1; i >= 0; i -= 1) {
    const c = world.creatures[i];
    if (c.hp <= 0) {
      world.creatures.splice(i, 1);
      continue;
    }

    const spec = CREATURE_TYPES[c.type];
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt * 4.5);
    if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);
    if (c.attackCooldown > 0) c.attackCooldown = Math.max(0, c.attackCooldown - dt);
    if (c.aggroTimer > 0) c.aggroTimer = Math.max(0, c.aggroTimer - dt);

    const retreatDaylight = spec.nocturnal && atmo.phase === 'DAY' && c.aggroTimer <= 0;
    const dxP = player.x - c.x;
    const dyP = player.y - c.y;
    const distP = Math.hypot(dxP, dyP) || 1;
    const angleToPlayer = Math.atan2(dyP, dxP);

    let fireRepel = null;
    if (spec.fearsFire) {
      for (let sIdx = 0; sIdx < world.structures.length; sIdx += 1) {
        const st = world.structures[sIdx];
        if (st.type === 'campfire' && st.hp > 0 && st.fuel > 0) {
          const safeR = getCampfireLightRadius(st) * 0.72;
          const dFire = Math.hypot(c.x - st.x, c.y - st.y);
          if (dFire < safeR) {
            fireRepel = { x: st.x, y: st.y, safeR, dFire };
            break;
          }
        }
      }
    }

    const slowFactor = c.slowTimer > 0 ? 0.45 : 1;
    let moveVx = 0;
    let moveVy = 0;

    if (fireRepel) {
      const awayAngle = Math.atan2(c.y - fireRepel.y, c.x - fireRepel.x);
      const tangent = awayAngle + Math.PI * 0.42;
      moveVx = (Math.cos(awayAngle) * 0.72 + Math.cos(tangent) * 0.55) * spec.speed * slowFactor;
      moveVy = (Math.sin(awayAngle) * 0.72 + Math.sin(tangent) * 0.55) * spec.speed * slowFactor;
      c.facing = angleToPlayer;
      c.state = 'flee';
    } else if (retreatDaylight) {
      const away = Math.atan2(c.y - player.y, c.x - player.x);
      moveVx = Math.cos(away) * spec.speed * 0.7;
      moveVy = Math.sin(away) * spec.speed * 0.7;
      c.facing = away;
      c.state = 'prowl';
      if (distP > 920) {
        world.creatures.splice(i, 1);
        continue;
      }
    } else if (player.alive && (distP < spec.detectRange || c.aggroTimer > 0 || (spec.nocturnal && atmo.phase === 'NIGHT' && distP < 680))) {
      if (c.state === 'telegraph') {
        c.stateTimer -= dt;
        c.facing = angleToPlayer;
        if (c.stateTimer <= 0) {
          c.state = 'lunge';
          c.stateTimer = 0.34;
          c.lungeAngle = angleToPlayer;
        }
      } else if (c.state === 'lunge') {
        c.stateTimer -= dt;
        moveVx = Math.cos(c.lungeAngle) * spec.lungeSpeed * slowFactor;
        moveVy = Math.sin(c.lungeAngle) * spec.lungeSpeed * slowFactor;
        c.facing = c.lungeAngle;
        if (c.stateTimer <= 0) {
          c.state = 'prowl';
          c.attackCooldown = 0.85;
        }
      } else {
        c.facing = angleToPlayer;
        if (distP < 135 && c.attackCooldown <= 0) {
          c.state = 'telegraph';
          c.stateTimer = 0.42;
        } else {
          const flank = c.type === 'wolf' ? Math.sin(atmo.elapsed * 1.4 + c.id) * 0.32 : 0;
          moveVx = Math.cos(angleToPlayer + flank) * spec.speed * slowFactor;
          moveVy = Math.sin(angleToPlayer + flank) * spec.speed * slowFactor;
        }
      }
    } else {
      c.stateTimer -= dt;
      if (c.stateTimer <= 0) {
        c.stateTimer = rng.range(1.6, 3.6);
        c.wanderAngle += rng.range(-1.3, 1.3);
      }
      moveVx = Math.cos(c.wanderAngle) * spec.speed * 0.38;
      moveVy = Math.sin(c.wanderAngle) * spec.speed * 0.38;
      c.facing = c.wanderAngle;
      c.state = 'prowl';
    }

    c.x += (moveVx + c.knockX) * dt;
    c.y += (moveVy + c.knockY) * dt;
    c.knockX *= Math.pow(0.04, dt);
    c.knockY *= Math.pow(0.04, dt);
    c.stride += Math.hypot(moveVx, moveVy) * dt * 0.08;

    for (let sIdx = 0; sIdx < world.structures.length; sIdx += 1) {
      const st = world.structures[sIdx];
      if (st.hp <= 0 || st.type === 'spike_trap' || st.type === 'campfire') continue;
      const dWall = Math.hypot(c.x - st.x, c.y - st.y);
      if (dWall < c.radius + st.radius + 5 && c.attackCooldown <= 0 && (c.state === 'lunge' || distP < 320)) {
        st.hp -= Math.round(spec.damage * 0.7);
        st.hitFlash = 1;
        c.attackCooldown = 1.05;
        spawnBurst(particles, st.x, st.y, '#c4a178', 6, rng, { shape: 'chip' });
        audio?.playChop();
      }
    }

    resolveSolidCollisions(world, c, c.radius);

    if (player.alive && player.invulnTimer <= 0) {
      const dNow = Math.hypot(player.x - c.x, player.y - c.y);
      if (dNow < player.radius + c.radius + 4) {
        player.health = Math.max(0, player.health - spec.damage);
        player.invulnTimer = PLAYER_CFG.invulnDuration;
        player.hitFlash = 1;
        c.attackCooldown = 1.1;
        cameraShake(9);
        spawnBurst(particles, player.x, player.y, '#e84c3d', 12, rng);
        spawnPopup(particles, player.x, player.y - 32, `-${spec.damage} HP`, '#ff6e5e', 1.15);
        audio?.playHurt();

        const knock = Math.atan2(player.y - c.y, player.x - c.x);
        player.x += Math.cos(knock) * 18;
        player.y += Math.sin(knock) * 18;
        resolveSolidCollisions(world, player, player.radius);

        if (player.health <= 0) {
          killPlayer(player, `Overwhelmed by ${spec.name}`);
        }
      }
    }
  }
}

function killPlayer(player, cause) {
  player.health = 0;
  player.alive = false;
  player.causeOfDeath = cause;
}

function spawnPickup(world, x, y, item, amount, rng) {
  world.pickups.push({
    id: world.nextId++,
    x,
    y,
    item,
    amount,
    age: rng.range(0, 1.5),
  });
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function pickupColor(item) {
  if (item === 'wood') return '#e8c48e';
  if (item === 'stone') return '#cad5db';
  if (item === 'berries') return '#ff8b70';
  if (item === 'meat') return '#f59c84';
  return '#f7ebd4';
}
