import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { stale } from '../src/notes.js';

const home = mkdtempSync(join(tmpdir(), 'studio-stale-'));
process.env.CLAUDE_CONFIG_DIR = home;
after(() => rmSync(home, { recursive: true, force: true }));

const work = join(home, 'work');
const memory = join(home, 'projects', 'app', 'memory');
mkdirSync(join(work, 'src'), { recursive: true });
mkdirSync(memory, { recursive: true });
writeFileSync(join(work, 'src', 'here.js'), '');
writeFileSync(
  join(home, 'projects', 'app', 's1.jsonl'),
  JSON.stringify({ type: 'user', cwd: work }) + '\n'
);
const write = (name, text) => writeFileSync(join(memory, name), text);

test('finds links and paths that lead nowhere, the index first', () => {
  write('MEMORY.md', '- [a](a.md) and [lost](lost.md)');
  write(
    'a.md',
    `\`src/here.js:12\` moved to \`src/gone.js\`, \`src/old/\` and \`${join(work, 'no.js')}\``
  );
  const found = stale('app');
  assert.deepEqual(
    found.map(n => [n.name, n.missing]),
    [
      ['MEMORY.md', ['lost.md']],
      ['a.md', ['src/gone.js', 'src/old/', join(work, 'no.js')]],
    ]
  );
});

test('says nothing about what it cannot know', () => {
  write('MEMORY.md', '- [a](a.md)');
  write(
    'a.md',
    'Patterns `src/*.js`, `src/<name>.js`, `https://x.dev/a.js`, a share `\\\\\\\\host\\\\a.js`, ' +
      'another repo `lib/a.js`, an example `[x](x.md)`, a command `node src/x.js`, and src/plain.js outside backticks.'
  );
  assert.deepEqual(stale('app'), []);
  assert.deepEqual(stale('elsewhere'), []);
});
