import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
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

test('skills of plugins that are switched on are found under their full name', t => {
  const home = join(dir, 'home');
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = home;
  t.after(() => {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
  });
  const names = () => shelves({ project: dir }).map(s => s.name);
  assert.ok(names().includes('agent-studio:pick'));

  const installs = {};
  for (const plugin of ['on', 'off']) {
    const installPath = join(home, plugin);
    mkdirSync(join(installPath, 'skills', 'cut'), { recursive: true });
    writeFileSync(join(installPath, 'skills', 'cut', 'SKILL.md'), '---\ndescription: cuts\n---\n');
    installs[`${plugin}@shop`] = [{ installPath }];
  }
  mkdirSync(join(home, 'plugins'));
  const record = join(home, 'plugins', 'installed_plugins.json');
  writeFileSync(record, JSON.stringify({ plugins: installs }));
  writeFileSync(
    join(home, 'settings.json'),
    '{"enabledPlugins":{"on@shop":true,"off@shop":false}}'
  );
  assert.ok(names().includes('on:cut'));
  assert.ok(!names().includes('off:cut'));
  writeFileSync(record, 'not json');
  assert.ok(!names().includes('on:cut'));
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

  // An agent opening a skill, or a person typing its name, is use as well.
  mkdirSync(join(dir, 'session', 'subagents'), { recursive: true });
  writeFileSync(join(dir, 'session', 'subagents', 'agent-1.jsonl'), JSON.stringify(rows[2]));
  const typed = '<command-name>/web:tdd</command-name>\n<command-args></command-args>';
  writeFileSync(path, JSON.stringify({ type: 'user', message: { content: typed } }));
  assert.deepEqual(
    [...(await skillUse([{ path }]))],
    [
      ['web:tdd', 1],
      ['tdd', 1],
    ]
  );
});

test('a mistyped option is refused instead of answered with nonsense', () => {
  const studio = fileURLToPath(new URL('../cli/studio.js', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [studio, ...args], { encoding: 'utf8' });
  for (const args of [['census', '--sessions', 'abc'], ['pick', 'x', '--limit=-5'], ['search']]) {
    const { status, stdout, stderr } = run(...args);
    assert.equal(status, 1, args.join(' '));
    assert.equal(stdout, '');
    assert.doesNotMatch(stderr, /\n {4}at /);
  }
  assert.equal(run('census', '--since', '3').status, 2);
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

  const chatty = join(dir, 'chatty.jsonl');
  const says = text => JSON.stringify({ type: 'user', message: { content: text } });
  writeFileSync(chatty, [1, 2, 3, 4, 5].map(n => says(`sqlite ${n}`)).join('\n'));
  const both = [{ path: chatty, session: 'chatty' }, files[0], files[0]];
  const found = (await search('sqlite', both)).map(h => h.session);
  assert.deepEqual(found, ['chatty', 'chatty', 'chatty', 'said', 'said']);
});
