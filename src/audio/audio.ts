/** All sound is synthesised with Web Audio, so the game ships no audio files. */
let ctx: AudioContext | null = null, out: GainNode, on = true;
export const setSound = (v: boolean) => { on = v; if (ctx) out.gain.setTargetAtTime(v ? 0.45 : 0, ctx.currentTime, 0.05); };
/** Browsers only allow sound after a user gesture, so this runs from clicks. */
function ac() {
  if (!ctx) try { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.45; out.connect(ctx.destination); } catch { return null; }
  void ctx!.resume(); return ctx;
}
function tone(f: number, at: number, len: number, type: OscillatorType, vol: number, slide = f) {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function click(at: number, len: number, freq: number, vol: number) {
  const buf = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * len), ctx!.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.6; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(ctx!.currentTime + at);
}
export type Sfx = 'place' | 'plug' | 'unplug' | 'turn' | 'clean' | 'error' | 'step' | 'lost' | 'win' | 'switch' | 'bar' | 'pop';
export function sfx(n: Sfx) {
  if (!on || !ac()) return;
  if (n === 'place') { click(0, 0.06, 420, 1); tone(110, 0, 0.14, 'sine', 0.4, 58); }
  if (n === 'plug') { click(0, 0.04, 1100, 0.8); click(0.05, 0.03, 1900, 0.35); }
  if (n === 'unplug') click(0, 0.05, 1700, 0.7);
  if (n === 'turn') click(0, 0.03, 620, 0.55);
  if (n === 'clean') for (let i = 0; i < 3; i++) click(i * 0.13, 0.12, 5200, 0.28);
  if (n === 'switch') { click(0, 0.03, 1500, 0.8); click(0.035, 0.025, 800, 0.5); }
  if (n === 'bar') tone(330, 0, 0.16, 'sine', 0.24, 494);
  if (n === 'pop') { click(0, 0.09, 2600, 1); tone(180, 0, 0.18, 'square', 0.12, 50); }
  if (n === 'error') { tone(210, 0, 0.16, 'triangle', 0.35, 150); tone(150, 0.14, 0.2, 'triangle', 0.35, 105); }
  if (n === 'step') { tone(740, 0, 0.09, 'sine', 0.2); tone(1109, 0.08, 0.18, 'sine', 0.2); }
  if (n === 'lost') tone(420, 0, 0.35, 'sine', 0.3, 140);
  if (n === 'win') [440, 554, 659, 880].forEach((f, i) => tone(f, i * 0.11, 0.5, 'triangle', 0.22));
}
