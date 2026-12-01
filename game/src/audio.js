// Procedural Web Audio sound effects (fully offline, zero audio files or network calls).

export function createAudio() {
  let ctx = null;
  let muted = false;

  const ensureContext = () => {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) {
        try {
          ctx = new AudioCtor();
        } catch {
          return null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const tone = (freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.12) => {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  };

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    unlock() {
      ensureContext();
    },
    playChop() {
      tone(165, 68, 0.11, 'square', 0.09);
      tone(98, 46, 0.13, 'triangle', 0.11);
    },
    playMine() {
      tone(920, 420, 0.12, 'triangle', 0.09);
      tone(1420, 760, 0.08, 'sine', 0.06);
    },
    playPick() {
      tone(420, 680, 0.09, 'sine', 0.08);
    },
    playPickup() {
      tone(540, 810, 0.1, 'sine', 0.07);
    },
    playSwing(isSpear) {
      tone(isSpear ? 480 : 300, isSpear ? 180 : 120, 0.09, 'sawtooth', 0.05);
    },
    playHit() {
      tone(210, 72, 0.12, 'sawtooth', 0.11);
    },
    playHurt() {
      tone(150, 52, 0.22, 'sawtooth', 0.15);
    },
    playEat() {
      tone(320, 460, 0.08, 'triangle', 0.08);
      setTimeout(() => tone(390, 560, 0.08, 'triangle', 0.07), 65);
    },
    playBuild() {
      tone(190, 120, 0.1, 'square', 0.08);
      setTimeout(() => tone(280, 380, 0.12, 'triangle', 0.08), 70);
    },
    playCraft() {
      tone(440, 660, 0.12, 'triangle', 0.09);
      setTimeout(() => tone(660, 880, 0.18, 'sine', 0.09), 90);
    },
    playWolfHowl() {
      tone(310, 480, 0.45, 'sine', 0.06);
      setTimeout(() => tone(480, 290, 0.55, 'sine', 0.05), 360);
    },
    playDawnChime() {
      tone(523, 523, 0.25, 'sine', 0.06);
      setTimeout(() => tone(659, 659, 0.35, 'sine', 0.06), 140);
    },
  };
}
