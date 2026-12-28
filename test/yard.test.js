import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../yard/vendor/three.js';
import { judge } from '../src/gates.js';
import { DECK } from '../yard/deck.js';
import { KINDS, kindOf, wagon } from '../yard/stock.js';
import { Route } from '../yard/track.js';

test('a vehicle on a loop comes back to where it started, facing the same way', () => {
  const loop = new Route([[-9, 9], [9, 9], [9, -9], [-9, -9]], true); // prettier-ignore
  const [here, later] = [new THREE.Object3D(), new THREE.Object3D()];
  for (const d of [0, 7, loop.length - 0.1]) {
    loop.place(here, d);
    loop.place(later, d + 3 * loop.length);
    assert.ok(here.position.distanceTo(later.position) < 1e-6);
    assert.ok(Math.abs(here.rotation.y - later.rotation.y) < 1e-6);
  }
});

test('vehicles face the way they travel', () => {
  const straight = new Route([[0, 0], [5, 0], [10, 0]]); // prettier-ignore
  const wagon = new THREE.Object3D();
  straight.place(wagon, 4);
  assert.ok(Math.abs(wagon.rotation.y) < 1e-6);
  assert.ok(Math.abs(wagon.position.x - 4) < 0.05);
});

test('every tool has a wagon', () => {
  const expected = {
    Bash: 'coal',
    Read: 'mail',
    MultiEdit: 'timber',
    mcp__Exa__web_search_exa: 'tank',
    Agent: 'coach',
    TodoWrite: 'van',
    Skill: 'van',
  };
  for (const [tool, kind] of Object.entries(expected)) assert.equal(kindOf(tool), kind, tool);
  assert.equal(kindOf(undefined), 'van');
});

test('a wagon stays cheap to draw, and wagons of a kind share their geometry', () => {
  for (const kind of Object.keys(KINDS)) {
    let meshes = 0;
    const [one, two] = [wagon(kind), wagon(kind)];
    one.traverse(node => (meshes += node.isMesh ? 1 : 0));
    assert.ok(meshes <= 12, `${kind} is ${meshes} meshes`);
    assert.equal(one.children[0].geometry ?? one.axles[0].children[0].geometry, two.children[0].geometry ?? two.axles[0].children[0].geometry); // prettier-ignore
    assert.equal(one.axles.length, 2);
    one.setState('failed');
    assert.equal(two.state, undefined);
  }
});

test('the deck agrees with the gates: a card has a note exactly when nothing stops it', () => {
  for (const { command, note } of DECK) {
    const facts = { tool: 'Bash', input: { command }, uncommitted: () => 3 };
    assert.equal(judge('PreToolUse', facts) === undefined, Boolean(note), command);
  }
  for (const safe of [true, false])
    assert.ok(DECK.filter(c => Boolean(c.note) === safe).length >= 5);
});
