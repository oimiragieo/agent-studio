import assert from 'node:assert/strict';
import { test } from 'node:test';
import { constellations } from '../helm/stars.js';

const make = (project, count, first = 0) =>
  Array.from({ length: count }, (_, i) => ({
    project,
    // A chain, so that near in the sky can be compared with near in the notes.
    links: i ? [first + i - 1] : [],
  }));
const away = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('every note gets a place inside its own constellation, and none of them overlap', () => {
  const notes = [...make('big', 120), ...make('small', 9, 120), ...make('one', 1, 129)];
  const { stars, groups } = constellations(notes, 60, 28);
  assert.deepEqual(
    groups.map(g => [g.name, g.members.length]),
    [
      ['big', 120],
      ['small', 9],
      ['one', 1],
    ]
  );
  for (const g of groups) {
    for (const i of g.members) assert.ok(away(stars[i], g) <= g.radius + 1e-9);
    for (const o of groups) if (o !== g) assert.ok(away(o, g) > o.radius + g.radius);
  }
  assert.ok(stars.every(s => Math.abs(s.x) <= 30 && Math.abs(s.y) <= 14));
  assert.deepEqual(constellations(notes, 60, 28).stars, stars);
});

test('linked notes stand closer together than others', () => {
  const { stars } = constellations(make('chain', 60), 60, 28);
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  const linked = stars.slice(1).map((s, i) => away(s, stars[i]));
  const others = stars.slice(30).map((s, i) => away(s, stars[i]));
  assert.ok(mean(linked) < mean(others) * 0.7, `${mean(linked)} against ${mean(others)}`);
});

test('an empty memory is an empty sky', () => {
  assert.deepEqual(constellations([], 60, 28), { stars: [], groups: [] });
});
