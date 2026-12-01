// Live HUD synchronization: vitals, brass sundial, inventory counts, build drawer, and modals.
import { RECIPES } from './config.js';
import { canAffordRecipe } from './building.js';

export function createHud(callbacks) {
  const els = {
    valHealth: document.getElementById('val-health'),
    barHealth: document.getElementById('bar-health'),
    valHunger: document.getElementById('val-hunger'),
    barHunger: document.getElementById('bar-hunger'),
    valWarmth: document.getElementById('val-warmth'),
    barWarmth: document.getElementById('bar-warmth'),
    valDay: document.getElementById('val-day'),
    valPhase: document.getElementById('val-phase'),
    valWeather: document.getElementById('val-weather'),
    sundialOrb: document.getElementById('sundial-orb'),
    sundialBody: document.getElementById('sundial-body'),
    sundialGlow: document.getElementById('sundial-glow'),
    invWood: document.getElementById('inv-wood'),
    invStone: document.getElementById('inv-stone'),
    invBerries: document.getElementById('inv-berries'),
    invMeat: document.getElementById('inv-meat'),
    invStew: document.getElementById('inv-stew'),
    invWeapon: document.getElementById('inv-weapon'),
    contextHint: document.getElementById('context-hint'),
    btnBuild: document.getElementById('btn-build'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause'),
    btnCloseBuild: document.getElementById('btn-close-build'),
    buildDrawer: document.getElementById('build-drawer'),
    recipeList: document.getElementById('recipe-list'),
    slotBerries: document.getElementById('slot-berries'),
    slotStew: document.getElementById('slot-stew'),
    overlayTitle: document.getElementById('overlay-title'),
    overlayPause: document.getElementById('overlay-pause'),
    overlayGameover: document.getElementById('overlay-gameover'),
    btnStart: document.getElementById('btn-start'),
    btnResume: document.getElementById('btn-resume'),
    btnPauseRestart: document.getElementById('btn-pause-restart'),
    btnRestart: document.getElementById('btn-restart'),
    overDays: document.getElementById('over-days'),
    overCause: document.getElementById('over-cause'),
    overGathered: document.getElementById('over-gathered'),
    overBuilt: document.getElementById('over-built'),
    overSlain: document.getElementById('over-slain'),
  };

  els.btnBuild.addEventListener('click', () => callbacks.onToggleBuild());
  els.btnCloseBuild.addEventListener('click', () => callbacks.onToggleBuild(false));
  els.btnMute.addEventListener('click', () => callbacks.onToggleMute());
  els.btnPause.addEventListener('click', () => callbacks.onTogglePause());
  els.slotBerries.addEventListener('click', () => callbacks.onEatBerries());
  els.slotStew.addEventListener('click', () => callbacks.onUseStew());
  els.btnStart.addEventListener('click', () => callbacks.onStart());
  els.btnResume.addEventListener('click', () => callbacks.onTogglePause());
  els.btnPauseRestart.addEventListener('click', () => callbacks.onRestart());
  els.btnRestart.addEventListener('click', () => callbacks.onRestart());

  const recipeCards = new Map();
  for (const recipe of RECIPES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'recipe-card';
    card.dataset.recipeId = recipe.id;
    card.addEventListener('click', () => callbacks.onSelectRecipe(recipe.id));
    els.recipeList.appendChild(card);
    recipeCards.set(recipe.id, card);
  }

  return {
    sync(state) {
      const { player, atmo, world, buildState, screen, stats, muted } = state;

      const hp = Math.ceil(player.health);
      const hg = Math.ceil(player.hunger);
      const wm = Math.ceil(player.warmth);
      els.valHealth.textContent = `${hp} / ${player.maxHealth}`;
      els.barHealth.style.width = `${Math.max(0, Math.min(100, (player.health / player.maxHealth) * 100))}%`;
      els.valHunger.textContent = `${hg} / ${player.maxHunger}`;
      els.barHunger.style.width = `${Math.max(0, Math.min(100, (player.hunger / player.maxHunger) * 100))}%`;
      els.valWarmth.textContent = `${wm}%`;
      els.barWarmth.style.width = `${Math.max(0, Math.min(100, wm))}%`;
      els.barWarmth.classList.toggle('cold', wm < 40 && !player.nearCampfire);

      els.valDay.textContent = `DAY ${atmo.day}`;
      els.valPhase.textContent = atmo.phase;
      els.valPhase.className = `phase-pill ${atmo.phase === 'NIGHT' ? 'night' : atmo.phase === 'DUSK' ? 'dusk' : ''}`;
      els.valWeather.textContent = atmo.weather;

      const isNight = atmo.phase === 'NIGHT';
      const arcU = isNight
        ? Math.min(1, Math.max(0, (atmo.timeOfDay - 0.7) / 0.3))
        : Math.min(1, Math.max(0, atmo.timeOfDay / 0.7));
      const theta = Math.PI * (1 - arcU);
      const orbX = 56 + Math.cos(theta) * 46;
      const orbY = 50 - Math.sin(theta) * 42;
      els.sundialOrb.setAttribute('transform', `translate(${orbX.toFixed(1)}, ${orbY.toFixed(1)})`);
      els.sundialBody.setAttribute('fill', isNight ? '#cde4ff' : atmo.phase === 'DUSK' ? '#ff8b4a' : '#ffd46b');
      els.sundialGlow.setAttribute('fill', isNight ? 'rgba(146, 198, 255, 0.32)' : 'rgba(255, 204, 92, 0.32)');

      els.invWood.textContent = String(player.inventory.wood ?? 0);
      els.invStone.textContent = String(player.inventory.stone ?? 0);
      els.invBerries.textContent = String(player.inventory.berries ?? 0);
      els.invMeat.textContent = String(player.inventory.meat ?? 0);
      els.invStew.textContent = String(player.inventory.stew ?? 0);
      els.invWeapon.textContent = player.hasSpear ? 'Flint Spear' : 'Stone Axe';

      els.btnBuild.classList.toggle('active', buildState.open);
      els.btnMute.textContent = muted ? 'MUTE' : 'SFX';
      els.buildDrawer.classList.toggle('hidden', !buildState.open || screen !== 'play');

      if (buildState.open) {
        for (const recipe of RECIPES) {
          const card = recipeCards.get(recipe.id);
          const affordable = canAffordRecipe(player.inventory, recipe, world, player);
          const selected = buildState.selectedRecipe?.id === recipe.id;
          const ownedSpear = recipe.id === 'flint_spear' && player.hasSpear;
          card.className = `recipe-card${selected ? ' selected' : ''}${!affordable || ownedSpear ? ' unaffordable' : ''}`;

          const costHtml = Object.entries(recipe.cost)
            .map(([k, v]) => {
              const has = (player.inventory[k] ?? 0) >= v;
              return `<span class="cost-chip${has ? '' : ' missing'}">${v} ${k.toUpperCase()}</span>`;
            })
            .join('');
          const fireBadge = recipe.requiresFire ? `<span class="cost-chip${player.nearCampfire ? '' : ' missing'}">AT FIRE</span>` : '';
          const tag = ownedSpear ? '<span class="cost-chip">EQUIPPED</span>' : costHtml + fireBadge;

          card.innerHTML = `
            <div class="recipe-top">
              <span class="recipe-name">${recipe.name}</span>
              <kbd>${recipe.hotkey}</kbd>
            </div>
            <div class="recipe-costs">${tag}</div>
            <div class="recipe-desc">${recipe.desc}</div>
          `;
        }
      }

      els.contextHint.classList.toggle('hidden', screen !== 'play');
      if (buildState.selectedRecipe) {
        els.contextHint.textContent = `Placing ${buildState.selectedRecipe.name} — Left-Click to build · Right-Click or Esc to cancel`;
      } else if (player.nearCampfire) {
        els.contextHint.textContent = 'Warm by Campfire — [F] Stoke Fire (1 Wood) · [Q] Cook / Eat Stew · [B] Build';
      } else if (atmo.phase === 'DUSK') {
        els.contextHint.textContent = 'Dusk falls! Press [B] to build a Campfire & Palisade before Ash Wolves hunt.';
      } else if (atmo.phase === 'NIGHT') {
        els.contextHint.textContent = 'Deep Night — Stay inside Campfire light or strike predators with Left-Click / Space';
      } else {
        els.contextHint.textContent = 'Left-Click / Space: Gather Wood, Stone, Berries or Fight · [B] Build Menu · [E] Eat';
      }

      els.overlayTitle.classList.toggle('hidden', screen !== 'title');
      els.overlayPause.classList.toggle('hidden', screen !== 'pause');
      els.overlayGameover.classList.toggle('hidden', screen !== 'gameover');

      if (screen === 'gameover') {
        els.overDays.textContent = String(atmo.day);
        els.overCause.textContent = player.causeOfDeath || 'The wilderness prevailed';
        els.overGathered.textContent = String(stats.gathered);
        els.overBuilt.textContent = String(stats.built);
        els.overSlain.textContent = String(stats.slain);
      }
    },
  };
}
