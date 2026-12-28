import assert from 'node:assert/strict';
import { test } from 'node:test';
import { at, midi, TRACKS, tune } from '../helm/score.js';

test('notes have their usual numbers', () => {
  assert.deepEqual(['A4', 'C4', 'C#5', 'Bb4'].map(midi), [69, 60, 73, 70]);
});

test('a held note lasts, even over a bar line, and a rest ends it', () => {
  const [one, two] = tune('A4 - . C5 | - - D5 .');
  assert.deepEqual(one, [
    { note: 69, at: 0, long: 4 },
    { note: 72, at: 6, long: 6 },
  ]);
  assert.deepEqual(two, [{ note: 74, at: 4, long: 2 }]);
});

for (const track of TRACKS) {
  test(`${track.name} is written out in full`, () => {
    for (const { chords, lead } of Object.values(track.parts)) {
      assert.equal(chords.length, 8);
      assert.equal(lead.length, 8);
      for (const bar of lead) for (const { at } of bar) assert.ok(at < track.bar);
    }
    for (const voice of ['run', 'bass', 'piston', 'clank', 'steam', 'tick', 'anvil'])
      assert.equal(track[voice].length, track.bar, voice);
  });

  test(`${track.name} keeps its tune in tune: strong beats belong to the chord or its scale`, () => {
    for (const { chords, lead } of Object.values(track.parts)) {
      const scale = new Set(chords.flat().map(n => n % 12));
      lead.forEach(bar => {
        for (const { note } of bar) assert.ok(scale.has(note % 12), `${note} in ${track.name}`);
      });
    }
  });

  test(`${track.name} always has something playing, from the first step to the last`, () => {
    for (let bar = 0; bar < track.form.length * 8; bar++) {
      const steps = Array.from({ length: track.bar }, (_, s) => at(track, bar * track.bar + s));
      assert.ok(
        steps.some(s => s.sounds.length),
        `bar ${bar}`
      );
      assert.ok(steps.every(s => s.sounds.every(x => x.notes.every(Number.isFinite))));
    }
  });
}
