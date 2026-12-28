#!/usr/bin/env node
// The studio command. Each verb prints something useful to a person; --json serves agents.
import { readFileSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { drop, forget, harvest, learn } from '../src/dream.js';
import { redact } from '../src/gates.js';
import { listingCost, pick } from '../src/pick.js';
import { replay, search, skillUse, transcripts } from '../src/replay.js';
import { serve } from '../src/serve.js';
import { shelves } from '../src/shelf.js';
import { stale } from '../src/notes.js';

const HELP = `studio <command>

  pick "<goal>"   the few skills that fit, from this project, your library and Agent Studio
                    --from <folder>   also search another collection, such as a clone of ECC
                    --limit <n>       at most this many (default 8)
  census          what your installed skills cost, and which ones you really use
                    --sessions <n>    how many recent sessions to read (default 20)
  replay          what the gates would have stopped in your recent sessions
                    --sessions <n>    how many to read (default 20)

  search "<words>"  what you and Claude said about something, with session and line
                    --sessions <n>    how many recent sessions to read (default 20)
                    --project <name>  only this folder of ~/.claude/projects

  harvest         mistakes that recur across sessions, with evidence, for the dream skill
                    --sessions <n>    how many to read (default 20)
                    --project <name>  only this folder of ~/.claude/projects
  learn <file>    check a proposed lesson against its evidence, then write it to memory
  drop <file>     remember why an idea was turned down, so that it is not judged again
  forget <name>   undo a lesson that a dream wrote
  stale           memory notes that point at files which are gone
                    --project <name>  only this folder of ~/.claude/projects

  helm            fly your sessions from a steampunk cockpit, in the browser
                    --port <n>        default 4175

  --json          machine-readable output`;

function args(options) {
  try {
    return parseArgs({ allowPositionals: true, options });
  } catch (error) {
    console.error(`${error.message.split('. ')[0]}.\n\n${HELP}`);
    process.exit(2);
  }
}
const { values, positionals } = args({
  from: { type: 'string', multiple: true, default: [] },
  limit: { type: 'string', default: '8' },
  sessions: { type: 'string', default: '20' },
  project: { type: 'string' },
  port: { type: 'string', default: '4175' },
  json: { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
});

/** A typo here must not turn into "you never use any of your skills". */
function whole(name) {
  const n = Number(values[name]);
  if (!Number.isInteger(n) || n < 1)
    throw new Error(`--${name} takes a whole number, not "${values[name]}".`);
  return n;
}
const [command, ...words] = positionals;
const print = (data, text) => console.log(values.json ? JSON.stringify(data, null, 2) : text());
function recent() {
  const files = transcripts(whole('sessions'), values.project);
  if (!files.length)
    throw new Error(
      `No sessions found${values.project ? ` for "${values.project}". Use a folder name from ~/.claude/projects` : ''}.`
    );
  return files;
}
const clip = (text, width) => (text.length > width ? `${text.slice(0, width - 1)}…` : text);

const commands = {
  pick() {
    const goal = words.join(' ');
    if (!goal) throw new Error('Say what you want to make: studio pick "an online shop"');
    for (const dir of values.from) statSync(dir);
    const all = shelves({ extra: values.from });
    const picks = pick(goal, all, { limit: whole('limit') });
    print(picks, () =>
      [
        `${picks.length} of ${all.length} skills fit, for ${picks.reduce((n, p) => n + p.cost, 0)} tokens a session:`,
        ...picks.map(
          p => `\n  ${p.name}  (${p.shelf})\n    ${clip(p.description, 150)}\n    ${p.path}`
        ),
      ].join('\n')
    );
  },

  async census() {
    const files = recent();
    const used = await skillUse(files);
    const installed = shelves({ extra: values.from }).filter(
      s => !['studio', 'library'].includes(s.shelf)
    );
    const all = installed.map(s => ({
      ...s,
      cost: listingCost(s),
      used: used.get(s.name) ?? 0,
    }));
    const tokens = all.reduce((n, s) => n + s.cost, 0);
    const opened = all.filter(s => s.used).toSorted((a, b) => b.used - a.used);
    const idle = all.filter(s => !s.used).toSorted((a, b) => b.cost - a.cost);
    print({ sessions: files.length, tokens, skills: all }, () =>
      [
        `${all.length} skills would take ${tokens.toLocaleString('en')} tokens to list in full.`,
        'Claude Code trims a listing that is too long, so some of these may never be seen.',
        `\n${opened.length} were opened in your last ${files.length} sessions, by you, Claude or an agent. The most used:`,
        ...opened.slice(0, 12).map(s => `  ${String(s.used).padStart(5)}× ${s.name}`),
        `\n${idle.length} were not. The heaviest of those, in tokens:`,
        ...idle.slice(0, 12).map(s => `  ${String(s.cost).padStart(5)}  ${s.name} (${s.shelf})`),
        '\n--json lists every skill. Look further back with --sessions 200 before you remove one.',
      ].join('\n')
    );
  },

  async replay() {
    const report = await replay(recent());
    print(report, () => {
      const lines = [
        `${report.fires.length} stops in ${report.calls.toLocaleString('en')} tool calls and ${report.turns} turns, over ${report.sessions} sessions.`,
      ];
      for (const [gate, fires] of Map.groupBy(report.fires, f => f.gate)) {
        lines.push(`\n${gate} (${fires.length})`);
        for (const f of fires.slice(0, 3))
          lines.push(`  ${clip(redact(f.on ?? '').replace(/\s+/g, ' '), 110)}`);
      }
      return lines.join('\n');
    });
  },

  async search() {
    if (!words.length) throw new Error('Say what to look for: studio search "sqlite postgres"');
    const files = recent();
    const hits = await search(words.join(' '), files);
    const day = when => new Date(when).toLocaleDateString('en-CA');
    const scope = `Looked in ${files.length} sessions, back to ${day(files.at(-1).mtimeMs)}. --sessions <n> goes further.`;
    print(hits, () =>
      hits.length
        ? hits
            .map(h => `${day(h.time)}  ${h.who}  ${h.session}:${h.line}\n    ${clip(h.quote, 300)}`)
            .concat(`\n${scope}`)
            .join('\n')
        : `Nobody said that. ${scope}`
    );
  },

  async harvest() {
    const found = await harvest(recent());
    print(found, () =>
      [
        `${found.patterns.length} mistakes recur across ${found.sessions} sessions:`,
        ...found.patterns
          .slice(0, 15)
          .map(p => `  ${p.sessions.length} sessions, ${p.times}×  ${clip(p.signature, 90)}`),
        `\n${found.corrections.length} times someone had to correct the work:`,
        ...found.corrections.slice(0, 10).map(c => `  “${clip(c.quote, 90)}”`),
      ].join('\n')
    );
  },

  async learn() {
    const result = await learn(JSON.parse(readFileSync(words[0], 'utf8')));
    if (!result.written) process.exitCode = 1;
    print(result, () =>
      result.written
        ? `Wrote ${result.path}`
        : ['Not written:', ...result.objections.map(o => `  - ${o}`)].join('\n')
    );
  },

  drop() {
    drop(JSON.parse(readFileSync(words[0], 'utf8')));
    print({ dropped: true }, () => 'Remembered. The next harvest will say so.');
  },

  stale() {
    const notes = stale(values.project);
    print(notes, () =>
      notes.length
        ? [
            `${notes.length} notes point at something that is gone. That is a reason to read them, not proof that they are wrong.`,
            ...notes
              .slice(0, 15)
              .map(
                n =>
                  `\n  ${n.path}\n    ${n.missing.length} gone: ${clip(n.missing.join(', '), 150)}`
              ),
          ].join('\n')
        : 'Every file that your notes point at is still there.'
    );
  },

  async helm() {
    const server = await serve({ port: whole('port'), extra: values.from });
    console.log(`The helm is open at http://localhost:${server.address().port}\nCtrl+C closes it.`);
  },

  forget() {
    const path = forget(words[0]);
    print({ path }, () => `Restored ${path}`);
  },
};

if (values.help || !command) console.log(HELP);
else if (!Object.hasOwn(commands, command)) {
  console.error(`There is no "${command}".\n\n${HELP}`);
  process.exitCode = 2;
} else {
  try {
    await commands[command]();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
