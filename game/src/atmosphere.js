// Day-night clock, sky tint curves, weather transitions, and ambient particle emitter.
import { TIMING, WEATHER_STATES } from './config.js';

export function createAtmosphere(rng) {
  return {
    day: 1,
    timeOfDay: 0.24,
    elapsed: 0,
    phase: 'DAY',
    darkness: 0,
    tint: { r: 255, g: 245, b: 224, a: 0 },
    weather: 'CLEAR',
    weatherTimer: 32,
    weatherIntensity: 0.25,
    windX: 18,
    ambientMotes: seedAmbientMotes(rng),
    duskHowlTriggered: false,
  };
}

function seedAmbientMotes(rng) {
  const motes = [];
  for (let i = 0; i < 68; i += 1) {
    motes.push({
      x: rng.range(0, 1280),
      y: rng.range(0, 800),
      size: rng.range(1.4, 3.6),
      speed: rng.range(16, 56),
      phase: rng.range(0, Math.PI * 2),
      alpha: rng.range(0.28, 0.85),
    });
  }
  return motes;
}

export function stepAtmosphere(atmo, dt, rng, onPhaseChange) {
  const prevPhase = atmo.phase;
  atmo.elapsed += dt;
  atmo.timeOfDay += dt / TIMING.dayDurationSec;

  if (atmo.timeOfDay >= 1) {
    atmo.timeOfDay -= 1;
    atmo.day += 1;
    atmo.duskHowlTriggered = false;
  }

  updatePhaseAndLighting(atmo);

  if (prevPhase !== atmo.phase && onPhaseChange) {
    onPhaseChange(atmo.phase, atmo.day);
  }

  atmo.weatherTimer -= dt;
  if (atmo.weatherTimer <= 0) {
    atmo.weatherTimer = rng.range(24, 42);
    const nightBias = atmo.phase === 'NIGHT' || atmo.phase === 'DUSK';
    const roll = rng.next();
    if (nightBias) {
      atmo.weather = roll < 0.42 ? 'SNOW' : roll < 0.74 ? 'MIST' : roll < 0.9 ? 'RAIN' : 'CLEAR';
    } else {
      atmo.weather = roll < 0.46 ? 'CLEAR' : roll < 0.7 ? 'MIST' : roll < 0.88 ? 'RAIN' : 'SNOW';
    }
    atmo.windX = atmo.weather === 'SNOW' ? rng.range(-36, -14) : atmo.weather === 'RAIN' ? -52 : rng.range(10, 26);
  }

  const targetIntensity = atmo.weather === 'CLEAR' ? 0.2 : atmo.weather === 'MIST' ? 0.6 : 0.92;
  atmo.weatherIntensity += (targetIntensity - atmo.weatherIntensity) * Math.min(1, dt * 0.9);

  for (let i = 0; i < atmo.ambientMotes.length; i += 1) {
    const m = atmo.ambientMotes[i];
    m.phase += dt * 1.9;
    if (atmo.weather === 'RAIN') {
      m.x += atmo.windX * dt * 2.2;
      m.y += (240 + m.speed * 3.8) * dt;
    } else if (atmo.weather === 'SNOW') {
      m.x += (atmo.windX + Math.sin(m.phase) * 18) * dt;
      m.y += (32 + m.speed * 0.9) * dt;
    } else {
      m.x += (atmo.windX * 0.45 + Math.cos(m.phase) * 12) * dt;
      m.y += Math.sin(m.phase * 0.8) * 14 * dt;
    }
    if (m.x < -20) m.x += 1320;
    if (m.x > 1300) m.x -= 1320;
    if (m.y < -20) m.y += 840;
    if (m.y > 820) m.y -= 840;
  }
}

export function setAtmosphereState(atmo, day, timeOfDay, weather) {
  atmo.day = day;
  atmo.timeOfDay = ((timeOfDay % 1) + 1) % 1;
  if (weather && WEATHER_STATES.includes(weather)) {
    atmo.weather = weather;
    atmo.weatherIntensity = weather === 'CLEAR' ? 0.25 : weather === 'MIST' ? 0.65 : 0.9;
    atmo.windX = weather === 'SNOW' ? -28 : weather === 'RAIN' ? -54 : 18;
  }
  updatePhaseAndLighting(atmo);
}

export function updatePhaseAndLighting(atmo) {
  const t = atmo.timeOfDay;
  if (t < TIMING.dawnEnd) {
    const u = t / TIMING.dawnEnd;
    atmo.phase = 'DAWN';
    atmo.darkness = 0.54 * (1 - u);
    atmo.tint = { r: 235, g: 146, b: 108, a: 0.16 * (1 - Math.abs(u - 0.5) * 1.6) };
  } else if (t < TIMING.dayEnd) {
    atmo.phase = 'DAY';
    atmo.darkness = 0.03;
    atmo.tint = { r: 255, g: 242, b: 204, a: 0.06 };
  } else if (t < TIMING.duskEnd) {
    const u = (t - TIMING.dayEnd) / (TIMING.duskEnd - TIMING.dayEnd);
    atmo.phase = 'DUSK';
    atmo.darkness = 0.04 + u * 0.64;
    atmo.tint = { r: 214, g: 94, b: 48, a: 0.24 * Math.sin(u * Math.PI) + 0.08 * u };
  } else {
    const u = (t - TIMING.duskEnd) / (1 - TIMING.duskEnd);
    atmo.phase = 'NIGHT';
    const curve = Math.sin(u * Math.PI);
    atmo.darkness = 0.72 + curve * 0.17;
    atmo.tint = { r: 16, g: 28, b: 56, a: 0.28 };
  }
}

export function isNightPhase(atmo) {
  return atmo.phase === 'NIGHT';
}

export function getClockAngle(atmo) {
  return atmo.timeOfDay * Math.PI * 2;
}
