// Main game bootstrap, fixed-timestep loop, camera tracking, and UI/input wiring.
import { TIMING, VIEW, WORLD } from './config.js';
import { createRng } from './random.js';
import { createWorld } from './world.js';
import { createAtmosphere, stepAtmosphere } from './atmosphere.js';
import { createParticleSystem, stepParticles } from './particles.js';
import {
  cookMeatAtCampfire,
  createPlayer,
  eatFood,
  maintainCreatures,
  performPrimaryAction,
  stepCreatures,
  stepPlayer,
  stepResources,
} from './entities.js';
import { craftItem, getRecipeById, placeStructure, stepStructures, stokeNearbyCampfire } from './building.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { stageScreenshot } from './shots.js';

function bootGame() {
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seedParam = Number(params.get('seed'));
  const initialSeed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 1337;

  const canvas = document.getElementById('game-canvas');
  const renderer = createRenderer(canvas);
  const audio = createAudio();

  const game = {
    seed: initialSeed,
    rng: createRng(initialSeed),
    world: null,
    player: null,
    atmo: null,
    particles: null,
    camera: { x: WORLD.width * 0.5, y: WORLD.height * 0.5, shake: 0, shakeX: 0, shakeY: 0 },
    buildState: { open: false, selectedRecipe: null },
    stats: { gathered: 0, built: 0, slain: 0 },
    screen: 'title',
    input: null,
    hud: null,
    get muted() {
      return audio.muted;
    },
    triggerShake(amount) {
      this.camera.shake = Math.min(14, Math.max(this.camera.shake, amount));
    },
    reset(seed = this.seed) {
      this.seed = seed;
      this.rng = createRng(seed);
      this.world = createWorld(this.rng);
      this.player = createPlayer(this.world);
      this.atmo = createAtmosphere(this.rng);
      this.particles = createParticleSystem();
      this.buildState = { open: false, selectedRecipe: null };
      this.stats = { gathered: 0, built: 0, slain: 0 };
      this.camera = { x: this.player.x, y: this.player.y, shake: 0, shakeX: 0, shakeY: 0 };
    },
    toggleBuild(force) {
      if (this.screen !== 'play') return;
      this.buildState.open = typeof force === 'boolean' ? force : !this.buildState.open;
      if (!this.buildState.open) {
        this.buildState.selectedRecipe = null;
      }
    },
    selectRecipe(recipeId) {
      if (this.screen !== 'play') return;
      const recipe = getRecipeById(recipeId);
      if (!recipe) return;
      if (recipe.kind === 'craft') {
        craftItem(this.world, this.player, recipe, this.particles, this.rng, audio);
        return;
      }
      this.buildState.open = true;
      this.buildState.selectedRecipe = this.buildState.selectedRecipe?.id === recipe.id ? null : recipe;
    },
    handlePrimaryAction() {
      if (this.screen !== 'play') return;
      audio.unlock();
      if (this.buildState.selectedRecipe) {
        const placed = placeStructure(
          this.world,
          this.player,
          this.buildState.selectedRecipe,
          this.input.state.worldMouseX,
          this.input.state.worldMouseY,
          this.particles,
          this.rng,
          audio,
          this.stats,
        );
        if (placed && this.buildState.selectedRecipe.id === 'campfire') {
          this.buildState.selectedRecipe = null;
        }
        return;
      }
      performPrimaryAction(
        this.world,
        this.player,
        this.particles,
        this.rng,
        audio,
        this.stats,
        (amt) => this.triggerShake(amt),
      );
    },
    stepSimulation(dt, spawnNewCreatures = true) {
      stepAtmosphere(this.atmo, dt, this.rng, (phase) => {
        if (phase === 'DAWN') audio.playDawnChime();
      });
      stepResources(this.world, dt);
      stepStructures(this.world, dt, this.particles, this.rng, audio);
      stepPlayer(this.world, this.player, this.input.state, this.atmo, dt, this.particles, this.rng, audio, this.stats);
      if (spawnNewCreatures) {
        maintainCreatures(this.world, this.player, this.atmo, dt, this.rng, audio);
      }
      stepCreatures(this.world, this.player, this.atmo, dt, this.particles, this.rng, audio, (amt) => this.triggerShake(amt));
      stepParticles(this.particles, dt);

      if (!this.player.alive && this.screen === 'play') {
        this.screen = 'gameover';
        this.buildState.open = false;
        this.buildState.selectedRecipe = null;
      }

      const lookX = this.input.state.mouseMoved ? (this.input.state.mouseX - VIEW.width * 0.5) * 0.12 : 0;
      const lookY = this.input.state.mouseMoved ? (this.input.state.mouseY - VIEW.height * 0.5) * 0.12 : 0;
      const targetX = Math.max(VIEW.width * 0.5, Math.min(WORLD.width - VIEW.width * 0.5, this.player.x + lookX));
      const targetY = Math.max(VIEW.height * 0.5, Math.min(WORLD.height - VIEW.height * 0.5, this.player.y + lookY));
      const follow = Math.min(1, dt * 6.5);
      this.camera.x += (targetX - this.camera.x) * follow;
      this.camera.y += (targetY - this.camera.y) * follow;

      if (this.camera.shake > 0.1) {
        this.camera.shake = Math.max(0, this.camera.shake - dt * 28);
        this.camera.shakeX = (this.rng.next() - 0.5) * 2 * this.camera.shake;
        this.camera.shakeY = (this.rng.next() - 0.5) * 2 * this.camera.shake;
      } else {
        this.camera.shake = 0;
        this.camera.shakeX = 0;
        this.camera.shakeY = 0;
      }
      this.input.updateWorldMouse(this.camera);
    },
  };

  game.input = createInput(canvas, {
    onPrimaryClick: () => game.handlePrimaryAction(),
    onSecondaryClick: () => {
      game.buildState.selectedRecipe = null;
    },
    onKeyPress: (code) => {
      if (game.screen === 'title' && (code === 'Enter' || code === 'Space')) {
        audio.unlock();
        game.screen = 'play';
        return;
      }
      if (game.screen === 'gameover' && (code === 'KeyR' || code === 'Enter')) {
        game.reset(game.seed + 1);
        game.screen = 'play';
        return;
      }
      if (code === 'KeyP') {
        if (game.screen === 'play') game.screen = 'pause';
        else if (game.screen === 'pause') game.screen = 'play';
        return;
      }
      if (code === 'KeyM') {
        audio.toggleMute();
        return;
      }
      if (game.screen !== 'play') return;

      if (code === 'Space') game.handlePrimaryAction();
      else if (code === 'KeyB' || code === 'Tab') game.toggleBuild();
      else if (code === 'Escape') {
        if (game.buildState.selectedRecipe) game.buildState.selectedRecipe = null;
        else if (game.buildState.open) game.toggleBuild(false);
      } else if (code === 'KeyE') {
        eatFood(game.player, 'berries', game.particles, game.rng, audio);
      } else if (code === 'KeyQ') {
        if ((game.player.inventory.stew ?? 0) > 0 && game.player.hunger < 92) {
          eatFood(game.player, 'stew', game.particles, game.rng, audio);
        } else if (!cookMeatAtCampfire(game.world, game.player, game.particles, game.rng, audio)) {
          eatFood(game.player, 'stew', game.particles, game.rng, audio);
        }
      } else if (code === 'KeyF') {
        stokeNearbyCampfire(game.world, game.player, game.particles, game.rng, audio);
      } else if (code === 'Digit1') game.selectRecipe('campfire');
      else if (code === 'Digit2') game.selectRecipe('wood_wall');
      else if (code === 'Digit3') game.selectRecipe('stone_wall');
      else if (code === 'Digit4') game.selectRecipe('spike_trap');
      else if (code === 'Digit5') game.selectRecipe('flint_spear');
      else if (code === 'Digit6') game.selectRecipe('hearth_stew');
    },
  });

  game.hud = createHud({
    onToggleBuild: (force) => game.toggleBuild(force),
    onToggleMute: () => audio.toggleMute(),
    onTogglePause: () => {
      if (game.screen === 'play') game.screen = 'pause';
      else if (game.screen === 'pause') game.screen = 'play';
    },
    onSelectRecipe: (id) => game.selectRecipe(id),
    onEatBerries: () => eatFood(game.player, 'berries', game.particles, game.rng, audio),
    onUseStew: () => {
      if ((game.player.inventory.stew ?? 0) > 0 && game.player.hunger < 92) {
        eatFood(game.player, 'stew', game.particles, game.rng, audio);
      } else if (!cookMeatAtCampfire(game.world, game.player, game.particles, game.rng, audio)) {
        eatFood(game.player, 'stew', game.particles, game.rng, audio);
      }
    },
    onStart: () => {
      audio.unlock();
      game.screen = 'play';
    },
    onRestart: () => {
      audio.unlock();
      game.reset(game.seed + 1);
      game.screen = 'play';
    },
  });

  game.reset(initialSeed);

  if (shotName) {
    stageScreenshot(shotName, game);
    renderer.render({
      world: game.world,
      player: game.player,
      atmo: game.atmo,
      particles: game.particles,
      camera: game.camera,
      buildState: game.buildState,
      input: game.input.state,
    });
    game.hud.sync(game);
    window.__EMBERVALE_READY = true;
    return;
  }

  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    if (game.screen === 'play') {
      accumulator += dt;
      while (accumulator >= TIMING.fixedStep) {
        if (game.input.state.mouseDown && !game.buildState.selectedRecipe) {
          game.handlePrimaryAction();
        }
        game.stepSimulation(TIMING.fixedStep, true);
        accumulator -= TIMING.fixedStep;
      }
    } else if (game.screen === 'title') {
      stepAtmosphere(game.atmo, dt * 0.25, game.rng);
    }

    renderer.render({
      world: game.world,
      player: game.player,
      atmo: game.atmo,
      particles: game.particles,
      camera: game.camera,
      buildState: game.buildState,
      input: game.input.state,
    });
    game.hud.sync(game);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootGame();
