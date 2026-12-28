import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { folder, label } from '../src/live.js';
import { serve } from '../src/serve.js';

const home = mkdtempSync(join(tmpdir(), 'studio-serve-'));
process.env.CLAUDE_CONFIG_DIR = home;
const transcript = join(home, 'projects', 'app', 'session.jsonl');
const token = 'gh' + 'p_' + 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW3xY5zA7';

const row = (type, ...content) => JSON.stringify({ type, message: { content } }) + '\n';
const call = (id, command) =>
  row('assistant', { type: 'tool_use', id, name: 'Bash', input: { command } });
const result = (id, failed) =>
  row('user', { type: 'tool_result', tool_use_id: id, is_error: failed });

let server;
let port;
before(async () => {
  mkdirSync(join(home, 'projects', 'app'), { recursive: true });
  writeFileSync(
    transcript,
    row('user', { type: 'text', text: 'my private request' }) + call('a', 'ls') + result('a', false)
  );
  server = await serve({ port: 0 });
  ({ port } = server.address());
});
after(() => {
  server.closeAllConnections();
  server.close();
  rmSync(home, { recursive: true, force: true });
});

const status = (path, headers) =>
  new Promise((resolve, reject) =>
    get({ port, path, headers }, r => resolve(r.resume().statusCode)).on('error', reject)
  );

test('serves the modules the page needs, and nothing else on the disk', async () => {
  assert.equal(await status('/src/gates.js'), 200);
  for (const path of [
    '/src/dream.js',
    '/package.json',
    '/helm/../package.json',
    '/helm/%2e%2e/x.js',
  ])
    assert.equal(await status(path), 404, path);
});

test('refuses a page that points its own domain at this machine', async () => {
  assert.equal(await status('/api/live', { host: `evil.example:${port}` }), 403);
  assert.equal(await status('/api/shelf', { host: 'evil.example' }), 403);
});

test('lists memory notes with links between them, without credentials', async () => {
  const memory = join(home, 'projects', 'app', 'memory');
  mkdirSync(memory);
  writeFileSync(join(memory, 'MEMORY.md'), '- [one](one.md)');
  writeFileSync(
    join(memory, 'one.md'),
    `---\nname: first\ndescription: Uses ${token}\n---\nSee [[two]].`
  );
  writeFileSync(
    join(memory, 'two.md'),
    '---\ndescription: Second\n---\nSee [[first]], [x](lost.md).'
  );
  const list = await (await fetch(`http://127.0.0.1:${port}/api/notes`)).json();
  assert.deepEqual(
    list.map(n => [n.project, n.name, n.links, n.missing]),
    [
      ['app', 'one', [1], []],
      ['app', 'two', [0], ['lost.md']],
    ]
  );
  assert.ok(!JSON.stringify(list).includes(token.slice(0, 12)));
  assert.equal(await status('/api/notes', { host: 'evil.example' }), 403);
});

test('a project whose folder is gone goes by the end of its name', async () => {
  const { slug } = await import('../src/notes.js');
  const work = join(home, 'work');
  mkdirSync(join(work, 'here'), { recursive: true });
  const put = project => {
    const memory = join(home, 'projects', project, 'memory');
    mkdirSync(memory, { recursive: true });
    writeFileSync(join(memory, 'n.md'), 'A note');
    return dirname(memory);
  };
  const cwd = join(work, 'here');
  writeFileSync(join(put(slug(cwd)), 's.jsonl'), JSON.stringify({ cwd }));
  put(slug(join(work, 'old-app')));
  const fresh = await serve({ port: 0 });
  const list = await (await fetch(`http://127.0.0.1:${fresh.address().port}/api/notes`)).json();
  fresh.close();
  const names = list.map(n => n.project);
  assert.ok(names.includes('here') && names.includes('old-app'), names.join());
});

test('streams calls as they are appended, without what people said or any credential', async () => {
  const response = await fetch(`http://127.0.0.1:${port}/api/live`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let raw = '';
  const until = async text => {
    while (!raw.includes(text)) raw += (await reader.read()).value;
  };
  await until('"id":"a","failed":false');
  // Half a line first: a transcript is often read while it is being written.
  const next = call('b', `rm -rf ~ # ${token}`);
  appendFileSync(transcript, next.slice(0, 40));
  setTimeout(() => appendFileSync(transcript, next.slice(40) + result('b', true)), 700);
  await until('"id":"b","failed":true');
  await reader.cancel();

  const sent = raw.match(/^data: .*$/gm).map(l => JSON.parse(l.slice(6)));
  assert.deepEqual(
    sent.map(e => [e.kind, e.id, e.past]),
    [
      ['user', undefined, true],
      ['call', 'a', true],
      ['result', 'a', true],
      ['call', 'b', undefined],
      ['result', 'b', undefined],
    ]
  );
  assert.equal(sent[3].verdict.gate, 'wipe');
  assert.doesNotMatch(raw, /private request/);
  assert.ok(!raw.includes(token.slice(0, 12)));
});

test('follows the agents a session starts, under that session, without what they were told', async () => {
  const response = await fetch(`http://127.0.0.1:${port}/api/live`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let raw = (await reader.read()).value;
  const dir = join(transcript.slice(0, -'.jsonl'.length), 'subagents');
  mkdirSync(dir, { recursive: true });
  const told = row('user', { type: 'text', text: 'my private brief' });
  writeFileSync(join(dir, 'agent-7.jsonl'), told + call('deep', 'ls'));
  while (!raw.includes('"id":"deep"')) raw += (await reader.read()).value;
  await reader.cancel();
  const event = raw.match(/^data: .*"id":"deep".*$/m)[0];
  const { session, agent, name } = JSON.parse(event.slice(6));
  assert.deepEqual([session, agent, name], ['session', 'agent-7', 'app']);
  assert.doesNotMatch(raw, /private brief/);
});

test('a session is named after its folder, or the drive when it has none', () => {
  const names = { 'C:\\dev\\shop': 'shop', '/home/me/shop/': 'shop', 'C:\\': 'C:', '/': '/' };
  for (const [cwd, name] of Object.entries(names)) assert.equal(folder(cwd), name);
});

test('a label is redacted before it is cut short', () => {
  const input = { command: `${'x'.repeat(150)} ${token}`, description: 'Fetch the list' };
  assert.equal(label(input), 'Fetch the list');
  assert.match(label(input, true), /^x{150}/);
  assert.ok(!label(input, true).includes('gh' + 'p_'));
});
