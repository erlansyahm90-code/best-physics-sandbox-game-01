// audio.js — WebAudio synth effects, no assets. Every call is a no-op until the
// first user gesture creates the context (and in headless runs without audio).
let ctx = null;
let master = null;
let noiseBuf = null;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.45;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); }

function tone(freq, dur, type, vol, slideTo) {
  if (!ensure()) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(dur, filterFreq, vol, type = 'lowpass') {
  if (!ensure()) return;
  const t0 = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0); src.stop(t0 + dur + 0.02);
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }

export const sfx = {
  knock(v) { const s = clamp01(v / 9); tone(180 + Math.random() * 60, 0.09, 'triangle', 0.25 + s * 0.5, 90); noise(0.06, 900, 0.1 + s * 0.25); },
  clang(v) { const s = clamp01(v / 9); tone(620 + Math.random() * 120, 0.22, 'square', 0.08 + s * 0.16, 320); tone(930, 0.16, 'sine', 0.1 + s * 0.12, 500); },
  thud(v) { const s = clamp01(v / 9); tone(75, 0.16, 'sine', 0.3 + s * 0.45, 42); noise(0.1, 300, 0.12 + s * 0.2); },
  creak() { tone(140, 0.28, 'sawtooth', 0.05, 90); },
  whoosh() { noise(1.1, 1400, 0.3, 'bandpass'); tone(220, 1.0, 'sawtooth', 0.06, 660); },
  pop() { tone(520, 0.08, 'sine', 0.2, 900); },
  crack() { noise(0.12, 3200, 0.4, 'highpass'); tone(300, 0.1, 'square', 0.12, 120); },
  place() { tone(440, 0.06, 'triangle', 0.14, 660); },
  weld() { tone(880, 0.07, 'square', 0.1, 440); tone(1320, 0.09, 'sine', 0.08, 660); },
  click() { tone(700, 0.04, 'triangle', 0.1, 900); },
  win() {
    if (!ensure()) return;
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => tone(f, 0.28, 'triangle', 0.22, f), i * 110);
    });
  },
  lose() {
    if (!ensure()) return;
    [392, 330, 262].forEach((f, i) => {
      setTimeout(() => tone(f, 0.3, 'triangle', 0.18, f * 0.94), i * 150);
    });
  },
};
