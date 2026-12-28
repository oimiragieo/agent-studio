// Music and effects, all synthesised here: there are no recordings. Silent until switched on.
import { at, TRACKS } from './score.js';

const hz = note => 440 * 2 ** ((note - 69) / 12);

export function createSound() {
  let ctx;
  let out, music, effects, duck, tone, room, echo, hiss, meter, levels;
  let [musicOn, effectsOn] = [false, false];
  let volume = 0.7;
  let track = TRACKS[0];
  let step = 0;
  let due = 0;
  let timer;
  let chord = at(track, 0).chord;
  let glide; // the theremin is one oscillator that never lets go

  function build() {
    ctx = new AudioContext();
    const gain = (value, to) => {
      const node = ctx.createGain();
      node.gain.value = value;
      node.connect(to);
      return node;
    };
    const squeeze = ctx.createDynamicsCompressor();
    squeeze.threshold.value = -14;
    squeeze.ratio.value = 5;
    meter = ctx.createAnalyser();
    meter.fftSize = 256;
    meter.smoothingTimeConstant = 0.78;
    levels = new Uint8Array(meter.frequencyBinCount);
    squeeze.connect(meter).connect(ctx.destination);
    out = gain(volume, squeeze);
    music = gain(0, out);
    effects = gain(0, out);

    // Noise, for steam and for the room.
    const { sampleRate: rate } = ctx;
    hiss = ctx.createBuffer(1, rate, rate);
    const raw = hiss.getChannelData(0);
    for (let i = 0; i < raw.length; i++) raw[i] = Math.random() * 2 - 1;
    const hall = ctx.createBuffer(2, rate * 2.4, rate);
    for (const side of [0, 1]) {
      const data = hall.getChannelData(side);
      for (let i = 0; i < data.length; i++)
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.2;
    }
    const space = ctx.createConvolver();
    space.buffer = hall;
    const wet = gain(0.32, music);
    space.connect(wet);
    room = gain(1, space);
    const wetEffects = gain(0.22, effects);
    space.connect(wetEffects);

    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.4;
    const again = gain(0.36, delay);
    delay.connect(again);
    delay.connect(gain(0.5, music));
    echo = gain(0.5, delay);

    duck = gain(1, music);
    tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 5200;
    tone.connect(duck);
  }

  /** A gain that rises, then dies away, and is dropped when it has. */
  function envelope(to, when, attack, hold, release, peak) {
    const node = ctx.createGain();
    node.gain.setValueAtTime(0.0001, when);
    node.gain.exponentialRampToValueAtTime(peak, when + attack);
    node.gain.setValueAtTime(peak, when + attack + hold);
    node.gain.exponentialRampToValueAtTime(0.0001, when + attack + hold + release);
    node.connect(to);
    return { node, end: when + attack + hold + release };
  }
  function osc(type, frequency, to, when, end, detune = 0) {
    const node = ctx.createOscillator();
    node.type = type;
    node.frequency.setValueAtTime(frequency, when);
    node.detune.value = detune;
    node.connect(to);
    node.start(when);
    node.stop(end);
    return node;
  }
  function filter(type, frequency, q, to) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(to);
    return node;
  }
  function noise(to, when, end) {
    const node = ctx.createBufferSource();
    node.buffer = hiss;
    node.loop = true;
    node.connect(to);
    node.start(when, Math.random());
    node.stop(end);
  }

  /** A struck tine: a sine bent by a faster one that dies first. */
  function bell(to, note, when, peak, ring, ratio = 3.5, bite = 2.2) {
    const { node, end } = envelope(to, when, 0.004, 0, ring, peak);
    const carrier = osc('sine', hz(note), node, when, end);
    const bend = ctx.createGain();
    bend.gain.setValueAtTime(hz(note) * bite, when);
    bend.gain.exponentialRampToValueAtTime(0.01, when + ring * 0.4);
    bend.connect(carrier.frequency);
    osc('sine', hz(note) * ratio, bend, when, end);
    return node;
  }
  /** Brass: detuned saws behind a filter that opens as the player leans in. */
  function brass(to, note, when, long, peak, open, attack = 0.03) {
    const { node, end } = envelope(to, when, attack, long * 0.7, long * 0.5 + 0.08, peak);
    const f = filter('lowpass', 200, 1.2, node);
    f.frequency.setValueAtTime(open * 0.3, when);
    f.frequency.exponentialRampToValueAtTime(open, when + attack + 0.05);
    f.frequency.exponentialRampToValueAtTime(open * 0.4, end);
    for (const detune of [-9, 7]) osc('sawtooth', hz(note), f, when, end, detune);
    return node;
  }
  /** Struck metal: a handful of pitches that have nothing to do with each other. */
  function metal(to, when, base, ring, peak) {
    const { node, end } = envelope(to, when, 0.002, 0, ring, peak);
    const f = filter('bandpass', base * 3.1, 1.4, node);
    for (const r of [1, 1.47, 2.09, 2.56, 3.39]) osc('square', base * r, f, when, end);
    return node;
  }

  const VOICES = {
    pad(notes, when, long) {
      for (const [i, note] of notes.entries()) {
        const { node, end } = envelope(tone, when, long * 0.25, long * 0.6, long * 0.4, 0.045);
        const f = filter('lowpass', 750 + i * 260, 0.6, node);
        for (const detune of [-11, 0, 11]) osc('sawtooth', hz(note), f, when, end, detune);
        node.connect(room);
      }
    },
    run([note], when, _, soft) {
      const node = bell(tone, note, when, soft ? 0.07 : 0.11, 0.42, 3.01, 1.6);
      node.connect(echo);
    },
    bells([note], when, long) {
      const node = bell(tone, note + 12, when, 0.15, Math.max(0.9, long), 3.5, 2.6);
      node.connect(room);
      node.connect(echo);
    },
    bass([note], when, long) {
      brass(duck, note, when, long, 0.26, 620);
      const { node, end } = envelope(duck, when, 0.01, long * 0.5, 0.16, 0.22);
      osc('sine', hz(note), node, when, end);
    },
    reed(notes, when, long) {
      for (const note of notes) brass(tone, note, when, long * 0.7, 0.05, 1700, 0.02).connect(room);
    },
    lead([note], when, long) {
      if (!glide) {
        const f = filter('lowpass', 3000, 0.8, duck);
        f.connect(room);
        f.connect(echo);
        const node = ctx.createGain();
        node.gain.value = 0.0001;
        node.connect(f);
        const voices = [
          ['triangle', 0],
          ['sawtooth', 6],
        ].map(([type, detune], i) => {
          const part = ctx.createGain();
          part.gain.value = i ? 0.22 : 1;
          part.connect(node);
          const o = ctx.createOscillator();
          o.type = type;
          o.detune.value = detune;
          o.frequency.setValueAtTime(hz(note), when);
          o.connect(part);
          o.start(when);
          return o;
        });
        const wobble = ctx.createGain();
        wobble.gain.value = 14;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5.6;
        lfo.connect(wobble);
        for (const o of voices) wobble.connect(o.detune);
        lfo.start(when);
        glide = { node, voices, stop: end => [...voices, lfo].forEach(o => o.stop(end)) };
      }
      for (const o of glide.voices) o.frequency.setTargetAtTime(hz(note), when, 0.035);
      glide.node.gain.setTargetAtTime(0.15, when, 0.03);
      glide.node.gain.setTargetAtTime(0.0001, when + long * 0.88, 0.09);
      // Let go after a long rest, so that an idle voice costs nothing.
      glide.end = when + long + 4;
    },
    piston(_, when, __, soft) {
      const { node, end } = envelope(music, when, 0.003, 0.02, 0.26, soft ? 0.32 : 0.62);
      const o = osc('sine', 150, node, when, end);
      o.frequency.exponentialRampToValueAtTime(44, when + 0.11);
      const low = soft ? 0.75 : 0.45;
      duck.gain.cancelScheduledValues(when);
      duck.gain.setValueAtTime(low, when);
      duck.gain.linearRampToValueAtTime(1, when + 0.24);
    },
    clank(_, when, __, soft) {
      const { node, end } = envelope(music, when, 0.002, 0.01, 0.17, soft ? 0.09 : 0.24);
      noise(filter('bandpass', 1900, 0.8, node), when, end);
      osc('triangle', 190, node, when, end).frequency.exponentialRampToValueAtTime(110, end);
      node.connect(room);
    },
    steam(_, when, __, soft) {
      const { node, end } = envelope(music, when, 0.012, 0.03, 0.12, soft ? 0.03 : 0.065);
      noise(filter('highpass', 6200, 0.5, node), when, end);
    },
    tick(_, when, __, soft) {
      const { node, end } = envelope(music, when, 0.001, 0, 0.028, soft ? 0.045 : 0.1);
      noise(filter('bandpass', soft ? 3900 : 5200, 5, node), when, end);
    },
    anvil(_, when) {
      metal(music, when, 520, 0.5, 0.1).connect(room);
    },
  };

  const sixteenth = () => 60 / track.bpm / 4;
  /** Play everything that is due before `end`. */
  function schedule(end) {
    while (due < end) {
      if (glide && glide.end < due) {
        glide.stop(due + 0.1);
        glide = undefined;
      }
      const now = at(track, step);
      chord = now.chord;
      const late = step % 2 ? sixteenth() * track.swing : 0;
      for (const { voice, notes, long, soft } of now.sounds)
        VOICES[voice](notes, due + late, long * sixteenth(), soft);
      due += sixteenth();
      step++;
    }
  }

  function begin() {
    step = 0;
    due = ctx.currentTime + 0.08;
    clearInterval(timer);
    // A page in the background may only wake once a second.
    timer = setInterval(() => {
      if (due < ctx.currentTime) due = ctx.currentTime + 0.05;
      schedule(ctx.currentTime + (document.hidden ? 1.4 : 0.16));
    }, 40);
  }

  function sync() {
    if (!ctx && !musicOn && !effectsOn) return;
    if (!out) build();
    if (musicOn || effectsOn) ctx.resume();
    const now = ctx.currentTime;
    music.gain.setTargetAtTime(musicOn ? 0.85 : 0, now, 0.12);
    effects.gain.setTargetAtTime(effectsOn ? 2.4 : 0, now, 0.02);
    out.gain.setTargetAtTime(volume, now, 0.03);
    if (musicOn && !timer) begin();
    if (!musicOn && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  // Effects ---------------------------------------------------------------------------------
  /** Notes of the chord that is playing, so that the ship is always in tune with itself. */
  const inKey = (n, up = 1) => chord[1 + (n % 3)] + 12 * (up + Math.floor(n / 3));
  const both = node => node.connect(room);
  const EFFECTS = {
    hover(now) {
      bell(effects, inKey(4), now, 0.05, 0.06, 2, 0.6);
    },
    press(now) {
      metal(effects, now, 330, 0.07, 0.12);
      bell(effects, inKey(2), now + 0.02, 0.09, 0.22, 2, 1);
    },
    turn(now) {
      // A ratchet under a rush of air.
      for (let i = 0; i < 9; i++) metal(effects, now + i * (0.045 + i * 0.004), 210 + i * 14, 0.04, 0.05); // prettier-ignore
      const { node, end } = envelope(effects, now, 0.25, 0.05, 0.6, 0.1);
      const f = filter('bandpass', 300, 1.5, node);
      f.frequency.exponentialRampToValueAtTime(2200, now + 0.35);
      f.frequency.exponentialRampToValueAtTime(260, end);
      noise(f, now, end);
    },
    ignite(now) {
      const { node, end } = envelope(effects, now, 1.1, 0.2, 1.3, 0.1);
      const f = filter('lowpass', 120, 6, node);
      f.frequency.exponentialRampToValueAtTime(3600, now + 1.3);
      for (const d of [-12, 0, 9])
        osc('sawtooth', 36, f, now, end, d).frequency.exponentialRampToValueAtTime(146, now + 1.2);
      for (let i = 0; i < 4; i++) both(bell(effects, inKey(i), now + 1.15 + i * 0.07, 0.07, 1.4));
      EFFECTS.vent(now + 0.95);
    },
    vent(now) {
      const { node, end } = envelope(effects, now, 0.02, 0.12, 0.7, 0.08);
      const f = filter('highpass', 1800, 0.6, node);
      f.frequency.exponentialRampToValueAtTime(6500, end);
      noise(f, now, end);
    },
    /** A tool call leaves: each kind of tool has a note. */
    launch(now, kind = 0) {
      const node = bell(effects, inKey(kind), now, 0.1, 0.5, 2.01, 2);
      both(node);
      const zip = envelope(effects, now, 0.01, 0, 0.16, 0.03);
      osc('sawtooth', 300, zip.node, now, zip.end).frequency.exponentialRampToValueAtTime(1700, zip.end); // prettier-ignore
    },
    arrive(now, kind = 0) {
      bell(effects, inKey(kind) + 12, now, 0.15, 0.4, 3.5, 1);
    },
    fail(now) {
      for (const [i, n] of [58, 57, 51].entries())
        brass(effects, n, now + i * 0.06, 0.16, 0.07, 900);
    },
    shield(now) {
      both(metal(effects, now, 410, 1.1, 0.12));
      both(metal(effects, now, 268, 1.5, 0.1));
      const { node, end } = envelope(effects, now, 0.004, 0.02, 0.4, 0.2);
      osc('sine', 120, node, now, end).frequency.exponentialRampToValueAtTime(38, end);
    },
    clear(now) {
      for (let i = 0; i < 4; i++) both(bell(effects, inKey(i), now + i * 0.06, 0.09, 0.6));
    },
    breach(now) {
      for (let i = 0; i < 3; i++) {
        brass(effects, 57, now + i * 0.36, 0.14, 0.09, 1500);
        brass(effects, 51, now + i * 0.36 + 0.17, 0.14, 0.09, 1500);
      }
      const { node, end } = envelope(effects, now, 0.004, 0.08, 1.1, 0.24);
      const f = filter('lowpass', 900, 1, node);
      f.frequency.exponentialRampToValueAtTime(60, end);
      noise(f, now, end);
      both(node);
    },
    approach(now) {
      const { node, end } = envelope(effects, now, 1.2, 0.1, 0.4, 0.07);
      osc('sawtooth', 55, filter('lowpass', 500, 4, node), now, end).frequency.exponentialRampToValueAtTime(112, end); // prettier-ignore
    },
    star(now, n = 0) {
      const node = bell(effects, inKey(n % 6, 2), now, 0.1, 1.5, 3.5, 1.4);
      both(node);
      node.connect(echo);
    },
    load(now, n = 0) {
      metal(effects, now, 240, 0.12, 0.14);
      both(bell(effects, inKey(n), now + 0.03, 0.1, 0.6, 2.01, 1.4));
    },
  };

  const last = {};
  return {
    tracks: TRACKS,
    setMusic(on) {
      musicOn = on;
      sync();
    },
    setEffects(on) {
      effectsOn = on;
      sync();
    },
    setVolume(value) {
      volume = value;
      sync();
    },
    choose(i) {
      track = TRACKS[i];
      if (timer) begin();
    },
    /** How hard the ship is working, 0 to 1. The music gets brighter with it. */
    setDrive(amount) {
      if (out) tone.frequency.setTargetAtTime(2600 + amount * 8000, ctx.currentTime, 1.5);
    },
    play(name, detail) {
      if (!effectsOn || ctx?.state !== 'running') return;
      const now = ctx.currentTime;
      // Ten calls in one moment are one sound, not ten times the volume.
      if (now - (last[name] ?? -1) < 0.05) return;
      last[name] = now;
      EFFECTS[name](now + 0.005, detail);
    },
    /** How loud each band is now, 0 to 255, low to high. Undefined while there is no sound. */
    listen() {
      if (!out || ctx.state !== 'running' || !(musicOn || effectsOn)) return;
      meter.getByteFrequencyData(levels);
      return levels;
    },
  };
}
