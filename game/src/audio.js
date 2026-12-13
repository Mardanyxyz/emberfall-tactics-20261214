// Tiny synthesized sound effects — WebAudio oscillators, no audio files.
// Browsers require a user gesture first, so the context is created lazily.

let ctx = null;
function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  step()   { tone(180, 0.05, 'triangle', 0.035, 140); },
  swing()  { tone(900, 0.14, 'sawtooth', 0.05, 240); },
  hit()    { tone(140, 0.16, 'square', 0.1, 70); tone(520, 0.08, 'triangle', 0.07, 300); },
  crit()   { tone(1200, 0.2, 'sawtooth', 0.09, 180); tone(90, 0.25, 'square', 0.12, 50, 0.03); },
  heal()   { tone(523, 0.16, 'sine', 0.08); tone(659, 0.16, 'sine', 0.08, null, 0.1);
             tone(784, 0.24, 'sine', 0.08, null, 0.2); },
  death()  { tone(320, 0.4, 'triangle', 0.1, 60); },
  turn()   { tone(440, 0.1, 'triangle', 0.06); tone(587, 0.14, 'triangle', 0.06, null, 0.09); },
  win()    { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, null, i * 0.15)); },
  lose()   { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.18)); },
};
