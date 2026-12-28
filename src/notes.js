// What Claude remembers on this machine: every memory note, what it links to, and what has
// disappeared from under it. Memory outlives what it describes.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { claudeHome } from './home.js';
import { frontmatter } from './shelf.js';

export const INDEX = 'MEMORY.md';

/** What Claude Code calls the folder that it keeps for a project. */
export const slug = path => path.replace(/[^a-z\d]/gi, '-');

/** The folders a project's sessions ran in, read from the start of its transcripts. */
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

/** Every note, or one project's. `links` and `missing` hold file names and paths as written. */
export function notes(only) {
  const projects = join(claudeHome(), 'projects');
  const all = [];
  for (const project of existsSync(projects) ? readdirSync(projects) : []) {
    const memory = join(projects, project, 'memory');
    if ((only && project !== only) || !existsSync(memory)) continue;
    const files = readdirSync(memory).filter(n => n.endsWith('.md'));
    if (!files.length) continue;
    const bases = roots(join(projects, project));
    const home = bases.find(b => slug(b) === project);
    const here = files.map(name => {
      const path = join(memory, name);
      const text = readFileSync(path, 'utf8');
      return { project, name, path, text, ...pickHead(text) };
    });
    // A [[link]] may use the note's file name or the name in its frontmatter.
    const called = new Map(
      here.flatMap(n => [
        [n.title, n.name],
        [n.name, n.name],
        [n.name.slice(0, -3), n.name],
      ])
    );
    for (const { text, ...note } of here) {
      const prose = text.replace(/`[^`\n]*`/g, '');
      const files = [...prose.matchAll(/\]\(([\w.-]+\.md)\)/g)].map(m => m[1]);
      const wiki = [...prose.matchAll(/\[\[([^\]\n|#]+)/g)].map(m => called.get(m[1].trim()));
      const links = new Set([...files, ...wiki].filter(l => l !== note.name && called.has(l)));
      const missing = new Set([
        ...files.filter(l => !existsSync(join(memory, l))),
        ...named(text).filter(p => gone(p, bases)),
      ]);
      all.push({ ...note, home, links: [...links], missing: [...missing] });
    }
  }
  return all;
}

const pickHead = text => {
  const { name, description = '' } = frontmatter(text);
  return { title: name, description };
};

/** Notes whose links or paths lead nowhere. Indexes come first, because every session reads them. */
export function stale(only) {
  const index = note => Number(note.name === INDEX);
  return notes(only)
    .filter(n => n.missing.length)
    .toSorted((a, b) => index(b) - index(a) || b.missing.length - a.missing.length);
}
