// Generated soundtrack: a low drone and solar wind that open up as you scroll faster,
// plus soft blips on hover. No audio files; everything is synthesised with Web Audio.
export function createAudio() {
  let ctx = null, master, filter, wind, on = false;

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 380; filter.Q.value = 6;
    filter.connect(master);
    [[55, 'sine', 0.32], [82.41, 'triangle', 0.12], [110.3, 'sine', 0.1], [164.8, 'sine', 0.04]].forEach(([f, type, g]) => {
      const o = ctx.createOscillator(), gain = ctx.createGain();
      o.type = type; o.frequency.value = f; gain.gain.value = g;
      o.connect(gain).connect(filter); o.start();
    });
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.06; lg.gain.value = 160; lfo.connect(lg).connect(filter.frequency); lfo.start();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    wind = ctx.createGain(); wind.gain.value = 0.015;
    src.connect(bp).connect(wind).connect(master); src.start();
  }

  return {
    get on() { return on; },
    async toggle(next = !on) {
      try {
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
      filter.frequency.setTargetAtTime(380 + s * 1800, ctx.currentTime, 0.15);
      wind.gain.setTargetAtTime(0.015 + s * 0.09, ctx.currentTime, 0.15);
    },
    blip(pitch = 1) {
      if (!ctx || !on) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(880 * pitch, t); o.frequency.exponentialRampToValueAtTime(1320 * pitch, t + 0.06);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.14);
    },
  };
}
