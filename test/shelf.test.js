import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { search, skillUse, turns } from '../src/replay.js';
import { frontmatter, shelves } from '../src/shelf.js';

const dir = mkdtempSync(join(tmpdir(), 'studio-shelf-'));
after(() => rmSync(dir, { recursive: true, force: true }));

test('frontmatter reads plain, quoted and folded values', () => {
  const text =
    '---\r\nname: a\r\ndescription: >-\r\n  Use when: one\r\n  or two\r\ntools: "Read, \\"X\\""\r\nlicense: \'it\'\'s\'\r\n---\r\nbody: no';
  assert.deepEqual(frontmatter(text), {
    name: 'a',
    description: 'Use when: one or two',
    tools: 'Read, "X"',
    license: "it's",
  });
  assert.deepEqual(frontmatter('no frontmatter'), {});
});

test('the project shelf wins over a collection with the same skill', () => {
  const skill = (root, name, description) => {
    mkdirSync(join(root, name), { recursive: true });
    writeFileSync(join(root, name, 'SKILL.md'), `---\ndescription: ${description}\n---\n`);
  };
  const project = join(dir, 'app');
  const ecc = join(dir, 'ecc');
  skill(join(project, '.claude', 'skills'), 'zz-shared', 'mine');
  skill(join(ecc, 'skills'), 'zz-shared', 'theirs');
  skill(join(ecc, 'skills'), 'zz-extra', 'extra');
  const found = shelves({ project, extra: [ecc] }).filter(s => s.name.startsWith('zz-'));
  assert.deepEqual(
    found.map(s => [s.name, s.description, s.shelf]),
    [
      ['zz-shared', 'mine', 'project'],
      ['zz-extra', 'extra', ecc],
    ]
  );
});

test('transcripts split into turns with real line numbers, and skill use is counted', async () => {
  const path = join(dir, 'session.jsonl');
  const use = { type: 'tool_use', id: 'a', name: 'Skill', input: { skill: 'tdd' } };
  const rows = [
    { type: 'user', message: { content: 'one' } },
    { type: 'progress' },
    { type: 'assistant', message: { content: [use] } },
    { type: 'user', message: { content: 'two' } },
    { type: 'assistant', message: { content: [{ ...use, id: 'b' }] } },
  ];
  writeFileSync(path, rows.map(r => JSON.stringify(r)).join('\n'));
  const batches = await Array.fromAsync(turns(path));
  assert.deepEqual(
    batches.map(b => b.map(e => e.line)),
    [
      [1, 3],
      [4, 5],
    ]
  );
  assert.equal((await skillUse([{ path }])).get('tdd'), 2);
});

test('search finds what was said, not what tools printed, and hides credentials', async () => {
  const path = join(dir, 'said.jsonl');
  const key = 'gh' + 'p_' + 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW3xY5zA7';
  const rows = [
    { type: 'user', message: { content: `Keep SQLite in C:\\Data, not Postgres. Key: ${key}` } },
    { type: 'user', message: { content: [{ type: 'tool_result', content: 'sqlite postgres' }] } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'SQLite it is.' }] } },
  ];
  writeFileSync(path, rows.map(r => JSON.stringify(r)).join('\n'));
  const files = [{ path, project: 'app', session: 'said' }];
  const [hit, ...rest] = await search('postgres c:\\data', files);
  assert.equal(rest.length, 0);
  assert.equal(hit.who, 'person');
  assert.equal(hit.line, 1);
  assert.ok(!hit.quote.includes(key));
  assert.equal((await search('sqlite', files)).length, 2);
  assert.equal((await search('sqlite', files, 1)).length, 1);
  assert.deepEqual(await search(' ', files), []);
});
