import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStatus, STATES } from '../helm/status.js';

const T = Date.parse('2026-12-28T10:00:00Z');
const MIN = 60_000;
/** The state after these events, `later` milliseconds after the last. */
function after(later, ...events) {
  const status = createStatus();
  events.forEach((e, i) => status.hear({ time: new Date(T + i * 1000).toISOString(), ...e }));
  return status.now(T + (events.length - 1) * 1000 + later).state;
}
const call = (id, tool = 'Bash') => ({ kind: 'call', id, tool });
const result = id => ({ kind: 'result', id });

test('a question to a person is not work in progress, however long it waits', () => {
  assert.equal(after(1000, call('a', 'AskUserQuestion')), 'asking');
  assert.equal(after(300 * MIN, call('a', 'AskUserQuestion')), 'asking');
  assert.equal(after(0, call('a', 'AskUserQuestion'), result('a')), 'thinking');
});

test('a call that never answers stops counting as running', () => {
  assert.equal(after(1000, call('a')), 'running');
  assert.equal(after(5 * MIN, call('a')), 'silent');
  assert.equal(after(60 * MIN, call('a')), 'asleep');
});

test('with several calls open, one result does not end the work', () => {
  assert.equal(after(0, call('a'), call('b'), result('a')), 'running');
});

test('speaking last hands the turn to the person, once it is clear nothing follows', () => {
  assert.equal(after(1000, { kind: 'text' }), 'thinking');
  assert.equal(after(MIN, { kind: 'text' }), 'done');
});

test('speaking again clears what was left open', () => {
  assert.equal(after(0, call('a'), { kind: 'user' }), 'thinking');
});

test('every state has its own mark', () => {
  assert.equal(new Set(Object.values(STATES).map(s => s.mark)).size, Object.keys(STATES).length);
});
