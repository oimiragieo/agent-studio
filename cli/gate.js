#!/usr/bin/env node
// The one hook process. Reads a Claude Code hook payload on stdin, asks the gates or the memory, answers.
// It fails open: an unreadable payload or a crash must never stop someone's work.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { judge } from '../src/gates.js';
import { studioHome } from '../src/home.js';
import { tail } from '../src/tail.js';
import { calls, currentTurn, events } from '../src/transcript.js';

const KB = 1024;
const off = (process.env.CLAUDE_PLUGIN_OPTION_GATES_OFF ?? process.env.STUDIO_GATES_OFF ?? '')
  .split(/[\s,]+/)
  .filter(Boolean);

function record(entry) {
  // Which gate, when, which tool. Never the command or the text: this file outlives the session.
  try {
    mkdirSync(studioHome(), { recursive: true });
    appendFileSync(
      join(studioHome(), 'fires.jsonl'),
      JSON.stringify({ time: new Date().toISOString(), ...entry }) + '\n'
    );
  } catch {
    // Telemetry is a convenience.
  }
}

/** How many files git would lose in a directory, or undefined if that cannot be known. */
function uncommitted(cwd, dir = '.') {
  const native = process.platform === 'win32' ? dir.replace(/^\/([a-z])(?=\/|$)/i, '$1:') : dir;
  try {
    const status = execFileSync('git', ['status', '--porcelain'], {
      cwd: resolve(cwd, native.replace(/^~/, homedir())),
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return status.split('\n').filter(Boolean).length;
  } catch {
    return undefined;
  }
}

function preToolUse(payload, onError) {
  const verdict = judge(
    'PreToolUse',
    {
      tool: payload.tool_name,
      input: payload.tool_input ?? {},
      platform: process.platform,
      uncommitted: dir => uncommitted(payload.cwd ?? process.cwd(), dir),
      get history() {
        return calls(events(tail(payload.transcript_path, 256 * KB))).filter(
          c => c.failed !== undefined
        );
      },
      onError,
    },
    off
  );
  if (!verdict) return;
  record({ gate: verdict.gate, decision: verdict.decision, tool: payload.tool_name });
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: verdict.decision,
      permissionDecisionReason: `[${verdict.gate}] ${verdict.why} ${verdict.fix}`,
    },
  };
}

function stop(payload, onError) {
  // Long turns outgrow a small tail, and half a turn would make true claims look unproven.
  let turn;
  for (const size of [512 * KB, 4096 * KB, 32768 * KB]) {
    turn = currentTurn(events(tail(payload.transcript_path, size)));
    if (turn) break;
  }
  if (!turn) return;

  // Each gate speaks once per turn. stop_hook_active cannot do this job: it is shared by every
  // Stop hook on the machine, so one block would silence all the others for the rest of the turn.
  const file = join(tmpdir(), `agent-studio-${String(payload.session_id).replace(/\W/g, '')}.json`);
  let spoken = [];
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (saved.turn === turn.id) spoken = saved.spoken;
  } catch {
    // First Stop of the session.
  }

  const text = payload.last_assistant_message ?? turn.text;
  const verdict = judge('Stop', { ...turn, text, onError }, [...off, ...spoken]);
  if (!verdict) return;
  writeFileSync(file, JSON.stringify({ turn: turn.id, spoken: [...spoken, verdict.gate] }));
  record({ gate: verdict.gate, decision: verdict.decision, tool: 'Stop' });
  return { decision: 'block', reason: `[${verdict.gate}] ${verdict.why} ${verdict.fix}` };
}

/** Notes are rarely opened unprompted, so bring the lesson to the moment its error returns. */
async function postToolUseFailure(payload) {
  const { recall } = await import('../src/dream.js');
  const project = basename(dirname(payload.transcript_path ?? ''));
  const lesson = recall(payload.tool_name, payload.error, project);
  if (!lesson) return;
  record({ recall: lesson.name, tool: payload.tool_name });
  return {
    hookSpecificOutput: {
      hookEventName: 'PostToolUseFailure',
      additionalContext: `This error has come up in earlier sessions. What they learned: ${lesson.description} (${lesson.path})`,
    },
  };
}

/** Only wired to the start that follows a compaction. */
async function sessionStart(payload) {
  const { handoff } = await import('../src/handoff.js');
  const additionalContext = await handoff(payload.transcript_path);
  return (
    additionalContext && {
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext },
    }
  );
}

const HANDLERS = {
  PreToolUse: preToolUse,
  PostToolUseFailure: postToolUseFailure,
  Stop: stop,
  SessionStart: sessionStart,
};

try {
  const payload = JSON.parse(readFileSync(0, 'utf8'));
  const onError = (gate, error) => record({ gate, decision: 'error', error: error.message });
  const answer = await HANDLERS[payload.hook_event_name]?.(payload, onError);
  if (answer) process.stdout.write(JSON.stringify(answer));
} catch (error) {
  record({ gate: 'process', decision: 'error', error: error.message });
}
