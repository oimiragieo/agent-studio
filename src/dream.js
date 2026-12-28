// Dreaming: find what keeps going wrong across sessions, and keep only lessons with evidence.
// The model proposes. This file counts, checks and writes, because those must not be opinions.
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { findSecret, redact } from './gates.js';
import { claudeHome, studioHome } from './home.js';
import { turns } from './replay.js';
import { frontmatter } from './shelf.js';
import { calls } from './transcript.js';

const TYPES = ['user', 'feedback', 'project', 'reference'];
const CORRECTION =
  /^\W*(no\b|nope|stop\b|wrong|don'?t\b|that'?s (not|wrong)|not what i|i (said|told|asked)|why (did|are|didn'?t) you|you (forgot|didn'?t|missed|broke|keep)|again\b|still (broken|not|wrong))/i;

const memory = project => join(claudeHome(), 'projects', project, 'memory');
const ledgerFile = () => join(studioHome(), 'dreams.jsonl');
const sha = text => createHash('sha256').update(text).digest('hex').slice(0, 16);
const squash = text => text.replace(/\s+/g, ' ').trim();
const read = path => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);

/** The same mistake in different places should look the same, so drop whatever varies. */
export function signature(tool, error = '') {
  const lines = error
    .replace(/<\/?[\w-]+>/g, '')
    .split('\n')
    .map(squash)
    .filter(l => l && !/^exit code \d+$/i.test(l));
  // Prefer the message itself over the source line a stack trace prints above it.
  const line =
    lines.find(l => /^[\w.]*(error|exception)\b[^:(]*:/i.test(l)) ??
    lines.find(l => /error|fail|not |cannot|denied|blocked/i.test(l)) ??
    lines[0];
  if (!line) return undefined;
  const shape = line
    .replace(/(["'`])[^"'`]{1,200}\1/g, '<text>')
    .replace(/([a-z]:)?[\\/][^\s:,;)]+/gi, '<path>')
    .replace(/\b[\w-]+\.[a-z]{1,5}\b/g, '<file>')
    .replace(/\b[0-9a-f]{7,}\b|\d+/gi, '<n>');
  // Which shell ran a program says nothing about why the program failed.
  return `${/^(Bash|PowerShell)$/.test(tool) ? 'Shell' : tool}: ${shape.slice(0, 110)}`;
}

const ledger = () =>
  (read(ledgerFile()) ?? '')
    .split('\n')
    .filter(Boolean)
    .map(l => JSON.parse(l));

/** Mistakes seen in at least two sessions, corrections people made, and lessons that did not take. */
export async function harvest(files) {
  const seen = new Map();
  const corrections = [];
  // Resuming or forking a session copies its records, and a copy is not a second occurrence.
  const met = new Set();
  const isNew = id => !met.has(id) && met.add(id);
  for (const { path, project, session, mtimeMs } of files) {
    let turn = 0;
    for await (const batch of turns(path)) {
      // The words that open a session cannot correct anything. Those said halfway often do.
      const said = batch.filter(e => (e.kind === 'user' && turn) || e.kind === 'aside');
      turn++;
      for (const { text, time, line } of said)
        if (CORRECTION.test(text) && text.length < 600 && isNew(time + text))
          corrections.push({ project, session, line, quote: redact(squash(text)) });
      for (const call of calls(batch)) {
        const shape = call.failed && signature(call.tool, call.result);
        if (!shape || !isNew(call.id)) continue;
        const key = `${project}\n${shape}`;
        const entry = seen.get(key) ?? {
          signature: redact(shape),
          project,
          times: 0,
          sessions: [],
        };
        entry.times++;
        if (!entry.sessions.some(s => s.session === session)) {
          const result = batch.find(e => e.kind === 'result' && e.id === call.id);
          const quote = redact(squash(call.result)).slice(0, 160);
          entry.sessions.push({ session, line: result.line, quote, when: mtimeMs });
        }
        seen.set(key, entry);
      }
    }
  }
  const learned = ledger();
  const patterns = [...seen.values()]
    .filter(p => p.sessions.length > 1)
    .map(p => {
      const last = learned.findLast(l => l.signature === p.signature && l.project === p.project);
      if (!last) return p;
      // A lesson that changed nothing should be rewritten or dropped, not written twice.
      const since = p.sessions.filter(s => s.when > Date.parse(last.time)).length;
      return { ...p, lesson: last.name, dropped: last.dropped, since };
    })
    .sort((a, b) => b.sessions.length - a.sessions.length || b.times - a.times);
  return { sessions: files.length, patterns, corrections };
}

/** When the quoted words were first recorded, or undefined if they are not at that line. */
async function recorded({ session, line, quote }, project) {
  if (!/^[\w-]+$/.test(session ?? '')) return undefined;
  const path = join(claudeHome(), 'projects', project, `${session}.jsonl`);
  if (!existsSync(path) || squash(quote ?? '').length < 12) return undefined;
  for await (const batch of turns(path))
    for (const e of batch)
      if (e.line === line) {
        const said = squash(redact(e.text ?? JSON.stringify(e.input)));
        if (said.includes(squash(quote))) return e.time ?? `${session}:${line}`;
      }
  return undefined;
}

/** A lesson belongs to the project it came from, so that project has to exist here. */
const known = project =>
  /^[\w.-]+$/.test(project ?? '') &&
  !/^(_global|\.+)$/.test(project) &&
  existsSync(join(claudeHome(), 'projects', project));

/** Why a proposed lesson may not be written, or an empty list. */
export async function objections(p) {
  const no = [];
  const need = (ok, why) => ok || no.push(why);
  need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.name ?? ''), 'name must be kebab-case');
  need(TYPES.includes(p.type), `type must be one of ${TYPES.join(', ')}`);
  need(p.description && !/\n/.test(p.description), 'description must be one line');
  need(p.body?.trim() && p.body.length <= 4000, 'body must be 1 to 4000 characters');
  need(!findSecret(`${p.description}\n${p.body}`), 'it contains a credential');
  // Evidence is looked up in that project, never taken on trust.
  need(known(p.project), 'project is not known here');
  if (no.length) return no;

  const evidence = Array.isArray(p.evidence) ? p.evidence : [];
  const moments = new Set();
  for (const e of evidence) {
    const when = await recorded(e, p.project);
    need(when, `quote not found at ${e.session}:${e.line} in this project`);
    if (when) moments.add(when);
  }
  const sessions = new Set(evidence.map(e => e.session));
  need(sessions.size > 1 && moments.size > 1, 'it needs evidence from two separate sessions');
  const now = read(join(memory(p.project), `${p.name}.md`));
  if (now !== undefined && p.replaces !== sha(now))
    no.push(`a note with this name exists: read it, then pass "replaces": "${sha(now)}"`);
  return no;
}

const HEADER = '# Memory\n\n';
const indexLine = p => `- [${p.name}](${p.name}.md) — ${p.description}`;

/** Set or remove one note's line in the index, and return the line it had. Other bytes stay. */
function writeIndex(project, name, line) {
  const path = join(memory(project), 'MEMORY.md');
  const text = read(path) ?? HEADER;
  const own = new RegExp(`^(.*\\]\\(${name}\\.md\\).*)(\\r?\\n|$)`, 'm');
  const old = own.exec(text)?.[1];
  const next = text.replace(own, (_, _line, end) => (line ? line + end : ''));
  if (old && next === HEADER) rmSync(path);
  else if (old) writeFileSync(path, next);
  else if (line) writeFileSync(path, `${text}${text.endsWith('\n') ? '' : '\n'}${line}\n`);
  return old;
}

export async function learn(p) {
  const no = await objections(p);
  if (no.length) return { written: false, objections: no };
  const path = join(memory(p.project), `${p.name}.md`);
  const before = read(path);
  const sources = [...new Set(p.evidence.map(e => e.session))].join(', ');
  const text = `---\nname: ${p.name}\ndescription: ${JSON.stringify(p.description)}\nmetadata:\n  type: ${p.type}\n  sources: ${sources}\n---\n\n${p.body.trim()}\n`;
  mkdirSync(memory(p.project), { recursive: true });
  mkdirSync(studioHome(), { recursive: true });
  const listed = writeIndex(p.project, p.name, indexLine(p));
  // Ledger before note: if that write fails, the old text is already safe.
  const { name, project, signature: shape } = p;
  const row = {
    time: new Date().toISOString(),
    name,
    project,
    signature: shape,
    before,
    listed,
    after: sha(text),
  };
  appendFileSync(ledgerFile(), JSON.stringify(row) + '\n');
  writeFileSync(path, text);
  return { written: true, path };
}

/** Remember that an idea was turned down and why, so that no later dream pays to judge it again. */
export function drop({ project, signature: shape, reason }) {
  if (!known(project)) throw new Error('project is not known here');
  if (!shape) throw new Error('signature is missing: copy it from the harvest pattern');
  if (!reason?.trim()) throw new Error('reason is missing: say why it was turned down');
  mkdirSync(studioHome(), { recursive: true });
  const row = {
    time: new Date().toISOString(),
    project,
    signature: shape,
    dropped: redact(reason),
  };
  appendFileSync(ledgerFile(), JSON.stringify(row) + '\n');
}

/** The lesson a dream wrote about this very error, if its note is still there. */
export function recall(tool, error, project) {
  const shape = signature(tool, error);
  if (!shape) return undefined;
  const row = ledger().findLast(
    r => r.name && r.signature === redact(shape) && r.project === project
  );
  const path = row && join(memory(project), `${row.name}.md`);
  const { description } = frontmatter((path && read(path)) ?? '');
  return description && { name: row.name, description, path };
}

/** Undo the last lesson written under a name, unless someone has edited it since. */
export function forget(name) {
  const rows = ledger();
  const row = rows.findLast(r => r.name === name);
  if (!row) throw new Error(`No dream wrote a note called "${name}".`);
  const path = join(memory(row.project), `${name}.md`);
  if (sha(read(path) ?? '') !== row.after)
    throw new Error(`${path} has changed since the dream wrote it, so it was left alone.`);
  if (row.before === undefined) rmSync(path);
  else writeFileSync(path, row.before);
  writeIndex(row.project, name, row.listed);
  writeFileSync(
    ledgerFile(),
    rows
      .filter(r => r !== row)
      .map(r => JSON.stringify(r) + '\n')
      .join('')
  );
  return path;
}
