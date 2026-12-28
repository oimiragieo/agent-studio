// Reads skills and agents from disk.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeHome } from './home.js';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The few frontmatter shapes skills really use: plain, quoted and folded values. */
export function frontmatter(text) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const out = {};
  let key;
  for (const line of block.split(/\r?\n/)) {
    const pair = /^([\w-]+):\s*(.*)$/.exec(line);
    if (pair) {
      key = pair[1];
      out[key] = /^[>|][+-]?$/.test(pair[2]) ? '' : pair[2];
    } else if (key && /^\s+\S/.test(line)) out[key] = `${out[key]} ${line.trim()}`.trim();
  }
  for (const [k, v] of Object.entries(out)) {
    const quoted = /^(['"])([\s\S]*)\1$/.exec(v);
    if (quoted)
      out[k] = quoted[1] === '"' ? quoted[2].replace(/\\"/g, '"') : quoted[2].replace(/''/g, "'");
  }
  return out;
}

const listing = (dir, read) => (existsSync(dir) ? readdirSync(dir).map(read).filter(Boolean) : []);

export const readSkills = (dir, shelf) =>
  listing(dir, name => {
    const path = join(dir, name, 'SKILL.md');
    if (!existsSync(path)) return;
    const { description } = frontmatter(readFileSync(path, 'utf8'));
    return description && { name, description, shelf, path };
  });

export const readAgents = dir =>
  listing(dir, file => {
    if (!file.endsWith('.md')) return;
    const { name, description, model, tools } = frontmatter(readFileSync(join(dir, file), 'utf8'));
    return name && { name, description, model, tools };
  });

function json(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
}

const prefixed = (plugin, skills) => skills.map(s => ({ ...s, name: `${plugin}:${s.name}` }));

/** Skills from the plugins that are switched on, under the names Claude knows them by. */
function pluginSkills() {
  const { plugins = {} } = json(join(claudeHome(), 'plugins', 'installed_plugins.json'));
  const { enabledPlugins = {} } = json(join(claudeHome(), 'settings.json'));
  return Object.entries(plugins).flatMap(([id, installs]) => {
    const plugin = id.split('@')[0];
    const path = enabledPlugins[id] && installs.at(-1)?.installPath;
    return path ? prefixed(plugin, readSkills(join(path, 'skills'), `${plugin} plugin`)) : [];
  });
}

/** Every shelf the picker can take from. A later copy of the same name is dropped. */
export function shelves({ project = process.cwd(), extra = [] } = {}) {
  const all = [
    ...readSkills(join(project, '.claude', 'skills'), 'project'),
    ...readSkills(join(claudeHome(), 'skills'), 'yours'),
    ...pluginSkills(),
    ...prefixed('agent-studio', readSkills(join(ROOT, 'skills'), 'studio')),
    ...readSkills(join(ROOT, 'library'), 'library'),
    ...extra.flatMap(dir =>
      readSkills(existsSync(join(dir, 'skills')) ? join(dir, 'skills') : dir, dir)
    ),
  ];
  const seen = new Set();
  return all.filter(s => !seen.has(s.name) && seen.add(s.name));
}
