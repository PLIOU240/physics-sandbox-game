// Tiny synthesised sound effects: no audio files, everything is built with the
// Web Audio API on the first user gesture. Silent until then, and silent in a
// headless screenshot run, where AudioContext is guarded by try/catch.
let audioCtx = null;
let muted = false;
let noiseBuffer = null;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      const len = audioCtx.sampleRate * 0.5;
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {
    audioCtx = null;
  }
}

function noiseBurst(duration, filterFreq, volume) {
  if (!audioCtx || muted || !noiseBuffer) return;
  try {
    const source = audioCtx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    source.connect(filter).connect(gain).connect(audioCtx.destination);
    source.start();
    source.stop(audioCtx.currentTime + duration);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

function toneDrop(fromFreq, toFreq, duration, volume) {
  if (!audioCtx || muted) return;
  try {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fromFreq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(toFreq, audioCtx.currentTime + duration);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

/** A soft thud when something heavy lands. */
export function playThud(strength = 1) {
  noiseBurst(0.12, 320, 0.25 * Math.min(1, strength));
}

/** A sharp crack when a stick snaps. */
export function playCrack() {
  noiseBurst(0.07, 2400, 0.22);
}

/** A deep boom for explosions. */
export function playBoom() {
  noiseBurst(0.6, 500, 0.6);
  toneDrop(140, 32, 0.55, 0.5);
}

/** A bright pop when a piece is placed or a goal is scored. */
export function playPop() {
  toneDrop(720, 980, 0.09, 0.18);
}

/** A little chime when a challenge is won. */
export function playWin() {
  toneDrop(523, 523, 0.12, 0.2);
  setTimeout(() => toneDrop(659, 659, 0.12, 0.2), 110);
  setTimeout(() => toneDrop(784, 784, 0.22, 0.22), 220);
}
