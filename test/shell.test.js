import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commands } from '../src/shell.js';

const run = (src, dialect) => commands(src, dialect).map(c => c.argv.join(' '));

test('splits chains and ignores operators inside quotes', () => {
  assert.deepEqual(run('cd x && git add -A; echo "a && b" | wc -l'), [
    'cd x',
    'git add -A',
    'echo a && b',
    'wc -l',
  ]);
});

test('looks through quoting tricks that change nothing for the shell', () => {
  assert.deepEqual(run(`r"m" -r'f' /`), ['rm -rf /']);
  assert.deepEqual(run('rm \\\n -rf /'), ['rm -rf /']);
});

test('strips wrappers, assignments and keywords', () => {
  assert.deepEqual(run('FOO=1 sudo -u root env A=b rm -rf /'), ['rm -rf /']);
  assert.deepEqual(run('if true; then rm x; fi'), ['true', 'rm x', 'fi']);
  assert.deepEqual(run('timeout 5 rm x'), ['rm x']);
});

test('descends into substitutions, sh -c, eval and find -exec', () => {
  assert.ok(run('echo $(rm -rf /)').includes('rm -rf /'));
  assert.deepEqual(run('echo "now `rm a` $(rm b)"').slice(1), ['rm a', 'rm b']);
  assert.ok(run(`bash -lc 'cd / && rm -rf *'`).includes('rm -rf *'));
  assert.ok(run('eval "rm -rf /"').includes('rm -rf /'));
  assert.ok(run('find . -name x -exec rm -rf {} +').some(c => c.startsWith('rm -rf')));
});

test('a heredoc is data, unless a shell reads it', () => {
  assert.deepEqual(run("cat > f <<'EOF'\nrm -rf /\ngit add -A\nEOF\nls"), ['cat > f', 'ls']);
  assert.ok(run('bash <<EOF\nrm -rf /\nEOF').includes('rm -rf /'));
});

test('PowerShell keeps backslashes and escapes with a backtick', () => {
  assert.deepEqual(run('Remove-Item -Recurse C:\\Users', 'pwsh'), [
    'Remove-Item -Recurse C:\\Users',
  ]);
});

test('never throws or hangs on malformed input', () => {
  for (const src of ['"', "'", '$(', '`', '<<', '<<EOF', '\\', '((((', '|&;<>', '<<A\n<<B\n', ''])
    assert.ok(Array.isArray(commands(src)));
});
