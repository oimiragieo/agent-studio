// What would the gates have done to sessions that already happened? The honest way to tune one.
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { judge } from './gates.js';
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

/** How often each skill was opened, by name, in the last `bytes` of each transcript. */
export async function skillUse(files, bytes = Infinity) {
  const used = new Map();
  for (const { path, size = 0 } of files) {
    for await (const line of linesOf(path, Math.max(0, size - bytes))) {
      if (!line.includes('"name":"Skill"')) continue;
      for (const { tool, input: asked } of events([line]))
        if (tool === 'Skill' && asked.skill)
          used.set(asked.skill, (used.get(asked.skill) ?? 0) + 1);
    }
  }
  return used;
}

export async function replay(files, platform = process.platform) {
  const report = { sessions: 0, calls: 0, turns: 0, fires: [] };
  for (const { path, project } of files) {
    report.sessions++;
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
      const turn = currentTurn(batch);
      if (!turn?.text) continue;
      report.turns++;
      const verdict = judge('Stop', turn);
      if (verdict) report.fires.push({ ...verdict, project, path, on: turn.text.slice(-300) });
    }
  }
  return report;
}
