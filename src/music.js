// Original lobby music, synthesized live with the Web Audio API (no audio files).
// An eerie, slow synth bed in the spirit of 90s sci-fi TV: a dark drone, a pulsing
// bass, and a whistly lead with echo. Browsers only allow audio after a click or
// tap, so playback starts on the first interaction.
const KEY = "true-conspiracy-music-muted";
let ctx = null, master = null, timer = null, wantPlay = false, running = false, nextT = 0, step = 0, muted = false;
try { muted = localStorage.getItem(KEY) === "1"; } catch (e) {}

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
// A minor flavoured phrase (MIDI notes); 0 = rest. One entry per 2 beats.
const LEAD = [69, 0, 72, 0, 76, 74, 72, 0, 71, 0, 67, 0, 69, 0, 0, 0];
const BASS = [33, 33, 40, 33, 33, 33, 43, 40];
const BEAT = 0.5;

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0;
  const echo = ctx.createDelay(1.5); echo.delayTime.value = BEAT * 1.5;
  const fb = ctx.createGain(); fb.gain.value = 0.42;
  const wet = ctx.createGain(); wet.gain.value = 0.55;
  const damp = ctx.createBiquadFilter(); damp.type = "lowpass"; damp.frequency.value = 2200;
  echo.connect(damp); damp.connect(fb); fb.connect(echo); damp.connect(wet); wet.connect(master);
  ctx.bus = ctx.createGain(); ctx.bus.connect(master); ctx.bus.connect(echo);
  master.connect(ctx.destination);
  return ctx;
}

function tone(type, freq, t, dur, vol, { vibrato = 0, attack = 0.05, filter = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filter; o.connect(f); out = f; }
  out.connect(g); g.connect(ctx.bus);
  if (vibrato) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.value = vibrato; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
  o.start(t); o.stop(t + dur + 0.1);
}

function schedule() {
  if (!ctx || !running) return;
  while (nextT < ctx.currentTime + 0.6) {
    const t = nextT;
    tone("triangle", mtof(BASS[step % BASS.length]), t, BEAT * 0.9, 0.16, { filter: 400, attack: 0.02 });
    if (step % 4 === 0) {
      tone("sawtooth", mtof(45), t, BEAT * 4.2, 0.05, { filter: 260, attack: 0.9 });
      tone("sawtooth", mtof(45) * 1.006, t, BEAT * 4.2, 0.05, { filter: 260, attack: 0.9 });
    }
    if (step % 2 === 0) {
      const n = LEAD[(step / 2) % LEAD.length];
      if (n) tone("sine", mtof(n), t, BEAT * 3.4, 0.11, { vibrato: 5, attack: 0.25 });
    }
    step++; nextT += BEAT;
  }
}

function start() {
  if (running || muted || !ensureCtx() || ctx.state !== "running") return;
  running = true; step = 0; nextT = ctx.currentTime + 0.1;
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.7, ctx.currentTime + 2.5);
  timer = setInterval(schedule, 200); schedule();
}

function stop() {
  if (!running) return;
  running = false; clearInterval(timer); timer = null;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + 1.5);
}

export const music = {
  isMuted: () => muted,
  // Call with true while the lobby is showing, false otherwise.
  sync(on) { wantPlay = on; if (on) { if (ctx && ctx.state === "running") start(); } else stop(); },
  // Call from a user gesture (click/tap) so the browser allows sound.
  unlock() {
    if (!ensureCtx()) return;
    ctx.resume().then(() => { if (wantPlay) start(); }).catch(() => {});
  },
  // A short clock tick for the debate countdown (higher and louder in the last 3 seconds). Respects the mute choice.
  tick(sec) {
    if (muted || !ctx || ctx.state !== "running") return;
    const t = ctx.currentTime, hot = sec <= 3;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "square"; o.frequency.setValueAtTime(hot ? 1500 : 1000, t); o.frequency.exponentialRampToValueAtTime(hot ? 900 : 600, t + 0.05);
    g.gain.setValueAtTime(hot ? 0.22 : 0.14, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.8;
    o.connect(f); f.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.1);
  },
  toggle() {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) {}
    if (muted) stop(); else music.unlock();
    return muted;
  },
};
