// Generated soundtrack. No audio files: everything is synthesised with Web Audio.
// - a drone chord that retunes for each chapter and opens up with scroll speed
// - solar wind noise that rises with speed
// - intro cues: a shimmer for each hello morph, a swell and a sub boom as the black hole ignites
// - a short chime per chapter, each with its own voice, sent through a shared echo
const CHAPTERS = [
  { chord: [55, 82.41, 110, 164.81], cut: 380, voice: null }, // Launch: open A fifths
  { chord: [49, 73.42, 98, 123.47], cut: 320, voice: 'warm' }, // Finance: G major, warm
  { chord: [58.27, 87.31, 116.54, 174.61], cut: 620, voice: 'air' }, // Travel tech: B flat, airy
  { chord: [51.91, 77.78, 103.83, 130.81], cut: 520, voice: 'glass' }, // Agentic AI: A flat, glassy
  { chord: [55, 82.41, 110, 130.81], cut: 450, voice: 'glass' }, // Work: A minor colour
  { chord: [61.74, 92.5, 123.47, 155.56], cut: 480, voice: 'air' }, // Skills: B major
  { chord: [65.41, 98, 130.81, 164.81], cut: 560, voice: 'ping' }, // Contact: C major, sonar
];
const SPARKLE = [880, 987.77, 1174.66, 1318.51, 1567.98, 1760];

// iPhone Safari mutes Web Audio while the ring/silent switch is on. Both fixes run
// inside the user's tap: ask for the "playback" audio session (Safari 17+), and
// loop a silent <audio> element, which moves older iOS into the same mode.
let silentEl = null;
function silentWavUrl() {
  const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function iosPlayback(on) {
  try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; } catch { /* unsupported */ }
  try {
    if (!silentEl) {
      silentEl = new Audio(silentWavUrl());
      silentEl.loop = true;
      silentEl.setAttribute('playsinline', '');
    }
    if (on) silentEl.play().catch(() => {}); else silentEl.pause();
  } catch { /* no media element support */ }
}

export function createAudio() {
  let ctx = null, master, filter, wind, echo, oscs = [], upper = [], noiseBuf, on = false;
  let chapter = 0, cut = CHAPTERS[0].cut, lastChime = 0;

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);

    // shared echo: delay with filtered feedback, used by chimes and cues
    const delay = ctx.createDelay(1.5), fb = ctx.createGain(), tone = ctx.createBiquadFilter();
    delay.delayTime.value = 0.36; fb.gain.value = 0.38; tone.type = 'lowpass'; tone.frequency.value = 2400;
    echo = ctx.createGain(); echo.gain.value = 0.32;
    echo.connect(delay); delay.connect(tone).connect(fb).connect(delay); tone.connect(master);

    filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = cut; filter.Q.value = 6;
    filter.connect(master);
    oscs = CHAPTERS[0].chord.map((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i === 1 ? 'triangle' : 'sine'; o.frequency.value = f; g.gain.value = [0.3, 0.12, 0.1, 0.05][i];
      o.connect(g).connect(filter); o.start();
      return o;
    });
    // two octaves up, quietly: phone speakers can't play the 55-165 Hz drone itself
    upper = CHAPTERS[0].chord.slice(0, 2).map((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * 4; g.gain.value = [0.045, 0.03][i];
      o.connect(g).connect(master); o.start();
      return o;
    });
    // Safari suspends ("interrupts") audio on calls, lock and tab switches: resume when back
    const wake = () => { if (on && ctx.state !== 'running') ctx.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', wake);
    addEventListener('touchend', wake, { passive: true });
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.06; lg.gain.value = 160; lfo.connect(lg).connect(filter.frequency); lfo.start();

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = noise(true), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    wind = ctx.createGain(); wind.gain.value = 0.015;
    src.connect(bp).connect(wind).connect(master); src.start();
    retune(chapter, 0.01);
  }

  function noise(loop = false) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; return s;
  }
  // a gain node with an attack/decay envelope, wired to dry and echo
  function env(t, peak, attack, decay, send = 0.6) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(master);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(echo); }
    return g;
  }
  function tone(type, f, t, peak, attack, decay, send) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    o.connect(env(t, peak, attack, decay, send)); o.start(t); o.stop(t + attack + decay + 0.05);
    return o;
  }
  function retune(i, glide = 1.2) {
    const c = CHAPTERS[i], now = ctx.currentTime;
    oscs.forEach((o, k) => o.frequency.setTargetAtTime(c.chord[k], now, glide));
    upper.forEach((o, k) => o.frequency.setTargetAtTime(c.chord[k] * 4, now, glide));
    cut = c.cut;
  }

  const voices = {
    warm(t, notes) { notes.forEach((f, i) => tone('triangle', f, t + i * 0.11, 0.07, 0.02, 1.4, 0.5)); },
    air(t, notes) {
      notes.forEach((f, i) => {
        tone('sine', f, t + i * 0.14, 0.05, 0.18, 2.2, 0.8);
        tone('sine', f * 1.004, t + i * 0.14, 0.035, 0.22, 2.2, 0.8);
      });
    },
    glass(t, notes) {
      notes.forEach((f, i) => {
        const at = t + i * 0.09, car = ctx.createOscillator(), mod = ctx.createOscillator(), depth = ctx.createGain();
        car.frequency.value = f; mod.frequency.value = f * 2.76;
        depth.gain.setValueAtTime(f * 1.6, at); depth.gain.exponentialRampToValueAtTime(1, at + 1.6);
        mod.connect(depth).connect(car.frequency);
        car.connect(env(at, 0.06, 0.005, 1.9, 0.7));
        car.start(at); mod.start(at); car.stop(at + 2); mod.stop(at + 2);
      });
    },
    ping(t) {
      tone('sine', 1318.51, t, 0.09, 0.004, 0.7, 1.4);
      tone('sine', 659.25, t, 0.04, 0.004, 0.9, 1.2);
    },
  };

  const api = {
    get on() { return on; },
    async toggle(next = !on) {
      try {
        iosPlayback(next);
        if (!ctx) build();
        on = next;
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(on ? 0.5 : 0, now, on ? 0.6 : 0.2);
        if (on) await ctx.resume();
      } catch { on = false; }
      return on;
    },
    speed(v) {
      if (!ctx || !on) return;
      const s = Math.min(1, Math.abs(v));
      filter.frequency.setTargetAtTime(cut + s * 1800, ctx.currentTime, 0.15);
      wind.gain.setTargetAtTime(0.015 + s * 0.09, ctx.currentTime, 0.15);
    },
    // move to chapter i: retune the drone and ring that chapter's chime
    chapter(i, chime = true) {
      if (i === chapter) return;
      chapter = i;
      if (!ctx || !on) return;
      retune(i);
      const now = ctx.currentTime, c = CHAPTERS[i];
      if (!chime || !c.voice || performance.now() - lastChime < 400) return;
      lastChime = performance.now();
      voices[c.voice](now + 0.05, c.chord.slice(1).map((f) => f * 4));
    },
    // intro: shimmer for each hello morph, rising with each word
    whoosh(i) {
      if (!ctx || !on) return;
      const t = ctx.currentTime, n = noise(), bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(300 + i * 120, t); bp.frequency.exponentialRampToValueAtTime(2600 + i * 500, t + 1);
      n.connect(bp).connect(env(t, 0.11, 0.45, 0.9, 0.4)); n.start(t); n.stop(t + 1.5);
      for (let k = 0; k < 3; k++) tone('sine', SPARKLE[(i + k * 2) % SPARKLE.length] * (1 + (i % 2) * 0.5), t + 0.5 + k * 0.12, 0.03, 0.01, 0.9, 1);
    },
    // intro: rising swell while the black hole gathers mass
    swell() {
      if (!ctx || !on) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), n = noise(), lp = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(40, t); o.frequency.exponentialRampToValueAtTime(110, t + 1.9);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(150, t); lp.frequency.exponentialRampToValueAtTime(1600, t + 1.9);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 1.85); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.05);
      o.connect(lp); n.connect(lp); lp.connect(g).connect(master);
      o.start(t); n.start(t); o.stop(t + 2.1); n.stop(t + 2.1);
    },
    // intro: sub boom as the disk lights up
    boom() {
      if (!ctx || !on) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), n = noise(), lp = ctx.createBiquadFilter();
      o.type = 'sine'; o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(27, t + 2.6);
      o.connect(env(t, 0.7, 0.01, 3, 0.2)); o.start(t); o.stop(t + 3.1);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(80, t + 1.4);
      n.connect(lp).connect(env(t, 0.25, 0.005, 1.6, 0.5)); n.start(t); n.stop(t + 1.7);
      tone('sine', 220, t + 0.05, 0.05, 0.4, 2.6, 1.2);
      tone('sine', 329.63, t + 0.25, 0.04, 0.5, 2.6, 1.2);
    },
    blip(pitch = 1) {
      if (!ctx || !on) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(880 * pitch, t); o.frequency.exponentialRampToValueAtTime(1320 * pitch, t + 0.06);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.14);
    },
  };
  // These run inside the render loop: a sound failure must never stop the animation.
  for (const k of ['speed', 'chapter', 'whoosh', 'swell', 'boom', 'blip']) {
    const fn = api[k];
    api[k] = (...args) => { try { fn(...args); } catch (e) { console.warn('audio', e); } };
  }
  return api;
}
