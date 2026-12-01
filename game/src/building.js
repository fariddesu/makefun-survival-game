// Building placement validation, crafting recipes, campfire fuel, cooking, and spike traps.
import { RECIPES, WORLD } from './config.js';
import { distanceToCreek, isNearLitCampfire } from './world.js';
import { spawnBurst, spawnEmber, spawnPopup, spawnRing } from './particles.js';

export function getRecipeById(id) {
  return RECIPES.find((r) => r.id === id) ?? null;
}

export function canAffordRecipe(inventory, recipe, world, player) {
  if (!recipe) return false;
  if (recipe.id === 'flint_spear' && player.hasSpear) return false;
  if (recipe.requiresFire && !isNearLitCampfire(world, player.x, player.y, -70)) return false;
  for (const [item, count] of Object.entries(recipe.cost)) {
    if ((inventory[item] ?? 0) < count) return false;
  }
  return true;
}

export function spendRecipeCost(inventory, recipe) {
  for (const [item, count] of Object.entries(recipe.cost)) {
    inventory[item] = Math.max(0, (inventory[item] ?? 0) - count);
  }
}

export function checkPlacementValid(world, player, recipe, x, y) {
  if (!recipe || recipe.kind !== 'structure') return { valid: false, reason: 'Not a structure' };
  const distToPlayer = Math.hypot(x - player.x, y - player.y);
  if (distToPlayer < player.radius + recipe.radius + 6) return { valid: false, reason: 'Too close' };
  if (distToPlayer > 235) return { valid: false, reason: 'Out of reach' };
  if (x < WORLD.borderPadding || x > world.width - WORLD.borderPadding || y < WORLD.borderPadding || y > world.height - WORLD.borderPadding) {
    return { valid: false, reason: 'Edge of valley' };
  }
  if (distanceToCreek(x, y, world.creek) < recipe.radius + 8) return { valid: false, reason: 'In creek' };

  for (let i = 0; i < world.resources.length; i += 1) {
    const node = world.resources[i];
    if (node.depleted) continue;
    if (Math.hypot(x - node.x, y - node.y) < recipe.radius + node.radius * 0.78) {
      return { valid: false, reason: 'Blocked by terrain' };
    }
  }
  for (let i = 0; i < world.structures.length; i += 1) {
    const st = world.structures[i];
    if (st.hp <= 0) continue;
    if (Math.hypot(x - st.x, y - st.y) < recipe.radius + st.radius + 2) {
      return { valid: false, reason: 'Overlaps structure' };
    }
  }
  return { valid: true, reason: '' };
}

export function placeStructure(world, player, recipe, x, y, particles, rng, audio, stats) {
  if (!canAffordRecipe(player.inventory, recipe, world, player)) return null;
  const check = checkPlacementValid(world, player, recipe, x, y);
  if (!check.valid) return null;

  spendRecipeCost(player.inventory, recipe);
  const structure = {
    id: world.nextId++,
    type: recipe.id,
    name: recipe.name,
    x,
    y,
    radius: recipe.radius,
    hp: recipe.hp,
    maxHp: recipe.hp,
    lightRadius: recipe.lightRadius ?? 0,
    fuel: recipe.fuelMax ?? 0,
    fuelMax: recipe.fuelMax ?? 0,
    fuelDrainPerSec: recipe.fuelDrainPerSec ?? 0,
    damage: recipe.damage ?? 0,
    trapCooldown: 0,
    flickerPhase: rng.range(0, Math.PI * 2),
    hitFlash: 0,
  };
  world.structures.push(structure);
  stats.built += 1;

  spawnBurst(particles, x, y, recipe.id === 'campfire' ? '#ff9e40' : '#d2b48c', 12, rng, { shape: 'chip' });
  spawnRing(particles, x, y, recipe.id === 'campfire' ? 68 : 42, recipe.id === 'campfire' ? '#ffbe63' : '#e6d3ad');
  spawnPopup(particles, x, y - 24, `Built ${recipe.name}`, '#f7dfa4', 1.05);
  audio?.playBuild();
  return structure;
}

export function craftItem(world, player, recipe, particles, rng, audio) {
  if (!canAffordRecipe(player.inventory, recipe, world, player)) return false;
  spendRecipeCost(player.inventory, recipe);

  if (recipe.id === 'flint_spear') {
    player.hasSpear = true;
    spawnRing(particles, player.x, player.y, 56, '#bfe3ef');
    spawnBurst(particles, player.x, player.y, '#d6ebf2', 12, rng, { shape: 'spark' });
    spawnPopup(particles, player.x, player.y - 34, 'Crafted Flint Spear!', '#cdeef7', 1.15);
    audio?.playCraft();
    return true;
  }
  if (recipe.id === 'hearth_stew') {
    player.inventory.stew = (player.inventory.stew ?? 0) + 1;
    spawnBurst(particles, player.x, player.y - 8, '#ffbf66', 10, rng, { shape: 'glow' });
    spawnPopup(particles, player.x, player.y - 34, '+1 Hearth Stew', '#ffd78c', 1.08);
    audio?.playCraft();
    return true;
  }
  return false;
}

export function stokeNearbyCampfire(world, player, particles, rng, audio) {
  if ((player.inventory.wood ?? 0) < 1) {
    spawnPopup(particles, player.x, player.y - 30, 'Need 1 Wood', '#e88b76', 0.92);
    return false;
  }
  let nearest = null;
  let bestD = 120;
  for (let i = 0; i < world.structures.length; i += 1) {
    const st = world.structures[i];
    if (st.type !== 'campfire' || st.hp <= 0) continue;
    const d = Math.hypot(st.x - player.x, st.y - player.y);
    if (d < bestD) {
      bestD = d;
      nearest = st;
    }
  }
  if (!nearest) return false;
  player.inventory.wood -= 1;
  nearest.fuel = Math.min(nearest.fuelMax, nearest.fuel + 42);
  nearest.hp = Math.min(nearest.maxHp, nearest.hp + 25);
  spawnBurst(particles, nearest.x, nearest.y - 4, '#ffae42', 10, rng, { shape: 'glow', gravity: -20 });
  spawnPopup(particles, nearest.x, nearest.y - 26, 'Stoked Fire (+42%)', '#ffd17a', 1);
  audio?.playBuild();
  return true;
}

export function stepStructures(world, dt, particles, rng, audio) {
  for (let i = world.structures.length - 1; i >= 0; i -= 1) {
    const st = world.structures[i];
    if (st.hitFlash > 0) st.hitFlash = Math.max(0, st.hitFlash - dt * 4);
    if (st.hp <= 0) {
      spawnBurst(particles, st.x, st.y, '#8a6b4e', 12, rng, { shape: 'chip' });
      world.structures.splice(i, 1);
      continue;
    }
    if (st.type === 'campfire') {
      st.flickerPhase += dt * 7.2;
      if (st.fuel > 0) {
        st.fuel = Math.max(0, st.fuel - st.fuelDrainPerSec * dt);
        if (rng.chance(dt * 7.5)) {
          spawnEmber(particles, st.x, st.y - 6, rng);
        }
      }
    } else if (st.type === 'spike_trap') {
      if (st.trapCooldown > 0) st.trapCooldown -= dt;
      if (st.trapCooldown <= 0) {
        for (let cIdx = 0; cIdx < world.creatures.length; cIdx += 1) {
          const c = world.creatures[cIdx];
          if (c.hp <= 0) continue;
          if (Math.hypot(c.x - st.x, c.y - st.y) < st.radius + c.radius + 4) {
            c.hp -= st.damage;
            c.hitFlash = 1;
            c.slowTimer = 1.6;
            st.hp -= 16;
            st.trapCooldown = 0.7;
            spawnBurst(particles, c.x, c.y, '#d65242', 8, rng);
            spawnPopup(particles, c.x, c.y - 22, `-${st.damage} Trap`, '#f79c83', 0.95);
            audio?.playHit();
            break;
          }
        }
      }
    }
  }
}
