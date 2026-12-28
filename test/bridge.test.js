// The Bridge without a browser: a page and a world just real enough to lock on to a pod.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../helm/vendor/three.js';

const context = new Proxy({}, { get: () => () => context, set: () => true });
class Element {
  textContent = '';
  children = [];
  dataset = {};
  style = { setProperty() {} };
  attributes = {};
  listeners = {};
  classList = { toggle() {}, add() {}, remove() {} };
  getContext = () => context;
  append(...nodes) {
    for (const node of nodes) this.children.push(Object.assign(node, { parent: this }));
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  prepend(node) {
    this.children.unshift(Object.assign(node, { parent: this }));
  }
  remove() {
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
  }
  set innerHTML(html) {
    this.append(...(html.match(/<\w/g) ?? []).map(() => new Element()));
  }
  get lastElementChild() {
    return this.children.at(-1);
  }
  querySelector = () => new Element();
  after() {}
  removeAttribute() {}
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  addEventListener(name, run) {
    this.listeners[name] = run;
  }
}
let feed;
const media = { matches: false, addEventListener() {} };
Object.assign(globalThis, {
  document: {
    hidden: true,
    createElement: () => new Element(),
    createElementNS: () => new Element(),
  },
  matchMedia: () => media,
  requestAnimationFrame() {},
  EventSource: class {
    constructor() {
      feed = this;
    }
  },
});
const { createBridge } = await import('../helm/bridge.js');

/** The Bridge with these sessions on it, and what it shows. */
function bridge(...sessions) {
  const parts = {};
  const $ = name => (parts[name] ??= new Element());
  const ticks = [];
  const nothing = () => {};
  const world = {
    stations: { bridge: new THREE.Group() },
    onTick: run => ticks.push(run),
    look: (_, view) => (world.followed = view),
    project: () => undefined,
    ripple: nothing,
    burst: nothing,
    alarm: nothing,
  };
  const sound = { play: nothing, setDrive: nothing };
  const station = createBridge({ world, sound, $ });
  let calls = 0;
  const hear = event => feed.onmessage({ data: JSON.stringify(event) });
  const call = (session, more) =>
    hear({ kind: 'call', session, name: session, tool: 'Read', label: 'a.js', id: `c${calls++}`, past: true, ...more }); // prettier-ignore
  for (const session of sessions) call(session);
  return {
    ...station,
    hear,
    call,
    $,
    tick: () => ticks.forEach(run => run(1, 1, 0)),
    rows: () => $('#board').children.filter(row => !row.hidden).map(row => row.session), // prettier-ignore
    crew: () => $('#crew').children.map(b => b.children[0].textContent),
    says: () => $('#crew').children.map(b => b.children[1].textContent),
    pressed: () => $('#crew').children.filter(b => b.attributes['aria-pressed'] === 'true').map(b => b.children[0].textContent), // prettier-ignore
    following: () => Boolean(world.followed),
  };
}

test('locking on follows a pod and shows only its calls, until you let go', () => {
  const ship = bridge('one', 'two');
  ship.lock('one');
  assert.deepEqual([ship.following(), ship.pressed(), ship.rows()], [true, ['one'], ['one']]);
  ship.lock('two');
  assert.deepEqual([ship.following(), ship.pressed(), ship.rows()], [true, ['two'], ['two']]);
  ship.lock('two');
  assert.deepEqual([ship.following(), ship.pressed(), ship.rows()], [false, [], ['two', 'one']]);
});

test('the pod you are locked on to stays when more sessions arrive than there is room for', () => {
  const ship = bridge('one', 'two', 'three', 'four', 'five', 'six');
  ship.lock('one');
  ship.call('seven');
  assert.deepEqual(ship.pressed(), ['one']);
  assert.equal(ship.crew().length, 6);
  assert.ok(ship.crew().includes('seven'));
});

test('a pod that has left cannot be locked on to', () => {
  const ship = bridge('1', '2', '3', '4', '5', '6', '7');
  const [gone] = ['1', '2', '3', '4', '5', '6', '7'].filter(s => !ship.crew().includes(s));
  ship.lock(gone);
  assert.deepEqual([ship.following(), ship.pressed()], [false, []]);
});

test('an agent flies with the session that started it, and does not change what that is doing', () => {
  const ship = bridge('one');
  const time = new Date().toISOString();
  ship.call('one', { id: 'q', tool: 'AskUserQuestion', time, past: undefined });
  ship.call('one', { id: 'x', tool: 'Grep', agent: 'agent-1', time, past: undefined });
  ship.tick();
  assert.deepEqual(ship.crew(), ['one']);
  assert.match(ship.says()[0], /Needs you, 1 agent$/);
});

test('only trouble shows what was stopped or failed, and says so when there is none', () => {
  const ship = bridge('one');
  ship.$('#trouble').listeners.click({ currentTarget: new Element() });
  assert.deepEqual([ship.rows(), ship.$('#quiet').hidden], [[], false]);
  ship.call('one', { verdict: { gate: 'wipe', why: 'It deletes everything.' } });
  assert.deepEqual([ship.rows(), ship.$('#quiet').hidden], [['one'], true]);
});
