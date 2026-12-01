// Deterministic screenshot staging (?shot=day|build|night|gameover&seed=1).
// Drives the real simulation, harvesting, building, lighting, and creature AI to reproducible moments.
import { VIEW } from './config.js';
import { setAtmosphereState } from './atmosphere.js';
import { getRecipeById, placeStructure } from './building.js';
import { harvestResourceNode, performPrimaryAction, spawnCreature } from './entities.js';
import { spawnEmber } from './particles.js';

function clearTransientEffects(particles) {
  particles.particles.length = 0;
  particles.popups.length = 0;
  particles.rings.length = 0;
  particles.slashes.length = 0;
}

export function stageScreenshot(shotName, game) {
  game.reset(game.seed);
  game.screen = 'play';
  const { world, player, atmo, particles, rng, stats } = game;

  for (let i = 0; i < 20; i += 1) game.stepSimulation(1 / 60, false);

  if (shotName === 'day') {
    setAtmosphereState(atmo, 2, 0.34, 'CLEAR');
    player.inventory = { wood: 11, stone: 6, berries: 7, meat: 1, stew: 1 };
    player.health = 92;
    player.hunger = 78;
    player.warmth = 96;

    // Build a tight, fortified camp directly across the central hearth disc (mid-right of frame)
    const helper = { ...player, inventory: { wood: 99, stone: 99 }, radius: 17 };
    const fire = placeStructure(world, { ...helper, x: world.centerX - 80, y: world.centerY - 8 }, getRecipeById('campfire'), world.centerX + 8, world.centerY - 8, particles, rng, null, stats);
    if (fire) fire.fuel = 90;
    placeStructure(world, { ...helper, x: world.centerX - 110, y: world.centerY - 72 }, getRecipeById('stone_wall'), world.centerX - 30, world.centerY - 68, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 40, y: world.centerY - 120 }, getRecipeById('wood_wall'), world.centerX + 26, world.centerY - 68, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX + 10, y: world.centerY - 38 }, getRecipeById('wood_wall'), world.centerX + 78, world.centerY - 36, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX + 10, y: world.centerY + 22 }, getRecipeById('wood_wall'), world.centerX + 80, world.centerY + 20, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 30, y: world.centerY + 60 }, getRecipeById('wood_wall'), world.centerX + 34, world.centerY + 58, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 105, y: world.centerY + 58 }, getRecipeById('stone_wall'), world.centerX - 24, world.centerY + 56, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX + 60, y: world.centerY - 4 }, getRecipeById('spike_trap'), world.centerX + 134, world.centerY - 4, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 135, y: world.centerY - 14 }, getRecipeById('spike_trap'), world.centerX - 66, world.centerY - 14, particles, rng, null, stats);
    clearTransientEffects(particles);
    for (let e = 0; e < 14; e += 1) spawnEmber(particles, world.centerX + 8, world.centerY - 16, rng);

    // Stage player mid-chop inside the dense western pine/berry/flint pocket right beside camp
    const targetTree = world.resources.find((n) => n.kind === 'tree' && !n.depleted && n.x < world.centerX - 180 && n.y > world.centerY + 40 && Math.hypot(n.x - world.centerX, n.y - world.centerY) < 280) ?? world.resources[0];
    player.x = targetTree.x + 54;
    player.y = targetTree.y - 14;
    player.facing = Math.atan2(targetTree.y - player.y, targetTree.x - player.x);

    // Bramble Boar prowling cleanly at the eastern clearing rim as an unmistakable threat hint
    const boar = spawnCreature(world, 'boar', world.centerX + 368, world.centerY + 34, rng);
    boar.facing = Math.PI - 0.12;

    // Trigger real primary swing + harvest so swing arc, wood chips, pine leaves, tree shake, and +1 Wood appear
    performPrimaryAction(world, player, particles, rng, null, stats, () => {});
    for (let i = 0; i < 6; i += 1) game.stepSimulation(1 / 60, false);
    targetTree.shake = 0.88;

    game.camera.x = world.centerX - 62;
    game.camera.y = world.centerY - 4;
    return;
  }

  if (shotName === 'build') {
    setAtmosphereState(atmo, 2, 0.62, 'MIST');
    player.x = world.centerX - 78;
    player.y = world.centerY + 18;
    player.facing = -0.18;
    player.health = 86;
    player.hunger = 68;
    player.warmth = 84;
    player.inventory = { wood: 9, stone: 5, berries: 6, meat: 1, stew: 1 };

    const helper = { ...player, inventory: { wood: 99, stone: 99 }, radius: 17 };
    placeStructure(world, { ...helper, x: world.centerX - 220, y: world.centerY - 70 }, getRecipeById('wood_wall'), world.centerX - 155, world.centerY - 64, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 220, y: world.centerY - 8 }, getRecipeById('wood_wall'), world.centerX - 168, world.centerY - 6, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 220, y: world.centerY + 56 }, getRecipeById('stone_wall'), world.centerX - 152, world.centerY + 54, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 100, y: world.centerY + 140 }, getRecipeById('spike_trap'), world.centerX - 88, world.centerY + 104, particles, rng, null, stats);
    clearTransientEffects(particles);

    const wolf = spawnCreature(world, 'wolf', world.centerX - 245, world.centerY + 95, rng);
    wolf.facing = Math.atan2(player.y - wolf.y, player.x - wolf.x);

    game.buildState.open = true;
    game.buildState.selectedRecipe = getRecipeById('campfire');
    game.camera.x = world.centerX + 36;
    game.camera.y = world.centerY + 4;

    const targetWorldX = world.centerX + 34;
    const targetWorldY = world.centerY - 8;
    game.input.state.mouseMoved = true;
    game.input.state.mouseX = targetWorldX - (game.camera.x - VIEW.width * 0.5);
    game.input.state.mouseY = targetWorldY - (game.camera.y - VIEW.height * 0.5);
    game.input.updateWorldMouse(game.camera);

    for (let i = 0; i < 6; i += 1) game.stepSimulation(1 / 60, false);
    game.camera.x = world.centerX + 36;
    game.camera.y = world.centerY + 4;
    game.input.state.mouseX = targetWorldX - (game.camera.x - VIEW.width * 0.5);
    game.input.state.mouseY = targetWorldY - (game.camera.y - VIEW.height * 0.5);
    game.input.updateWorldMouse(game.camera);
    return;
  }

  if (shotName === 'night') {
    setAtmosphereState(atmo, 3, 0.84, 'SNOW');
    player.x = world.centerX + 52;
    player.y = world.centerY + 6;
    player.hasSpear = true;
    player.health = 74;
    player.hunger = 61;
    player.warmth = 92;
    player.inventory = { wood: 7, stone: 4, berries: 5, meat: 2, stew: 2 };

    const helper = { ...player, inventory: { wood: 99, stone: 99 }, radius: 17 };
    const fire = placeStructure(world, { ...helper, x: world.centerX - 110, y: world.centerY + 12 }, getRecipeById('campfire'), world.centerX - 24, world.centerY + 14, particles, rng, null, stats);
    if (fire) fire.fuel = 92;
    placeStructure(world, { ...helper, x: world.centerX - 200, y: world.centerY - 60 }, getRecipeById('wood_wall'), world.centerX - 106, world.centerY - 54, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 200, y: world.centerY + 10 }, getRecipeById('stone_wall'), world.centerX - 118, world.centerY + 8, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX - 200, y: world.centerY + 75 }, getRecipeById('wood_wall'), world.centerX - 102, world.centerY + 72, particles, rng, null, stats);
    placeStructure(world, { ...helper, x: world.centerX + 80, y: world.centerY + 135 }, getRecipeById('spike_trap'), world.centerX + 96, world.centerY + 86, particles, rng, null, stats);
    clearTransientEffects(particles);

    for (let e = 0; e < 20; e += 1) spawnEmber(particles, world.centerX - 24, world.centerY + 6, rng);

    const wolfA = spawnCreature(world, 'wolf', world.centerX + 144, world.centerY + 2, rng);
    wolfA.facing = Math.atan2(player.y - wolfA.y, player.x - wolfA.x);
    wolfA.state = 'telegraph';
    wolfA.stateTimer = 0.35;

    const wolfB = spawnCreature(world, 'wolf', world.centerX + 188, world.centerY + 138, rng);
    wolfB.facing = Math.atan2(player.y - wolfB.y, player.x - wolfB.x);

    const stalker = spawnCreature(world, 'stalker', world.centerX - 215, world.centerY - 122, rng);
    stalker.facing = Math.atan2(player.y - stalker.y, player.x - stalker.x);

    spawnCreature(world, 'wolf', world.centerX + 670, world.centerY - 140, rng);

    player.facing = Math.atan2(wolfA.y - player.y, wolfA.x - player.x);
    performPrimaryAction(world, player, particles, rng, null, stats, () => {});
    for (let i = 0; i < 4; i += 1) game.stepSimulation(1 / 60, false);

    game.camera.x = world.centerX + 24;
    game.camera.y = world.centerY + 8;
    return;
  }

  if (shotName === 'gameover') {
    setAtmosphereState(atmo, 4, 0.86, 'SNOW');
    player.x = world.centerX + 20;
    player.y = world.centerY + 15;
    player.health = 0;
    player.hunger = 24;
    player.warmth = 19;
    player.alive = false;
    player.causeOfDeath = 'Overwhelmed by Ash Wolf on Night 4';
    player.inventory = { wood: 3, stone: 2, berries: 1, meat: 2, stew: 0 };
    player.hasSpear = true;
    stats.gathered = 94;
    stats.built = 11;
    stats.slain = 8;

    const helper = { ...player, inventory: { wood: 99, stone: 99 }, radius: 17 };
    const fire = placeStructure(world, { ...helper, x: world.centerX - 180, y: world.centerY }, getRecipeById('campfire'), world.centerX - 315, world.centerY + 60, particles, rng, null, { built: 0 });
    if (fire) fire.fuel = 28;
    placeStructure(world, { ...helper, x: world.centerX - 360, y: world.centerY - 30 }, getRecipeById('wood_wall'), world.centerX - 378, world.centerY + 12, particles, rng, null, { built: 0 });
    placeStructure(world, { ...helper, x: world.centerX - 360, y: world.centerY + 90 }, getRecipeById('stone_wall'), world.centerX - 368, world.centerY + 102, particles, rng, null, { built: 0 });
    clearTransientEffects(particles);
    for (let e = 0; e < 12; e += 1) spawnEmber(particles, world.centerX - 315, world.centerY + 52, rng);

    const wolf = spawnCreature(world, 'wolf', world.centerX + 345, world.centerY - 40, rng);
    wolf.facing = Math.atan2(player.y - wolf.y, player.x - wolf.x);
    const stalker = spawnCreature(world, 'stalker', world.centerX + 360, world.centerY + 115, rng);
    stalker.facing = Math.atan2(player.y - stalker.y, player.x - stalker.x);

    game.camera.x = world.centerX;
    game.camera.y = world.centerY;
    game.screen = 'gameover';
  }
}
