// What would the gates have done to sessions that already happened? The honest way to tune one.
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { judge, redact } from './gates.js';
import { claudeHome } from './home.js';
import { calls, currentTurn, events } from './transcript.js';

/** Session transcripts on this machine, newest first. */
export function transcripts(limit = Infinity, only) {
  const root = join(claudeHome(), 'projects');
  const files = [];
  for (const project of readdirSync(root, { withFileTypes: true })) {
    if (!project.isDirectory() || (only && project.name !== only)) continue;
    for (const name of readdirSync(join(root, project.name)))
      if (name.endsWith('.jsonl')) {
        const path = join(root, project.name, name);
        const { mtimeMs, size } = statSync(path);
        files.push({ path, project: project.name, session: name.slice(0, -6), mtimeMs, size });
      }
  }
  return files.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit);
}

/**
 * The lines of a file from a byte onwards. Transcript lines reach megabytes, which
 * node:readline handles some twenty times slower than looking for the newline bytes.
 */
async function* linesOf(path, start = 0) {
  let held = [];
  for await (const chunk of createReadStream(path, { start, highWaterMark: 1 << 20 })) {
    let from = 0;
    for (let at; (at = chunk.indexOf(10, from)) >= 0; from = at + 1) {
      held.push(chunk.subarray(from, at));
      yield Buffer.concat(held).toString('utf8');
      held = [];
    }
    held.push(chunk.subarray(from));
  }
  const last = Buffer.concat(held).toString('utf8');
  if (last) yield last;
}

/** Yield a transcript one turn at a time, so a gigabyte file never sits in memory. */
export async function* turns(path) {
  let batch = [];
  let line = 0;
  for await (const text of linesOf(path)) {
    line++;
    // Cheap filter first: most of a transcript is bookkeeping rows.
    if (!text.includes('"type":"user"') && !text.includes('"type":"assistant"')) continue;
    const found = events([text]).map(e => ({ ...e, line }));
    if (found.some(e => e.kind === 'user') && batch.length) {
      yield batch;
      batch = [];
    }
    batch.push(...found);
  }
  if (batch.length) yield batch;
}

/**
 * Where people or Claude said something, newest session first. Every word must be in one message.
 * At most three places per session, so that one long talk cannot hide all the others.
 */
export async function search(phrase, files, limit = 20) {
  const words = phrase.toLowerCase().split(/\s+/).filter(Boolean);
  // As they appear in the file, where quotes and backslashes are escaped.
  const raw = words.map(w => JSON.stringify(w).slice(1, -1));
  const hits = [];
  if (!words.length) return hits;
  for (const { path, project, session } of files) {
    let line = 0;
    let here = 0;
    for await (const row of linesOf(path)) {
      line++;
      if (here === 3) break;
      if (!/"type":"(user|assistant)"/.test(row)) continue;
      const lower = row.toLowerCase();
      if (!raw.every(w => lower.includes(w))) continue;
      for (const { kind, text, time } of events([row])) {
        if (kind !== 'user' && kind !== 'text') continue;
        const at = text.toLowerCase().indexOf(words[0]);
        if (!words.every(w => text.toLowerCase().includes(w))) continue;
        // Redact before cutting: half a credential no longer looks like one.
        const quote = redact(text.slice(Math.max(0, at - 400), at + 600)).replace(/\s+/g, ' ');
        // Resumed sessions carry copies of what was said before.
        if (hits.some(h => h.quote === quote)) continue;
        here++;
        hits.push({
          project,
          session,
          line,
          time,
          who: kind === 'user' ? 'person' : 'claude',
          quote,
        });
        if (hits.length === limit) return hits;
      }
    }
  }
  return hits;
}

/** The transcripts of the agents a session started. */
export function agentsOf({ path }) {
  const dir = join(path.slice(0, -'.jsonl'.length), 'subagents');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(name => name.endsWith('.jsonl'))
    .map(name => {
      const path = join(dir, name);
      const { size, mtimeMs, birthtimeMs } = statSync(path);
      return { path, agent: name.slice(0, -6), size, mtimeMs, birthtimeMs };
    });
}

/**
 * How often each skill was opened, by name, in the last `bytes` of each transcript:
 * by Claude, by the agents it started, or by someone typing its name.
 */
export async function skillUse(files, bytes = Infinity) {
  const used = new Map();
  const count = name => used.set(name, (used.get(name) ?? 0) + 1);
  for (const { path, size = 0 } of files.flatMap(f => [f, ...agentsOf(f)])) {
    for await (const line of linesOf(path, Math.max(0, size - bytes))) {
      if (!line.includes('"name":"Skill"') && !line.includes('<command-name>')) continue;
      for (const { kind, tool, input: asked, text } of events([line])) {
        if (tool === 'Skill' && asked.skill) count(asked.skill);
        const typed = kind === 'injected' && /^\s*<command-name>\/([\w:-]+)</.exec(text);
        if (typed) count(typed[1]);
      }
    }
  }
  return used;
}

export async function replay(files, platform = process.platform) {
  const report = { sessions: 0, calls: 0, turns: 0, fires: [] };
  // Agents make most of the calls in some sessions, and the gates judge those too.
  const all = files.flatMap(f => [f, ...agentsOf(f).map(a => ({ ...a, project: f.project }))]);
  for (const { path, project, agent } of all) {
    if (!agent) report.sessions++;
    for await (const batch of turns(path)) {
      const made = calls(batch);
      made.forEach(({ tool, input, line }, i) => {
        report.calls++;
        const history = made.slice(Math.max(0, i - 3), i);
        const verdict = judge('PreToolUse', { tool, input, platform, history });
        if (verdict)
          report.fires.push({
            ...verdict,
            project,
            path,
            line,
            on: input.command ?? input.file_path,
          });
      });
      const turn = agent ? undefined : currentTurn(batch);
      if (!turn?.text) continue;
      report.turns++;
      const verdict = judge('Stop', turn);
      if (verdict) report.fires.push({ ...verdict, project, path, on: turn.text.slice(-300) });
    }
  }
  return report;
}
