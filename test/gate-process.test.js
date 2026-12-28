// Runs the real hook process with real payloads: the wiring is what these tests are for.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const GATE = fileURLToPath(new URL('../cli/gate.js', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'studio-gate-'));
after(() => rmSync(dir, { recursive: true, force: true }));

function hook(payload, env = {}) {
  const input = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const run = spawnSync(process.execPath, [GATE], {
    input,
    encoding: 'utf8',
    env: { ...process.env, STUDIO_HOME: dir, TEMP: dir, TMPDIR: dir, ...env },
  });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout ? JSON.parse(run.stdout) : undefined;
}

const user = text => ({ type: 'user', uuid: randomUUID(), message: { content: text } });
const says = text => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
const runs = (id, command, failed) => [
  {
    type: 'assistant',
    message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] },
  },
  {
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: failed, content: '' }] },
  },
];
function transcript(...rows) {
  const path = join(dir, `${randomUUID()}.jsonl`);
  writeFileSync(
    path,
    rows
      .flat()
      .map(r => JSON.stringify(r))
      .join('\n') + '\n'
  );
  return path;
}
const stop = (transcript_path, session_id = randomUUID()) =>
  hook({ hook_event_name: 'Stop', session_id, transcript_path });

test('denies through the documented PreToolUse shape, and logs no command text', () => {
  const answer = hook({
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command: 'rm -rf ~' },
  });
  assert.equal(answer.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(answer.hookSpecificOutput.permissionDecisionReason, /^\[wipe\]/);
  const log = readFileSync(join(dir, 'fires.jsonl'), 'utf8');
  assert.match(log, /"gate":"wipe"/);
  assert.doesNotMatch(log, /rm -rf/);
});

test('says nothing at all about ordinary calls, other events or garbage', () => {
  const ls = { tool_name: 'Bash', tool_input: { command: 'ls' } };
  assert.equal(hook({ hook_event_name: 'PreToolUse', ...ls }), undefined);
  assert.equal(hook({ hook_event_name: 'PostToolUse', ...ls }), undefined);
  assert.equal(hook('not json'), undefined);
});

test('a gate can be switched off from the plugin settings', () => {
  const add = { tool_name: 'Bash', tool_input: { command: 'git add -A' } };
  const payload = { hook_event_name: 'PreToolUse', ...add };
  assert.ok(hook(payload));
  assert.equal(hook(payload, { CLAUDE_PLUGIN_OPTION_GATES_OFF: 'sweep, stall' }), undefined);
});

test('asks before a hard reset only when the repository really is dirty', () => {
  const cwd = mkdtempSync(join(dir, 'repo-'));
  execFileSync('git', ['init', '-q'], { cwd });
  const reset = { tool_name: 'Bash', tool_input: { command: 'git reset --hard' }, cwd };
  assert.equal(hook({ hook_event_name: 'PreToolUse', ...reset }), undefined);
  writeFileSync(join(cwd, 'draft.txt'), 'unsaved');
  const { hookSpecificOutput } = hook({ hook_event_name: 'PreToolUse', ...reset });
  assert.equal(hookSpecificOutput.permissionDecision, 'ask');
  assert.match(hookSpecificOutput.permissionDecisionReason, /1 uncommitted file/);
});

test('reads failures from the transcript to notice a repeated call', () => {
  const failing = ['a', 'b', 'c'].map(id => runs(id, 'make', true));
  const payload = {
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command: 'make' },
    transcript_path: transcript(user('build it'), ...failing),
  };
  assert.match(hook(payload).hookSpecificOutput.permissionDecisionReason, /^\[repeat\]/);
});

test('judges the turn: a claim is held against the commands since the person last spoke', () => {
  const unproven = transcript(
    user('fix it'),
    runs('a', 'pnpm test', false),
    user('and the other one'),
    says('Fixed. All tests pass.')
  );
  assert.match(stop(unproven).reason, /^\[unproven\]/);
  const proven = transcript(
    user('fix it'),
    runs('a', 'pnpm test', false),
    { type: 'user', isMeta: true, message: { content: 'Stop hook feedback: look again' } },
    says('Fixed. All tests pass.')
  );
  assert.equal(stop(proven), undefined);
});

test('each gate speaks once per turn, and one gate does not silence another', () => {
  const session = randomUUID();
  const ask = user('go');
  const first = transcript(ask, says('Want me to fix it?'));
  assert.match(stop(first, session).reason, /^\[stall\]/);
  assert.equal(stop(first, session), undefined);
  const second = transcript(ask, says('Done. All tests pass.'));
  assert.match(stop(second, session).reason, /^\[unproven\]/);
  const next = transcript(user('ok'), says('Want me to fix it?'));
  assert.match(stop(next, session).reason, /^\[stall\]/);
  assert.ok(existsSync(first));
});

test('after a compaction it hands back what was said, changed and left failing', () => {
  const ask = { ...user('Blue buttons, and never touch prices.json'), origin: { kind: 'human' } };
  const edit = {
    type: 'assistant',
    message: {
      content: [
        { type: 'tool_use', id: 'e', name: 'Edit', input: { file_path: 'src/button.css' } },
      ],
    },
  };
  const edited = {
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: 'e', content: 'ok' }] },
  };
  const transcript_path = transcript(
    ask,
    edit,
    edited,
    {
      type: 'attachment',
      attachment: {
        type: 'queued_command',
        commandMode: 'prompt',
        prompt: 'and keep the old logo',
        origin: { kind: 'human' },
      },
    },
    runs('a', 'make shop', true),
    runs('b', 'make', true),
    runs('c', 'make', false),
    { ...user('Tool loaded.'), rowSource: 'hook' },
    user('This session is being continued from a previous conversation. Red buttons.'),
    ask
  );
  const { additionalContext } = hook({
    hook_event_name: 'SessionStart',
    source: 'compact',
    transcript_path,
  }).hookSpecificOutput;
  assert.equal(additionalContext.match(/never touch prices\.json/g).length, 1);
  assert.match(additionalContext, /src\/button\.css/);
  assert.match(additionalContext, /make shop/);
  assert.match(additionalContext, /keep the old logo/);
  assert.doesNotMatch(additionalContext, /"make"|Tool loaded|Red buttons/);
  assert.ok(additionalContext.includes(transcript_path));
  const silent = transcript(says('hello'));
  assert.equal(
    hook({ hook_event_name: 'SessionStart', source: 'compact', transcript_path: silent }),
    undefined
  );
});
