// Three small sounds, made on the spot. Silent until someone asks for sound.
let audio;

export function setSound(on) {
  if (on) audio ??= new AudioContext();
  if (on) audio.resume();
  else audio?.suspend();
}

function tone(type, from, to, seconds, volume, delay = 0) {
  const at = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

const SOUNDS = {
  lever() {
    tone('square', 190, 70, 0.09, 0.08);
    tone('triangle', 900, 300, 0.05, 0.07, 0.07);
  },
  whistle() {
    for (const f of [740, 880, 1109]) tone('sine', f * 0.97, f, 0.55, 0.035);
  },
  crash() {
    for (let i = 0; i < 7; i++) tone('sawtooth', 160 - i * 14, 32, 0.5, 0.06, i * 0.045);
  },
};

export const play = name => {
  if (audio?.state === 'running') SOUNDS[name]();
};
