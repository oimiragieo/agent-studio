// What would the gates have done to sessions that already happened? The honest way to tune one.
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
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

/** Yield a transcript one turn at a time, so a gigabyte file never sits in memory. */
export async function* turns(path) {
  let batch = [];
  let line = 0;
  const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  for await (const text of lines) {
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

/** How often each skill was opened, by name. */
export async function skillUse(files) {
  const used = new Map();
  for (const { path } of files)
    for await (const batch of turns(path))
      for (const { tool, input } of batch)
        if (tool === 'Skill' && input.skill)
          used.set(input.skill, (used.get(input.skill) ?? 0) + 1);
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
