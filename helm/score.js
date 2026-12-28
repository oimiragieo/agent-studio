// The music, as data. A bar is written in eighths: a note starts, `-` holds it, `.` is silence.
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** `C#5` as a MIDI number, 73. */
export function midi(name) {
  const [, letter, bend, octave] = /^([A-G])([#b]?)(\d)$/.exec(name);
  return STEP[letter] + { '#': 1, b: -1, '': 0 }[bend] + 12 * (Number(octave) + 1);
}

/** A tune as one list of `{ note, at, long }` for each bar, counted in sixteenths. */
export function tune(text) {
  let last;
  return text
    .trim()
    .split(/\s*\|\s*/)
    .map(bar => {
      const notes = [];
      bar.split(/\s+/).forEach((mark, i) => {
        if (mark === '-') last.long += 2;
        else if (mark !== '.') notes.push((last = { note: midi(mark), at: i * 2, long: 2 }));
      });
      return notes;
    });
}

const chords = text =>
  text
    .trim()
    .split(/\s*\|\s*/)
    .map(bar => bar.split(/\s+/).map(midi));

// In a pattern, `x` strikes, `o` strikes softly. In a run or a bass, a digit is a note of the chord.
export const TRACKS = [
  {
    name: 'Brass Voltage',
    mood: 'driving',
    bpm: 112,
    bar: 16,
    swing: 0.16,
    parts: {
      a: {
        chords: chords(`D3 A3 D4 F4 | D3 A3 D4 F4 | Bb2 F3 Bb3 D4 | F2 C4 F4 A4
          | G2 D4 G4 Bb4 | G2 D4 G4 Bb4 | A2 E4 A4 C#5 | A2 E4 G4 C#5`),
        lead: tune(`A4 - D5 - F5 - E5 D5 | A4 - - - . . A4 C5 | D5 - - Bb4 F4 - Bb4 D5
          | C5 - - - A4 - - . | Bb4 - D5 - G5 - F5 D5 | D5 - - Bb4 G4 - Bb4 D5
          | C#5 - - E5 A5 - G5 E5 | C#5 - - - . . . .`),
      },
      b: {
        chords: chords(`Bb2 F3 Bb3 D4 | C3 G3 C4 E4 | D3 A3 D4 F4 | F2 C4 F4 A4
          | G2 D4 G4 Bb4 | Bb2 F3 Bb3 D4 | A2 E4 A4 C#5 | A2 E4 G4 C#5`),
        lead: tune(`F5 - - D5 Bb4 - D5 F5 | E5 - - C5 G4 - C5 E5 | D5 - F5 - A5 - - F5
          | C5 - - - A4 - C5 - | Bb4 - D5 - G5 - - A5 | Bb5 - - A5 F5 - D5 -
          | E5 - - - C#5 - E5 - | A5 - - - - - . .`),
      },
    },
    form: [
      ['a', 'pad run tick'],
      ['a', 'pad run tick bass piston'],
      ['a', 'pad run tick bass piston clank steam lead'],
      ['b', 'pad run tick bass piston clank steam lead anvil'],
      ['a', 'pad run tick bass'],
      ['b', 'pad run tick bass piston clank steam anvil'],
      ['b', 'pad run tick bass piston clank steam lead anvil'],
    ],
    run: '0212321242325321',
    bass: '0..0..0.0..0..1.',
    piston: 'x...x...x...x..o',
    clank: '....x.......x..o',
    steam: '..x...x...x...x.',
    tick: 'xooxoxooxooxoxoo',
    anvil: '......x.......x.',
  },
  {
    name: 'Clockwork Waltz',
    mood: 'playful',
    bpm: 144,
    bar: 12,
    swing: 0,
    parts: {
      a: {
        chords: chords(`G2 D4 G4 Bb4 | D3 A3 C4 F#4 | G2 D4 G4 Bb4 | G2 D4 G4 Bb4
          | C3 G3 C4 Eb4 | G2 D4 G4 Bb4 | D3 A3 C4 F#4 | D3 A3 C4 F#4`),
        lead: tune(`D5 - Bb4 - G4 - | F#4 - A4 - C5 - | Bb4 - - A4 G4 A4 | Bb4 - D5 - - -
          | Eb5 - C5 - G4 - | D5 - Bb4 - G4 - | A4 - C5 - F#4 - | A4 - - - D5 -`),
      },
      b: {
        chords: chords(`G2 D4 G4 Bb4 | Bb2 F3 Bb3 D4 | Eb3 G3 Bb3 Eb4 | C3 G3 C4 Eb4
          | G2 D4 G4 Bb4 | D3 A3 C4 F#4 | G2 D4 G4 Bb4 | G2 D4 G4 Bb4`),
        lead: tune(`G5 - F5 - D5 - | F5 - D5 - Bb4 - | G5 - Eb5 - Bb4 - | Eb5 - - D5 C5 -
          | Bb4 - D5 - G5 - | F#5 - - - A4 C5 | Bb4 - - A4 G4 - | G4 - - - - .`),
      },
    },
    form: [
      ['a', 'reed bass tick'],
      ['a', 'reed bass tick bells'],
      ['b', 'reed bass tick bells steam'],
      ['a', 'reed bass tick lead piston steam'],
      ['b', 'reed bass tick lead bells piston steam anvil'],
      ['a', 'run tick pad'],
      ['b', 'run tick pad bells bass'],
    ],
    run: '013231013232',
    reed: '....x...x...',
    bass: '0...........',
    piston: 'x...........',
    clank: '............',
    steam: '....o...x...',
    tick: 'x.o.x.o.x.o.',
    anvil: '........x...',
  },
  {
    name: 'Aether Drift',
    mood: 'calm',
    bpm: 76,
    bar: 16,
    swing: 0,
    parts: {
      a: {
        chords: chords(`E2 B3 D#4 G#4 | E2 B3 D#4 G#4 | C#3 G#3 B3 E4 | C#3 G#3 B3 E4
          | A2 E3 G#3 C#4 | A2 E3 B3 D#4 | B2 F#3 B3 E4 | B2 F#3 B3 D#4`),
        lead: tune(`G#5 - - - - - F#5 - | D#5 - - - - - - - | E5 - - - B4 - - - | - - - - . . . .
          | C#5 - - - E5 - - - | D#5 - - - - - B4 - | F#5 - - - E5 - - - | D#5 - - - - - - .`),
      },
      b: {
        chords: chords(`A2 E3 G#3 C#4 | A2 E3 G#3 C#4 | F#2 C#4 E4 A4 | F#2 C#4 E4 A4
          | C#3 G#3 B3 E4 | E2 B3 E4 G#4 | B2 F#3 B3 E4 | B2 F#3 B3 D#4`),
        lead: tune(`B5 - - - - - G#5 - | E5 - - - - - - - | A5 - - - G#5 - E5 - | C#5 - - - - - - -
          | G#5 - - - B5 - - - | G#5 - - - E5 - - - | F#5 - - - - - - - | D#5 - - - - - - .`),
      },
    },
    form: [
      ['a', 'pad'],
      ['a', 'pad run'],
      ['b', 'pad run lead bass'],
      ['a', 'pad run lead bass tick piston'],
      ['b', 'pad bells bass tick piston'],
    ],
    run: '0.1.3.2.1.3.2.1.',
    bass: '0.........0.....',
    piston: 'x.........o.....',
    clank: '................',
    steam: '................',
    tick: '..o...o...o...o.',
    anvil: '................',
  },
];

/** Everything that sounds on one sixteenth of a track, as `{ voice, notes, long, soft }`. */
export function at(track, step) {
  const bars = Math.floor(step / track.bar);
  const s = step % track.bar;
  const bar = bars % 8;
  const [part, playing] = track.form[Math.floor(bars / 8) % track.form.length];
  const { chords, lead } = track.parts[part];
  const chord = chords[bar];
  const on = new Set(playing.split(' '));
  const out = [];
  const add = (voice, notes, long, soft = false) => out.push({ voice, notes, long, soft });
  if (on.has('pad') && s === 0) add('pad', chord.slice(1), track.bar);
  if (on.has('run') && track.run[s] !== '.') {
    const n = Number(track.run[s]);
    add('run', [chord[1 + (n % 3)] + 12 * (1 + Math.floor(n / 3))], 1, s % 4 !== 0);
  }
  if (on.has('bass') && track.bass[s] !== '.')
    add('bass', [chord[0] + (track.bass[s] === '1' ? 7 : 0)], 3);
  if (on.has('reed') && track.reed[s] === 'x') add('reed', chord.slice(1), 2);
  for (const { note, at, long } of lead[bar])
    if (at === s)
      for (const voice of ['lead', 'bells']) if (on.has(voice)) add(voice, [note], long);
  for (const drum of ['piston', 'clank', 'steam', 'tick', 'anvil']) {
    const mark = track[drum][s];
    if (on.has(drum) && mark !== '.') add(drum, [], 1, mark === 'o');
  }
  return { chord, sounds: out };
}
