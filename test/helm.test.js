import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judge } from '../src/gates.js';
import { KINDS, kindOf } from '../helm/core.js';
import { DECK } from '../helm/deck.js';

test('every tool has a colour', () => {
  const expected = {
    Bash: 'shell',
    Read: 'read',
    MultiEdit: 'write',
    mcp__Exa__web_search_exa: 'web',
    Agent: 'crew',
    TodoWrite: 'other',
    Skill: 'other',
  };
  for (const [tool, kind] of Object.entries(expected)) assert.equal(kindOf(tool), kind, tool);
  assert.ok(kindOf(undefined) in KINDS);
});

test('the deck agrees with the gates: a card has a note exactly when nothing stops it', () => {
  for (const { command, note } of DECK) {
    const facts = { tool: 'Bash', input: { command }, uncommitted: () => 3 };
    assert.equal(judge('PreToolUse', facts) === undefined, Boolean(note), command);
  }
  for (const safe of [true, false])
    assert.ok(DECK.filter(c => Boolean(c.note) === safe).length >= 5);
});
