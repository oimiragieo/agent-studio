// The Line without a browser: a page and a world just real enough to ride a train in.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const context = new Proxy({}, { get: () => () => context });
class Element {
  textContent = '';
  children = [];
  dataset = {};
  style = { setProperty() {} };
  attributes = {};
  listeners = {};
  classList = { toggle() {} };
  getContext = () => context;
  append(...nodes) {
    for (const node of nodes) this.children.push(Object.assign(node, { parent: this }));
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
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }
  addEventListener(name, run) {
    this.listeners[name] = run;
  }
}
let feed;
const media = { matches: false, addEventListener: (_, run) => (media.change = run), change() {} };
Object.assign(globalThis, {
  document: { createElement: () => new Element(), hidden: true },
  matchMedia: () => media,
  EventSource: class {
    constructor() {
      feed = this;
    }
  },
});
const { createLine } = await import('../yard/line.js');

/** The Line with these sessions on it, and what it shows. */
function line(...sessions) {
  const parts = {};
  const $ = name => (parts[name] ??= new Element());
  const world = {
    scene: { add() {} },
    signal: {},
    onTick() {},
    puff() {},
    tween: () => new Promise(() => {}),
    ride: engine => (world.ridden = engine),
  };
  const railway = createLine(world, $);
  let calls = 0;
  const call = (session, more) =>
    feed.onmessage({
      data: JSON.stringify({ kind: 'call', session, name: session, tool: 'Read', label: 'a.js', id: `c${calls++}`, past: true, ...more }), // prettier-ignore
    });
  for (const session of sessions) call(session);
  return {
    ...railway,
    call,
    $,
    rows: () => $('#board').children.filter(row => !row.hidden).map(row => row.session), // prettier-ignore
    pressed: () => $('#trains').children.filter(b => b.attributes['aria-pressed'] === 'true').map(b => b.textContent), // prettier-ignore
    camera: () => world.ridden?.event.session,
  };
}

test('climbing onto a train follows it and shows only its calls, until you climb off', () => {
  const yard = line('one', 'two');
  yard.ride('one');
  assert.deepEqual([yard.camera(), yard.pressed(), yard.rows()], ['one', ['one'], ['one']]);
  yard.ride('two');
  assert.deepEqual([yard.camera(), yard.pressed(), yard.rows()], ['two', ['two'], ['two']]);
  yard.ride('two');
  assert.deepEqual([yard.camera(), yard.pressed(), yard.rows()], [undefined, [], ['two', 'one']]);
});

test('a stopped wagon left by a session that has gone has no train to climb onto', () => {
  const yard = line('old', 'a', 'b', 'c', 'd');
  yard.ride('old');
  assert.deepEqual([yard.camera(), yard.pressed(), yard.rows()], [undefined, [], ['d', 'c', 'b', 'a']]); // prettier-ignore
});

test('the train being ridden stays when more sessions arrive', () => {
  const yard = line('one', 'two', 'three', 'four');
  yard.ride('one');
  yard.call('five');
  assert.deepEqual([yard.camera(), yard.pressed()], ['one', ['one']]);
  assert.deepEqual(yard.$('#trains').children.map(b => b.textContent), ['one', 'three', 'four', 'five']); // prettier-ignore
});

test('coming to the Line, even from the Line, gets you off the train', () => {
  const yard = line('one', 'two');
  yard.ride('one');
  yard.show(true);
  assert.deepEqual([yard.camera(), yard.pressed(), yard.rows()], [undefined, [], ['two', 'one']]);
});

test('the panel says how to get off while a train is ridden', () => {
  const yard = line('one');
  const before = yard.$('#rides').textContent;
  yard.ride('one');
  assert.match(yard.$('#rides').textContent, /one.*get off/);
  yard.ride();
  assert.equal(yard.$('#rides').textContent, before);
});

test('two sessions in one folder can be told apart', () => {
  const yard = line();
  for (const session of ['s1', 's2', 's1']) yard.call(session, { name: 'studio' });
  assert.deepEqual(yard.$('#trains').children.map(b => b.textContent), ['studio', 'studio 2']); // prettier-ignore
  assert.deepEqual(yard.$('#board').children.map(r => r.children[2].textContent), ['studio', 'studio 2', 'studio']); // prettier-ignore
});

test('a row shows the end of a long path, and the whole of a command', () => {
  const yard = line();
  const shown = more => {
    yard.call('one', more);
    return yard.$('#board').children[0].children[0].textContent;
  };
  assert.equal(shown({ label: 'C:\\dev\\shop\\src\\cart.js' }), 'src/cart.js');
  assert.equal(shown({ tool: 'Edit', label: '/home/me/shop/src/cart.js' }), 'src/cart.js');
  assert.equal(shown({ tool: 'Bash', label: 'cat /etc/a/b' }), 'cat /etc/a/b');
  assert.equal(shown({ tool: 'Grep', label: 'a/b/c' }), 'a/b/c');
});

test('the calls of a train that leaves go with it, whatever the newcomer does first', () => {
  const yard = line('one', 'two', 'three', 'four');
  yard.call('five', { kind: 'user' });
  assert.deepEqual(yard.rows(), ['four', 'three', 'two']);
});

test('a forked session, which copies call ids, keeps its own rows', () => {
  const yard = line();
  for (const session of ['first', 'fork']) yard.call(session, { id: 'same' });
  yard.ride('fork');
  assert.deepEqual(yard.rows(), ['fork']);
});

test('a late result does not bring back a call that has left the board', () => {
  const yard = line();
  for (let i = 0; i < 8; i++) yard.call('one', { id: `n${i}`, tool: 'Bash', label: `${i}` });
  yard.call('one', { kind: 'result', id: 'n0' });
  assert.equal(yard.$('#board').children[0].children[0].textContent, '7');
});

test('the board gets shorter as soon as the window is narrow', () => {
  const yard = line('one', 'two', 'three', 'four');
  media.matches = true;
  media.change();
  media.matches = false;
  assert.equal(yard.rows().length, 3);
});

test('a call that ends at once is not still running to a screen reader', () => {
  globalThis.document.hidden = false;
  const yard = line();
  yard.call('one', { id: 'quick' });
  yard.call('one', { kind: 'result', id: 'quick' });
  globalThis.document.hidden = true;
  assert.equal(yard.$('#board').children[0].children[1].attributes['aria-label'], undefined);
});
