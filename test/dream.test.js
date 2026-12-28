import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { drop, forget, harvest, learn, recall, signature } from '../src/dream.js';
import { search, transcripts } from '../src/replay.js';

const home = mkdtempSync(join(tmpdir(), 'studio-dream-'));
process.env.CLAUDE_CONFIG_DIR = home;
delete process.env.STUDIO_HOME;
after(() => rmSync(home, { recursive: true, force: true }));

const memory = join(home, 'projects', 'app', 'memory');
const note = join(memory, 'quote-the-port.md');
const index = () => readFileSync(join(memory, 'MEMORY.md'), 'utf8');

let clock = 0;
const time = () => new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toISOString();
const user = text => ({ type: 'user', timestamp: time(), message: { content: text } });
const failure = (id, error) => [
  {
    type: 'assistant',
    timestamp: time(),
    message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'serve' } }] },
  },
  {
    type: 'user',
    timestamp: time(),
    message: {
      content: [{ type: 'tool_result', tool_use_id: id, is_error: true, content: error }],
    },
  },
];
function session(name, rows, project = 'app') {
  const dir = join(home, 'projects', project);
  mkdirSync(dir, { recursive: true });
  const text = rows
    .flat()
    .map(r => JSON.stringify(r))
    .join('\n');
  writeFileSync(join(dir, `${name}.jsonl`), text);
}

const ERROR = n =>
  `Exit code 1\nError: port 80${n} is not a number in C:\\apps\\web${n}\\serve.yml`;
const lesson = {
  project: 'app',
  name: 'quote-the-port',
  type: 'feedback',
  description: 'serve.yml ports must be quoted: "8080"',
  body: 'Quote the port.\n\n**Why:** YAML reads it as a number.',
  signature: signature('Bash', ERROR(1)),
  evidence: [
    { session: 's1', line: 3, quote: 'port 801 is not a number' },
    { session: 's2', line: 3, quote: 'port 802 is not a number' },
  ],
};

beforeEach(() => {
  rmSync(home, { recursive: true, force: true });
  const first = [user('start it'), failure('a', ERROR(1)), user('no, use the other port')];
  session('s1', first);
  session('s2', [user('start it'), failure('b', ERROR(2))]);
  session('copy-of-s1', first);
  session('elsewhere', [user('start it'), failure('c', ERROR(3))], 'other');
});

test('one mistake in different places has one signature', () => {
  assert.equal(signature('Bash', ERROR(1)), signature('Bash', ERROR(2)));
  assert.equal(signature('Bash', 'Exit code 1'), undefined);
  assert.equal(signature('Bash', ERROR(1)), signature('PowerShell', ERROR(1)));
  const thrown = 'serve.js:3\nif (!ok) throw new Error(why);\n\nTypeError: ok is not a function\n';
  assert.equal(signature('Bash', thrown), 'Shell: TypeError: ok is not a function');
});

test('a harvest counts separate sessions of one project, and not copies of a session', async () => {
  const { patterns, corrections } = await harvest(transcripts());
  assert.equal(patterns.length, 1);
  assert.equal(patterns[0].project, 'app');
  assert.equal(patterns[0].sessions.length, 2);
  assert.equal(patterns[0].times, 2);
  assert.deepEqual(
    corrections.map(c => c.quote),
    ['no, use the other port']
  );
});

test('a correction made while Claude is working counts, and another agent talking does not', async () => {
  const during = (prompt, kind) => ({
    type: 'attachment',
    timestamp: time(),
    attachment: { type: 'queued_command', commandMode: 'prompt', prompt, origin: { kind } },
  });
  const command =
    '<command-name>/goal</command-name>\n<command-args>ship the red shop</command-args>';
  session('s3', [
    user('start it'),
    during("don't install it globally", 'human'),
    during("don't ask me", 'peer'),
    user(command),
  ]);
  const { corrections } = await harvest(transcripts());
  const quotes = corrections.map(c => c.quote);
  assert.ok(quotes.includes("don't install it globally"));
  assert.ok(!quotes.includes("don't ask me"));
  const [hit] = await search('red shop', transcripts());
  assert.equal(hit.quote, '/goal ship the red shop');
  assert.equal(hit.who, 'person');
});

test('what a harvest quotes is accepted as evidence', async () => {
  const { patterns } = await harvest(transcripts());
  const evidence = patterns[0].sessions;
  assert.deepEqual(await learn({ ...lesson, evidence }), { written: true, path: note });
  assert.match(readFileSync(note, 'utf8'), /type: feedback\n {2}sources: /);
  assert.match(index(), /^- \[quote-the-port\]\(quote-the-port\.md\) — serve\.yml/m);
});

test('a lesson without real evidence is not written', async () => {
  const [one, two] = lesson.evidence;
  const refused = async (change, why) => {
    const { written, objections } = await learn({ ...lesson, ...change });
    assert.equal(written, false);
    assert.match(objections.join('\n'), why);
  };
  await refused({ evidence: [one] }, /two separate sessions/);
  await refused({ evidence: [one, { ...one, session: 'copy-of-s1' }] }, /two separate sessions/);
  await refused({ evidence: [one, { ...two, quote: 'something never said' }] }, /quote not found/);
  await refused({ evidence: [one, { ...two, line: 1 }] }, /quote not found/);
  await refused({ evidence: [one, { ...two, session: 'elsewhere' }] }, /quote not found/);
  await refused({ evidence: [one, { ...two, session: '../other/elsewhere' }] }, /not found/);
  await refused({ project: '_global' }, /not known/);
  await refused({ project: '..' }, /not known/);
  await refused({ name: '../../CLAUDE' }, /kebab/);
  await refused(
    { body: 'key: ' + 'gh' + 'p_' + 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW3xY5zA7' },
    /credential/
  );
  assert.ok(!existsSync(memory));
});

test('an existing note is only replaced by someone who has read it, and can be restored', async () => {
  mkdirSync(memory, { recursive: true });
  const mine = '---\nname: quote-the-port\ndescription: mine\n---\n\nMy own words.\n';
  writeFileSync(note, mine);
  // Mixed line endings and a hand-written title, as in real indexes.
  const before = '# Notes\n\n- [Mine](quote-the-port.md) — mine\n- [B](b.md) — b\r\n';
  writeFileSync(join(memory, 'MEMORY.md'), before);

  const first = await learn(lesson);
  assert.equal(readFileSync(note, 'utf8'), mine);
  const replaces = /"replaces": "(\w+)"/.exec(first.objections[0])[1];
  assert.equal((await learn({ ...lesson, replaces })).written, true);
  assert.equal(index().match(/quote-the-port\.md/g).length, 1);

  forget('quote-the-port');
  assert.equal(readFileSync(note, 'utf8'), mine);
  assert.equal(index(), before);
});

test('forgetting leaves a note alone once someone has edited it', async () => {
  await learn(lesson);
  writeFileSync(note, readFileSync(note, 'utf8') + 'Added by hand.\n');
  assert.throws(() => forget('quote-the-port'), /has changed/);
  assert.ok(existsSync(note));
  assert.throws(() => forget('never-written'), /No dream wrote/);
});

test('a new note is gone again after forgetting it', async () => {
  await learn(lesson);
  forget('quote-the-port');
  assert.ok(!existsSync(note));
  assert.ok(!existsSync(join(memory, 'MEMORY.md')));
});

test('a lesson comes back with its own error, in its own project, while the note exists', async () => {
  assert.equal(recall('Bash', ERROR(9), 'app'), undefined);
  await learn(lesson);
  assert.equal(recall('Bash', ERROR(9), 'app').description, lesson.description);
  assert.equal(recall('Bash', 'Error: disk is full', 'app'), undefined);
  assert.equal(recall('Bash', ERROR(9), 'other'), undefined);
  assert.equal(recall('Bash', undefined, 'app'), undefined);
  forget('quote-the-port');
  assert.equal(recall('Bash', ERROR(9), 'app'), undefined);
});

test('the next harvest says when a lesson did not take', async () => {
  await learn(lesson);
  const rows = [user('start it'), failure('d', ERROR(4))];
  session('s4', rows);
  const later = transcripts().map(f =>
    f.session === 's4' ? { ...f, mtimeMs: Date.now() + 1e6 } : f
  );
  const { patterns } = await harvest(later);
  assert.equal(patterns[0].lesson, 'quote-the-port');
  assert.equal(patterns[0].since, 1);
});

test('an idea that was turned down comes back with the reason, and hides no lesson', async () => {
  const { signature: shape } = (await harvest(transcripts())).patterns[0];
  const idea = { project: 'app', signature: shape, reason: 'The server says so itself.' };
  assert.throws(() => drop({ ...idea, reason: '' }), /reason/);
  assert.throws(() => drop({ ...idea, signature: undefined }), /signature/);
  assert.throws(() => drop({ ...idea, project: '..' }), /not known/);
  await learn({ ...lesson, signature: shape });
  drop(idea);
  const [found] = (await harvest(transcripts())).patterns;
  assert.equal(found.dropped, idea.reason);
  assert.equal(found.lesson, undefined);
  assert.equal(recall('Bash', ERROR(9), 'app').name, lesson.name);
  forget(lesson.name);
  assert.equal((await harvest(transcripts())).patterns[0].dropped, idea.reason);
});
