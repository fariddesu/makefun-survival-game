// Layered 2D canvas renderer: painted boreal terrain, illustrated flora/creatures/structures,
// offscreen day-night lighting with campfire cutouts, weather, build ghost, and danger indicators.
import { PALETTE, VIEW } from './config.js';
import { getCampfireLightRadius } from './world.js';
import { checkPlacementValid } from './building.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lightCtx = lightCanvas.getContext('2d');

  return {
    canvas,
    ctx,
    lightCanvas,
    lightCtx,
    render(state) {
      drawFrame(ctx, lightCanvas, lightCtx, state);
    },
  };
}

function drawFrame(ctx, lightCanvas, lightCtx, state) {
  const { world, player, atmo, particles, camera, buildState, input } = state;
  const vw = VIEW.width;
  const vh = VIEW.height;

  ctx.save();
  ctx.clearRect(0, 0, vw, vh);

  const camX = camera.x + camera.shakeX;
  const camY = camera.y + camera.shakeY;
  const viewLeft = camX - vw * 0.5;
  const viewTop = camY - vh * 0.5;

  ctx.save();
  ctx.translate(-viewLeft, -viewTop);
  drawTerrain(ctx, world, atmo, viewLeft, viewTop, vw, vh);
  drawPickups(ctx, world.pickups, atmo.elapsed);

  const drawables = [];
  const margin = 120;
  for (let i = 0; i < world.resources.length; i += 1) {
    const node = world.resources[i];
    if (node.x < viewLeft - margin || node.x > viewLeft + vw + margin || node.y < viewTop - margin || node.y > viewTop + vh + margin) continue;
    drawables.push({ y: node.y, kind: 'resource', obj: node });
  }
  for (let i = 0; i < world.structures.length; i += 1) {
    const st = world.structures[i];
    if (st.hp <= 0) continue;
    drawables.push({ y: st.type === 'spike_trap' ? st.y - 40 : st.y, kind: 'structure', obj: st });
  }
  for (let i = 0; i < world.creatures.length; i += 1) {
    const c = world.creatures[i];
    if (c.hp <= 0) continue;
    drawables.push({ y: c.y, kind: 'creature', obj: c });
  }
  drawables.push({ y: player.y, kind: 'player', obj: player });
  drawables.sort((a, b) => a.y - b.y);

  const sunShiftX = Math.cos(atmo.timeOfDay * Math.PI * 2 - 0.8) * 14;
  const sunShiftY = 6 + Math.abs(Math.sin(atmo.timeOfDay * Math.PI)) * 6;

  if (buildState.selectedRecipe && buildState.selectedRecipe.kind === 'structure' && player.alive) {
    drawBuildGhost(ctx, world, player, buildState.selectedRecipe, input.worldMouseX, input.worldMouseY, atmo.elapsed);
  }

  for (let i = 0; i < drawables.length; i += 1) {
    const item = drawables[i];
    if (item.kind === 'resource') drawResource(ctx, item.obj, atmo.elapsed, sunShiftX, sunShiftY);
    else if (item.kind === 'structure') drawStructure(ctx, item.obj, atmo.elapsed, sunShiftX, sunShiftY);
    else if (item.kind === 'creature') drawCreature(ctx, item.obj, atmo.elapsed);
    else if (item.kind === 'player') drawPlayer(ctx, item.obj, atmo.elapsed);
  }

  drawRingsAndSlashes(ctx, particles);
  drawParticles(ctx, particles.particles);
  ctx.restore();

  drawAtmosphereLighting(ctx, lightCanvas, lightCtx, world, player, atmo, viewLeft, viewTop, vw, vh);

  ctx.save();
  ctx.translate(-viewLeft, -viewTop);
  drawNightCreatureHighlights(ctx, world.creatures, atmo);
  drawPopups(ctx, particles.popups);
  ctx.restore();

  drawWeatherOverlay(ctx, atmo, vw, vh);
  drawScreenVignette(ctx, player, atmo, vw, vh);

  if (player.alive) {
    drawOffscreenThreatIndicators(ctx, world.creatures, player, viewLeft, viewTop, vw, vh, atmo.elapsed);
  }

  ctx.restore();
}

function drawTerrain(ctx, world, atmo, viewLeft, viewTop, vw, vh) {
  ctx.fillStyle = PALETTE.meadowBase;
  ctx.fillRect(viewLeft - 20, viewTop - 20, vw + 40, vh + 40);

  for (let i = 0; i < world.patches.length; i += 1) {
    const p = world.patches[i];
    if (p.x + p.rx < viewLeft - 60 || p.x - p.rx > viewLeft + vw + 60 || p.y + p.ry < viewTop - 60 || p.y - p.ry > viewTop + vh + 60) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === 'glade') {
      ctx.fillStyle = 'rgba(148, 134, 94, 0.36)';
    } else if (p.kind === 'moss') {
      ctx.fillStyle = 'rgba(118, 148, 88, 0.24)';
    } else if (p.kind === 'pinefloor') {
      ctx.fillStyle = 'rgba(48, 66, 44, 0.28)';
    } else {
      ctx.fillStyle = 'rgba(116, 104, 72, 0.20)';
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.ellipse(p.rx * 0.35, p.ry * 0.22, p.rx * 0.62, p.ry * 0.58, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const gladeGrad = ctx.createRadialGradient(world.centerX, world.centerY, 18, world.centerX, world.centerY, 175);
  gladeGrad.addColorStop(0, 'rgba(154, 136, 94, 0.34)');
  gladeGrad.addColorStop(0.65, 'rgba(130, 122, 84, 0.16)');
  gladeGrad.addColorStop(1, 'rgba(130, 122, 84, 0)');
  ctx.fillStyle = gladeGrad;
  ctx.beginPath();
  ctx.arc(world.centerX, world.centerY, 175, 0, Math.PI * 2);
  ctx.fill();

  if (world.creek.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(72, 74, 54, 0.85)';
    ctx.lineWidth = 72;
    traceCreek(ctx, world.creek);
    ctx.stroke();
    ctx.strokeStyle = '#537b80';
    ctx.lineWidth = 54;
    traceCreek(ctx, world.creek);
    ctx.stroke();
    ctx.strokeStyle = '#3b616b';
    ctx.lineWidth = 34;
    traceCreek(ctx, world.creek);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(176, 214, 218, 0.32)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < world.creek.length - 1; i += 1) {
      const a = world.creek[i];
      const b = world.creek[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let r = 0; r < 3; r += 1) {
        const u = ((r * 0.33 + atmo.elapsed * 0.08 + i * 0.17) % 0.82) + 0.08;
        const side = r === 1 ? -11 : r === 2 ? 12 : 2;
        const rx = a.x + dx * u + nx * side;
        const ry = a.y + dy * u + ny * side;
        ctx.beginPath();
        ctx.moveTo(rx - (dx / len) * 14, ry - (dy / len) * 14);
        ctx.quadraticCurveTo(rx + nx * 3, ry + ny * 3, rx + (dx / len) * 14, ry + (dy / len) * 14);
        ctx.stroke();
      }
      ctx.fillStyle = '#757d7c';
      ctx.beginPath();
      ctx.ellipse(a.x + nx * 32, a.y + ny * 32, 7, 4.5, 0.4, 0, Math.PI * 2);
      ctx.ellipse(a.x - nx * 30, a.y - ny * 30, 5.5, 4, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const flowerColors = ['#e8d48c', '#e68c6e', '#d6e3f0'];
  for (let i = 0; i < world.flora.length; i += 1) {
    const f = world.flora[i];
    if (f.x < viewLeft - 24 || f.x > viewLeft + vw + 24 || f.y < viewTop - 24 || f.y > viewTop + vh + 24) continue;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.scale, f.scale);
    if (f.kind === 'grass') {
      const sway = Math.sin(atmo.elapsed * 2 + f.x * 0.02) * 1.6;
      ctx.strokeStyle = '#3b5437';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-6 + sway, -8);
      ctx.moveTo(0, 1);
      ctx.lineTo(1 + sway, -10);
      ctx.moveTo(4, 0);
      ctx.lineTo(6 + sway, -7);
      ctx.stroke();
    } else if (f.kind === 'flower') {
      ctx.fillStyle = '#395736';
      ctx.beginPath();
      ctx.ellipse(0, 2, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flowerColors[f.colorIdx];
      ctx.beginPath();
      ctx.arc(-2, -1, 2.3, 0, Math.PI * 2);
      ctx.arc(2.4, -2, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'pebble') {
      ctx.fillStyle = '#6c7375';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 3, f.rot, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#dec9a4';
      ctx.fillRect(-1.5, -2, 3, 5);
      ctx.fillStyle = '#b85037';
      ctx.beginPath();
      ctx.arc(0, -3, 4.5, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.strokeStyle = 'rgba(26, 40, 28, 0.55)';
  ctx.lineWidth = 16;
  ctx.strokeRect(20, 20, world.width - 40, world.height - 40);
}

function traceCreek(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

function drawResource(ctx, node, elapsed, sunX, sunY) {
  ctx.save();
  const shakeOffset = node.shake > 0 ? Math.sin(node.shake * 38) * 6 * node.shake * (node.shakeDir || 1) : 0;
  ctx.translate(node.x, node.y);

  if (node.depleted) {
    if (node.kind === 'tree') {
      ctx.fillStyle = 'rgba(18, 28, 20, 0.3)';
      ctx.beginPath();
      ctx.ellipse(2, 4, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5a3e2b';
      ctx.fillRect(-8, -4, 16, 8);
      ctx.fillStyle = '#cfa97a';
      ctx.beginPath();
      ctx.ellipse(0, -4, 8, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = '#585f63';
      ctx.beginPath();
      ctx.ellipse(-5, 2, 6, 4, 0.2, 0, Math.PI * 2);
      ctx.ellipse(6, 3, 5, 3, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#365236';
      ctx.beginPath();
      ctx.ellipse(0, 1, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.scale(node.scale, node.scale);

  if (node.kind === 'tree') {
    const sway = Math.sin(elapsed * 1.5 + node.swayPhase) * 2.2 + shakeOffset;
    ctx.fillStyle = 'rgba(17, 29, 20, 0.36)';
    ctx.beginPath();
    ctx.ellipse(sunX * 0.9, sunY + 4, 30, 14, 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.bark;
    ctx.beginPath();
    ctx.moveTo(-7, 6);
    ctx.lineTo(-5 + shakeOffset * 0.25, -18);
    ctx.lineTo(5 + shakeOffset * 0.25, -18);
    ctx.lineTo(8, 6);
    ctx.closePath();
    ctx.fill();

    const tiers = [
      { y: -12, r: 30, col: PALETTE.pineDark },
      { y: -28, r: 24, col: PALETTE.pineMid },
      { y: -43, r: 16, col: PALETTE.pineLight },
    ];
    for (let t = 0; t < tiers.length; t += 1) {
      const tier = tiers[t];
      const ox = sway * (0.45 + t * 0.35);
      ctx.fillStyle = node.hitFlash > 0.25 ? '#91b088' : tier.col;
      ctx.beginPath();
      ctx.moveTo(ox, tier.y - tier.r * 1.08);
      ctx.lineTo(ox + tier.r, tier.y + tier.r * 0.42);
      ctx.lineTo(ox + tier.r * 0.45, tier.y + tier.r * 0.25);
      ctx.lineTo(ox, tier.y + tier.r * 0.52);
      ctx.lineTo(ox - tier.r * 0.45, tier.y + tier.r * 0.25);
      ctx.lineTo(ox - tier.r, tier.y + tier.r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(16, 29, 20, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = 'rgba(196, 224, 156, 0.14)';
      ctx.beginPath();
      ctx.moveTo(ox, tier.y - tier.r * 1.05);
      ctx.lineTo(ox + tier.r * 0.85, tier.y + tier.r * 0.35);
      ctx.lineTo(ox + tier.r * 0.1, tier.y + tier.r * 0.18);
      ctx.closePath();
      ctx.fill();
    }
  } else if (node.kind === 'rock') {
    ctx.translate(shakeOffset * 0.6, 0);
    ctx.fillStyle = 'rgba(17, 25, 22, 0.34)';
    ctx.beginPath();
    ctx.ellipse(sunX * 0.6, sunY + 4, 27, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = node.hitFlash > 0.25 ? '#d9e0e3' : PALETTE.stoneDark;
    ctx.beginPath();
    ctx.moveTo(-24, 6);
    ctx.lineTo(-20, -14);
    ctx.lineTo(-4, -22);
    ctx.lineTo(16, -16);
    ctx.lineTo(24, 2);
    ctx.lineTo(14, 12);
    ctx.lineTo(-14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2b3033';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = node.hitFlash > 0.25 ? '#eef3f5' : PALETTE.stoneMid;
    ctx.beginPath();
    ctx.moveTo(-19, -12);
    ctx.lineTo(-4, -21);
    ctx.lineTo(14, -15);
    ctx.lineTo(6, -1);
    ctx.lineTo(-12, 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.stoneLight;
    ctx.beginPath();
    ctx.moveTo(-4, -20);
    ctx.lineTo(11, -14);
    ctx.lineTo(4, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(92, 125, 76, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-9, -11, 7, 3.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.translate(shakeOffset * 0.7, 0);
    ctx.fillStyle = 'rgba(18, 30, 20, 0.32)';
    ctx.beginPath();
    ctx.ellipse(sunX * 0.4, sunY + 3, 21, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    const puffs = [
      { x: -10, y: 0, r: 12, col: '#264a30' },
      { x: 10, y: 1, r: 12, col: '#264a30' },
      { x: 0, y: -7, r: 14, col: PALETTE.berryLeaf },
      { x: -5, y: -4, r: 10, col: '#3b6b45' },
    ];
    for (const pf of puffs) {
      ctx.fillStyle = node.hitFlash > 0.25 ? '#6ea672' : pf.col;
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const berrySpots = [
      [-8, -6], [6, -9], [11, -1], [-2, 2], [4, 3], [-12, 2], [0, -12],
    ];
    const shown = Math.max(2, Math.ceil((node.hp / node.maxHp) * berrySpots.length));
    for (let b = 0; b < shown; b += 1) {
      const [bx, by] = berrySpots[b];
      ctx.fillStyle = PALETTE.berryGlow;
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd1a6';
      ctx.beginPath();
      ctx.arc(bx - 1, by - 1, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (node.hp < node.maxHp) {
    const bw = 34;
    const ratio = Math.max(0, node.hp / node.maxHp);
    ctx.fillStyle = 'rgba(20, 16, 12, 0.72)';
    ctx.fillRect(-bw * 0.5, 16, bw, 5);
    ctx.fillStyle = '#e8c47a';
    ctx.fillRect(-bw * 0.5 + 1, 17, (bw - 2) * ratio, 3);
  }
  ctx.restore();
}

function drawStructure(ctx, st, elapsed, sunX, sunY) {
  ctx.save();
  ctx.translate(st.x, st.y);

  if (st.type === 'campfire') {
    const lit = st.fuel > 0;
    const flick = Math.sin(st.flickerPhase) * 0.14 + Math.cos(st.flickerPhase * 1.9) * 0.08;
    if (lit) {
      const glowR = 54 + flick * 18;
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, glowR);
      g.addColorStop(0, 'rgba(255, 176, 66, 0.42)');
      g.addColorStop(0.55, 'rgba(232, 102, 34, 0.16)');
      g.addColorStop(1, 'rgba(232, 102, 34, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#697075' : '#858d91';
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 18, Math.sin(a) * 14, 6.5, 4.8, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d3133';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.strokeStyle = '#4e3120';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, -7);
    ctx.lineTo(13, 7);
    ctx.moveTo(13, -7);
    ctx.lineTo(-13, 7);
    ctx.stroke();

    if (lit) {
      const h = (22 + flick * 8) * (0.65 + 0.35 * (st.fuel / st.fuelMax));
      ctx.fillStyle = PALETTE.emberOuter;
      ctx.beginPath();
      ctx.moveTo(-11, 2);
      ctx.quadraticCurveTo(-13, -h * 0.55, Math.sin(st.flickerPhase) * 3, -h);
      ctx.quadraticCurveTo(13, -h * 0.55, 11, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.emberMid;
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.quadraticCurveTo(-8, -h * 0.45, Math.cos(st.flickerPhase * 1.4) * 2, -h * 0.78);
      ctx.quadraticCurveTo(8, -h * 0.45, 7, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.emberCore;
      ctx.beginPath();
      ctx.arc(0, -3, 4.8 + flick * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    const fuelRatio = st.fuel / st.fuelMax;
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.55)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    ctx.strokeStyle = fuelRatio > 0.3 ? '#ffba52' : '#eb5a42';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, Math.PI * 0.2, Math.PI * (0.2 + 0.6 * fuelRatio));
    ctx.stroke();
  } else if (st.type === 'wood_wall') {
    ctx.fillStyle = 'rgba(18, 25, 18, 0.36)';
    ctx.beginPath();
    ctx.ellipse(sunX * 0.5, sunY + 5, 25, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const xs = [-13, 0, 13];
    for (let i = 0; i < xs.length; i += 1) {
      const lx = xs[i];
      ctx.fillStyle = st.hitFlash > 0.2 ? '#e8cfa6' : i === 1 ? '#8a5d3b' : '#734b2e';
      ctx.beginPath();
      ctx.moveTo(lx - 6, 10);
      ctx.lineTo(lx - 6, -15);
      ctx.lineTo(lx, -23);
      ctx.lineTo(lx + 6, -15);
      ctx.lineTo(lx + 6, 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#362113';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = '#5c3b23';
    ctx.fillRect(-20, -6, 40, 7);
    ctx.strokeStyle = '#c8aa78';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-13, -7);
    ctx.lineTo(-13, 2);
    ctx.moveTo(13, -7);
    ctx.lineTo(13, 2);
    ctx.stroke();
  } else if (st.type === 'stone_wall') {
    ctx.fillStyle = 'rgba(15, 20, 22, 0.4)';
    ctx.beginPath();
    ctx.ellipse(sunX * 0.5, sunY + 6, 27, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = st.hitFlash > 0.2 ? '#dce4e8' : '#6f777d';
    ctx.beginPath();
    ctx.roundRect(-22, -16, 44, 28, 6);
    ctx.fill();
    ctx.strokeStyle = '#2d3236';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#9aa3a8';
    ctx.fillRect(-18, -13, 16, 8);
    ctx.fillRect(2, -13, 16, 8);
    ctx.fillStyle = '#585f66';
    ctx.fillRect(-19, -2, 11, 10);
    ctx.fillRect(-5, -2, 14, 10);
    ctx.fillRect(11, -2, 8, 10);
  } else if (st.type === 'spike_trap') {
    ctx.fillStyle = 'rgba(20, 22, 16, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#634329';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.lineTo(14, 10);
    ctx.moveTo(14, -10);
    ctx.lineTo(-14, 10);
    ctx.stroke();

    const spikes = [[-9, -6], [9, -6], [-9, 6], [9, 6], [0, 0]];
    for (const [sx, sy] of spikes) {
      ctx.fillStyle = '#bcc6cc';
      ctx.beginPath();
      ctx.moveTo(sx - 3.5, sy + 2);
      ctx.lineTo(sx, sy - 9);
      ctx.lineTo(sx + 3.5, sy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#333b40';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  if (st.hp < st.maxHp) {
    const bw = 38;
    ctx.fillStyle = 'rgba(18, 14, 10, 0.78)';
    ctx.fillRect(-bw * 0.5, -31, bw, 5);
    ctx.fillStyle = '#8ec97c';
    ctx.fillRect(-bw * 0.5 + 1, -30, (bw - 2) * (st.hp / st.maxHp), 3);
  }
  ctx.restore();
}

function drawPlayer(ctx, player, elapsed) {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.scale(1.32, 1.32);

  const bob = Math.hypot(player.vx, player.vy) > 5 ? Math.sin(player.walkCycle) * 2.2 : Math.sin(elapsed * 2.5) * 0.7;

  ctx.fillStyle = 'rgba(12, 18, 14, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 17, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  const swingProgress = player.swingTimer > 0 ? 1 - player.swingTimer / 0.24 : 0;
  const swingSweep = player.swingTimer > 0 ? Math.sin(swingProgress * Math.PI) * 0.72 - 0.32 : 0;
  const toolAngle = (player.swingTimer > 0 ? player.swingAngle : player.facing) + swingSweep;

  ctx.save();
  ctx.translate(0, -3 + bob);
  ctx.rotate(toolAngle);
  if (player.hasSpear) {
    ctx.strokeStyle = '#8c5e34';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(35, 4);
    ctx.stroke();
    ctx.fillStyle = '#e0f6ff';
    ctx.beginPath();
    ctx.moveTo(33, -1);
    ctx.lineTo(49, 4);
    ctx.lineTo(33, 9);
    ctx.lineTo(37, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2d4854';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#8c5e34';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(2, 5);
    ctx.lineTo(27, 5);
    ctx.stroke();
    ctx.fillStyle = '#d8e1e6';
    ctx.beginPath();
    ctx.moveTo(19, 4);
    ctx.lineTo(27, -6);
    ctx.lineTo(32, 5);
    ctx.lineTo(24, 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2e363b';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();

  const backX = -Math.cos(player.facing) * 8;
  const backY = -Math.sin(player.facing) * 5 - 3 + bob;
  ctx.fillStyle = '#6e4222';
  ctx.beginPath();
  ctx.roundRect(backX - 7, backY - 7, 14, 14, 4);
  ctx.fill();
  ctx.strokeStyle = '#2c190c';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = player.hitFlash > 0.25 ? '#ffd1c7' : '#a83c2a';
  ctx.beginPath();
  ctx.ellipse(0, -1 + bob, 14.5, 13.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38130d';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = '#f2dfc0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -3 + bob, 10.5, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.fillStyle = '#f5cb6e';
  ctx.beginPath();
  ctx.arc(Math.cos(player.facing) * 6, -2 + bob + Math.sin(player.facing) * 4, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c44b35';
  ctx.beginPath();
  ctx.arc(0, -10 + bob, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38130d';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const lookX = Math.cos(player.facing) * 4.5;
  const lookY = Math.sin(player.facing) * 3.5;
  ctx.fillStyle = '#f7d8b5';
  ctx.beginPath();
  ctx.arc(lookX, -9.5 + bob + lookY * 0.5, 5.4, 0, Math.PI * 2);
  ctx.fill();

  const lampX = Math.cos(player.facing - 1.2) * 12;
  const lampY = Math.sin(player.facing - 1.2) * 9 - 1 + bob;
  ctx.fillStyle = 'rgba(255, 198, 92, 0.4)';
  ctx.beginPath();
  ctx.arc(lampX, lampY, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe28a';
  ctx.beginPath();
  ctx.arc(lampX, lampY, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCreature(ctx, c, elapsed) {
  ctx.save();
  ctx.translate(c.x, c.y);

  if (c.state === 'telegraph') {
    const pulse = 0.55 + 0.35 * Math.sin(elapsed * 26);
    ctx.strokeStyle = `rgba(255, 104, 78, ${pulse})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, c.radius * 1.35 + 12, c.facing - 0.65, c.facing + 0.65);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(10, 14, 16, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 13, c.radius * 1.4, c.radius * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(1.36, 1.36);
  ctx.rotate(c.facing);
  const gallop = Math.sin(c.stride * 2.2) * 3;

  if (c.type === 'wolf') {
    ctx.fillStyle = '#293038';
    ctx.beginPath();
    ctx.ellipse(-9 + gallop * 0.5, -8, 5, 2.6, 0.4, 0, Math.PI * 2);
    ctx.ellipse(-9 - gallop * 0.5, 8, 5, 2.6, -0.4, 0, Math.PI * 2);
    ctx.ellipse(8 - gallop * 0.5, -8, 5, 2.6, -0.3, 0, Math.PI * 2);
    ctx.ellipse(8 + gallop * 0.5, 8, 5, 2.6, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.hitFlash > 0.2 ? '#ffaba0' : '#4a5461';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-27, gallop * 1.3, -32, -4);
    ctx.lineTo(-22, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#14181d';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = c.hitFlash > 0.2 ? '#ffaba0' : '#3d4754';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14181d';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = c.hitFlash > 0.2 ? '#ffd9d1' : '#9aa6b5';
    ctx.beginPath();
    ctx.ellipse(8, 0, 7.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.hitFlash > 0.2 ? '#ffaba0' : '#2f3844';
    ctx.beginPath();
    ctx.moveTo(9, -6.5);
    ctx.lineTo(26, -2.5);
    ctx.lineTo(26, 2.5);
    ctx.lineTo(9, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#14181d';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, -6);
    ctx.lineTo(4, -14);
    ctx.lineTo(14, -7);
    ctx.moveTo(8, 6);
    ctx.lineTo(4, 14);
    ctx.lineTo(14, 7);
    ctx.fill();

    ctx.fillStyle = '#ffbe38';
    ctx.beginPath();
    ctx.arc(16, -3.2, 2.4, 0, Math.PI * 2);
    ctx.arc(16, 3.2, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.type === 'boar') {
    ctx.fillStyle = '#2a1810';
    ctx.beginPath();
    ctx.ellipse(-9, -10, 4.5, 2.8, 0.2, 0, Math.PI * 2);
    ctx.ellipse(-9, 10, 4.5, 2.8, -0.2, 0, Math.PI * 2);
    ctx.ellipse(9, -10, 4.5, 2.8, -0.2, 0, Math.PI * 2);
    ctx.ellipse(9, 10, 4.5, 2.8, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.hitFlash > 0.2 ? '#ffb89e' : '#7d4a2d';
    ctx.beginPath();
    ctx.ellipse(-1, 0, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#29150b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#3b2114';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 14, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c331e';
    ctx.beginPath();
    ctx.ellipse(10, -11, 5, 3, -0.5, 0, Math.PI * 2);
    ctx.ellipse(10, 11, 5, 3, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ba7d62';
    ctx.beginPath();
    ctx.ellipse(18, 0, 5.5, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d2114';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = '#fff5dc';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -7.5);
    ctx.quadraticCurveTo(25, -14, 26, -5);
    ctx.moveTo(14, 7.5);
    ctx.quadraticCurveTo(25, 14, 26, 5);
    ctx.stroke();
    ctx.fillStyle = '#ffe299';
    ctx.beginPath();
    ctx.arc(12, -5.2, 2.2, 0, Math.PI * 2);
    ctx.arc(12, 5.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const drift = Math.sin(elapsed * 4 + c.id) * 2.5;
    ctx.fillStyle = c.hitFlash > 0.2 ? '#ffffff' : 'rgba(140, 206, 218, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-24, drift);
    ctx.quadraticCurveTo(-4, -15, 14, -8);
    ctx.lineTo(22, 0);
    ctx.lineTo(14, 8);
    ctx.quadraticCurveTo(-4, 15, -24, drift);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e8fcff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = '#f0feff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(11, -7);
    ctx.lineTo(4, -24);
    ctx.lineTo(14, -29);
    ctx.moveTo(7, -16);
    ctx.lineTo(17, -19);
    ctx.moveTo(11, 7);
    ctx.lineTo(4, 24);
    ctx.lineTo(14, 29);
    ctx.moveTo(7, 16);
    ctx.lineTo(17, 19);
    ctx.stroke();
    ctx.fillStyle = '#8efbff';
    ctx.beginPath();
    ctx.arc(15, -3.5, 2.8, 0, Math.PI * 2);
    ctx.arc(15, 3.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (c.hp < c.maxHp) {
    const bw = 44;
    const by = -c.radius * 1.4 - 16;
    ctx.fillStyle = 'rgba(14, 14, 18, 0.92)';
    ctx.fillRect(-bw * 0.5, by, bw, 7);
    ctx.strokeStyle = 'rgba(245, 232, 206, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-bw * 0.5, by, bw, 7);
    ctx.fillStyle = '#ff5e47';
    ctx.fillRect(-bw * 0.5 + 1, by + 1, (bw - 2) * Math.max(0, c.hp / c.maxHp), 5);
  }
  ctx.restore();
}

function drawPickups(ctx, pickups, elapsed) {
  for (let i = 0; i < pickups.length; i += 1) {
    const p = pickups[i];
    const bob = Math.sin(elapsed * 4.5 + p.age * 3) * 3;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.fillStyle = 'rgba(18, 22, 16, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 8 - bob * 0.5, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.item === 'wood') {
      ctx.fillStyle = '#8d5b34';
      ctx.beginPath();
      ctx.roundRect(-9, -4, 18, 8, 3);
      ctx.fill();
      ctx.fillStyle = '#d9b382';
      ctx.beginPath();
      ctx.ellipse(8, 0, 2.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.item === 'stone') {
      ctx.fillStyle = '#9aa4aa';
      ctx.beginPath();
      ctx.moveTo(-8, 2);
      ctx.lineTo(-4, -6);
      ctx.lineTo(6, -5);
      ctx.lineTo(9, 3);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fill();
    } else if (p.item === 'berries') {
      ctx.fillStyle = '#ee6443';
      ctx.beginPath();
      ctx.arc(-3, 0, 4.2, 0, Math.PI * 2);
      ctx.arc(3.5, -1, 4, 0, Math.PI * 2);
      ctx.arc(0, 3.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#c94f3d';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 6, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5e4d0';
      ctx.beginPath();
      ctx.arc(5, -1, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawBuildGhost(ctx, world, player, recipe, wx, wy, elapsed) {
  const check = checkPlacementValid(world, player, recipe, wx, wy);
  const ok = check.valid;
  const col = ok ? 'rgba(142, 236, 156, 0.92)' : 'rgba(245, 108, 90, 0.92)';
  const fill = ok ? 'rgba(142, 236, 156, 0.24)' : 'rgba(245, 108, 90, 0.24)';

  ctx.save();
  ctx.translate(wx, wy);

  if (recipe.id === 'campfire') {
    ctx.strokeStyle = ok ? 'rgba(255, 206, 108, 0.75)' : 'rgba(240, 102, 86, 0.42)';
    ctx.fillStyle = ok ? 'rgba(255, 178, 72, 0.13)' : 'rgba(240, 102, 86, 0.05)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -elapsed * 18;
    ctx.beginPath();
    ctx.arc(0, 0, recipe.lightRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  ctx.globalAlpha = 0.72;
  drawStructure(
    ctx,
    {
      type: recipe.id,
      x: 0,
      y: 0,
      radius: recipe.radius,
      hp: recipe.hp,
      maxHp: recipe.hp,
      fuel: recipe.fuelMax ?? 0,
      fuelMax: recipe.fuelMax ?? 100,
      flickerPhase: elapsed * 6,
      hitFlash: 0,
    },
    elapsed,
    6,
    4,
  );
  ctx.restore();

  ctx.fillStyle = fill;
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, recipe.radius + 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20, 15, 10, 0.9)';
  const label = ok ? `Click to Place ${recipe.name}` : check.reason;
  const tw = ctx.measureText(label).width + 18;
  ctx.beginPath();
  ctx.roundRect(-tw * 0.5, -recipe.radius - 36, tw, 23, 5);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = ok ? '#f7f2dc' : '#ffaca0';
  ctx.fillText(label, 0, -recipe.radius - 20);
  ctx.restore();
}

function drawAtmosphereLighting(ctx, lightCanvas, lightCtx, world, player, atmo, viewLeft, viewTop, vw, vh) {
  if (atmo.phase === 'DUSK') {
    const duskGrad = ctx.createLinearGradient(0, 0, vw, vh);
    duskGrad.addColorStop(0, 'rgba(232, 126, 52, 0.24)');
    duskGrad.addColorStop(0.55, 'rgba(138, 68, 72, 0.16)');
    duskGrad.addColorStop(1, 'rgba(32, 34, 74, 0.34)');
    ctx.fillStyle = duskGrad;
    ctx.fillRect(0, 0, vw, vh);
  } else if (atmo.tint.a > 0.005) {
    ctx.fillStyle = `rgba(${atmo.tint.r}, ${atmo.tint.g}, ${atmo.tint.b}, ${atmo.tint.a.toFixed(3)})`;
    ctx.fillRect(0, 0, vw, vh);
  }

  if (atmo.darkness <= 0.04) return;

  lightCtx.save();
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.clearRect(0, 0, vw, vh);
  lightCtx.fillStyle = `rgba(9, 17, 38, ${atmo.darkness.toFixed(3)})`;
  lightCtx.fillRect(0, 0, vw, vh);

  lightCtx.globalCompositeOperation = 'destination-out';

  const px = player.x - viewLeft;
  const py = player.y - viewTop;
  const pRad = 132 + Math.sin(atmo.elapsed * 5.2) * 5;
  carveLight(lightCtx, px, py, pRad, 0.88);

  const warmPools = [];
  for (let i = 0; i < world.structures.length; i += 1) {
    const st = world.structures[i];
    if (st.type !== 'campfire' || st.hp <= 0 || st.fuel <= 0) continue;
    const sx = st.x - viewLeft;
    const sy = st.y - viewTop;
    const r = getCampfireLightRadius(st) + Math.sin(st.flickerPhase) * 10;
    carveLight(lightCtx, sx, sy, r, 1.0);
    warmPools.push({ x: sx, y: sy, r });
  }
  lightCtx.restore();

  ctx.drawImage(lightCanvas, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < warmPools.length; i += 1) {
    const p = warmPools[i];
    const g = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, p.r * 0.96);
    g.addColorStop(0, 'rgba(255, 162, 52, 0.42)');
    g.addColorStop(0.38, 'rgba(242, 108, 30, 0.22)');
    g.addColorStop(0.75, 'rgba(196, 68, 22, 0.08)');
    g.addColorStop(1, 'rgba(196, 68, 22, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 0.96, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function carveLight(lctx, x, y, radius, strength) {
  const g = lctx.createRadialGradient(x, y, radius * 0.12, x, y, radius);
  g.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
  g.addColorStop(0.55, `rgba(0, 0, 0, ${(strength * 0.72).toFixed(2)})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  lctx.fillStyle = g;
  lctx.beginPath();
  lctx.arc(x, y, radius, 0, Math.PI * 2);
  lctx.fill();
}

function drawNightCreatureHighlights(ctx, creatures, atmo) {
  if (atmo.darkness < 0.28) return;
  for (let i = 0; i < creatures.length; i += 1) {
    const c = creatures[i];
    if (c.hp <= 0 || c.type === 'boar') continue;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.facing);
    if (c.type === 'stalker') {
      ctx.strokeStyle = 'rgba(186, 246, 255, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(14, -9);
      ctx.lineTo(5, -31);
      ctx.lineTo(18, -37);
      ctx.moveTo(14, 9);
      ctx.lineTo(5, 31);
      ctx.lineTo(18, 37);
      ctx.stroke();
    }
    const eyeCol = c.type === 'stalker' ? 'rgba(142, 251, 255, 0.96)' : 'rgba(255, 192, 58, 0.96)';
    const glowCol = c.type === 'stalker' ? 'rgba(125, 249, 255, 0.34)' : 'rgba(255, 160, 42, 0.32)';
    ctx.fillStyle = glowCol;
    ctx.beginPath();
    ctx.arc(20, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = eyeCol;
    ctx.beginPath();
    ctx.arc(21, -4.4, 2.8, 0, Math.PI * 2);
    ctx.arc(21, 4.4, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawRingsAndSlashes(ctx, particles) {
  for (let i = 0; i < particles.rings.length; i += 1) {
    const r = particles.rings[i];
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = alpha * 0.7;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = 0; i < particles.slashes.length; i += 1) {
    const s = particles.slashes[i];
    const alpha = Math.max(0, s.life / s.maxLife);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineWidth = s.width * alpha + 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, s.angle - 0.78, s.angle + 0.78);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx, list) {
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'chip') {
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
    } else if (p.shape === 'leaf') {
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.1, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'spark') {
      ctx.fillRect(-p.size * 1.4, -1.2, p.size * 2.8, 2.4);
    } else if (p.shape === 'glow') {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPopups(ctx, popups) {
  ctx.save();
  ctx.textAlign = 'center';
  for (let i = 0; i < popups.length; i += 1) {
    const pop = popups[i];
    const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${Math.round(15 * pop.scale)}px Georgia, serif`;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(20, 15, 10, 0.88)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.restore();
}

function drawWeatherOverlay(ctx, atmo, vw, vh) {
  ctx.save();
  if (atmo.weather === 'MIST') {
    const mistGrad = ctx.createLinearGradient(0, 0, 0, vh);
    mistGrad.addColorStop(0, `rgba(186, 208, 212, ${(0.12 * atmo.weatherIntensity).toFixed(3)})`);
    mistGrad.addColorStop(0.5, `rgba(164, 192, 198, ${(0.06 * atmo.weatherIntensity).toFixed(3)})`);
    mistGrad.addColorStop(1, `rgba(186, 208, 212, ${(0.14 * atmo.weatherIntensity).toFixed(3)})`);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, 0, vw, vh);
  }

  for (let i = 0; i < atmo.ambientMotes.length; i += 1) {
    const m = atmo.ambientMotes[i];
    if (atmo.weather === 'RAIN') {
      ctx.strokeStyle = `rgba(186, 218, 232, ${(0.34 * m.alpha).toFixed(2)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x - 4, m.y + 16);
      ctx.stroke();
    } else if (atmo.weather === 'SNOW') {
      ctx.fillStyle = `rgba(235, 245, 255, ${(0.68 * m.alpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (atmo.phase === 'NIGHT' || atmo.phase === 'DUSK') {
      const twinkle = 0.4 + 0.6 * Math.sin(m.phase * 2.2);
      ctx.fillStyle = `rgba(246, 218, 120, ${(0.48 * m.alpha * twinkle).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size * 0.9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255, 244, 196, ${(0.28 * m.alpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawScreenVignette(ctx, player, atmo, vw, vh) {
  const g = ctx.createRadialGradient(vw * 0.5, vh * 0.5, vw * 0.34, vw * 0.5, vh * 0.5, vw * 0.65);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  if (player.hitFlash > 0.1) {
    g.addColorStop(1, `rgba(168, 28, 22, ${(0.42 * player.hitFlash).toFixed(2)})`);
  } else if (player.warmth < 32) {
    const frost = (32 - player.warmth) / 32;
    g.addColorStop(1, `rgba(110, 178, 214, ${(0.34 * frost).toFixed(2)})`);
  } else {
    g.addColorStop(1, `rgba(12, 16, 20, ${(0.22 + atmo.darkness * 0.25).toFixed(2)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, vw, vh);
}

function drawOffscreenThreatIndicators(ctx, creatures, player, viewLeft, viewTop, vw, vh, elapsed) {
  const pad = 42;
  for (let i = 0; i < creatures.length; i += 1) {
    const c = creatures[i];
    if (c.hp <= 0) continue;
    const dist = Math.hypot(c.x - player.x, c.y - player.y);
    if (dist > 680) continue;
    const sx = c.x - viewLeft;
    const sy = c.y - viewTop;
    const onScreen = sx > 30 && sx < vw - 30 && sy > 30 && sy < vh - 30;
    if (onScreen) continue;

    const angle = Math.atan2(sy - vh * 0.5, sx - vw * 0.5);
    const ix = Math.max(pad, Math.min(vw - pad, vw * 0.5 + Math.cos(angle) * (vw * 0.46)));
    const iy = Math.max(92, Math.min(vh - 96, vh * 0.5 + Math.sin(angle) * (vh * 0.44)));
    const pulse = 0.72 + 0.28 * Math.sin(elapsed * 8 + c.id);

    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(angle);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = c.type === 'stalker' ? '#7debf5' : '#f26a4b';
    ctx.strokeStyle = '#1f1410';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
