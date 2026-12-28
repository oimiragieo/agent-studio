// Memory outlives what it describes. Find the notes that point at files which are gone.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { claudeHome } from './home.js';

/** The folders a project's sessions ran in, read from the start of its newest transcripts. */
function roots(dir) {
  const found = new Set();
  const buffer = Buffer.alloc(1 << 16);
  for (const name of readdirSync(dir).filter(n => n.endsWith('.jsonl'))) {
    const file = openSync(join(dir, name), 'r');
    const head = buffer.toString('utf8', 0, readSync(file, buffer, 0, buffer.length, 0));
    closeSync(file);
    const cwd = /"cwd":("(?:[^"\\]|\\.)*")/.exec(head)?.[1];
    if (cwd) found.add(JSON.parse(cwd));
  }
  return [...found].filter(existsSync);
}

/** Paths that a note names in backticks. Patterns, placeholders, URLs and network shares are not. */
const named = text =>
  [...text.matchAll(/`([^`\n]+)`/g)]
    .map(m => m[1].replace(/(:\d+)+(-\d+)?$/, ''))
    .filter(p => /[\\/]/.test(p) && /\.[a-z]\w{0,5}$|[\\/]$/i.test(p))
    .filter(p => !/[\s<>*?{}[\]$|"'…,;=()@#%]|:\/\/|^[\\/]{2}|\.\.\./.test(p));

/** Is it gone from every place it could be? Undefined if this machine cannot tell. */
function gone(path, bases) {
  if (path.startsWith('~')) return !existsSync(join(homedir(), path.slice(1)));
  // A Unix path in a note on Windows belongs to a container, WSL or another machine.
  if (/^\//.test(path) && process.platform === 'win32') return undefined;
  if (/^[a-z]:/i.test(path) && process.platform !== 'win32') return undefined;
  if (isAbsolute(path)) return !existsSync(path);
  // A relative path counts only if its first folder is really there.
  const [first] = path.replace(/^\.[\\/]/, '').split(/[\\/]/);
  const homes = bases.filter(b => existsSync(join(b, first)));
  return homes.length ? homes.every(b => !existsSync(resolve(b, path))) : undefined;
}

/** Notes whose links or paths lead nowhere. Indexes come first, because every session reads them. */
export function stale(only) {
  const projects = join(claudeHome(), 'projects');
  const notes = [];
  for (const project of readdirSync(projects)) {
    const memory = join(projects, project, 'memory');
    if ((only && project !== only) || !existsSync(memory)) continue;
    const bases = roots(dirname(memory));
    for (const name of readdirSync(memory).filter(n => n.endsWith('.md'))) {
      const path = join(memory, name);
      const text = readFileSync(path, 'utf8');
      const prose = text.replace(/`[^`\n]*`/g, '');
      const links = [...prose.matchAll(/\]\(([\w.-]+\.md)\)/g)].map(m => m[1]);
      const missing = [
        ...links.filter(l => !existsSync(join(memory, l))),
        ...named(text).filter(p => gone(p, bases)),
      ];
      if (missing.length) notes.push({ project, name, path, missing: [...new Set(missing)] });
    }
  }
  const index = note => Number(note.name === 'MEMORY.md');
  return notes.toSorted((a, b) => index(b) - index(a) || b.missing.length - a.missing.length);
}
