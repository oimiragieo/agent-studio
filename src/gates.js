// The gates. Each one is a pure function: facts in, verdict (or undefined) out.
// No I/O here, so the hook process and the helm in the browser run exactly this code.
import { commands, programName } from './shell.js';

const deny = (why, fix) => ({ decision: 'deny', why, fix });
const ask = (why, fix) => ({ decision: 'ask', why, fix });

const SHELL_TOOLS = { Bash: 'bash', PowerShell: 'pwsh' };
const shellCommands = call =>
  SHELL_TOOLS[call.tool] ? commands(call.input.command, SHELL_TOOLS[call.tool]) : [];

// ── wipe ────────────────────────────────────────────────────────────────────

const HOME = /^(~|\$HOME|\$\{HOME\}|\$env:(USERPROFILE|HOME)|%USERPROFILE%)$/i;
const SYSTEM =
  /^\/(etc|usr|var|bin|sbin|lib|boot|dev|home|Users|root|opt|System|Library|Applications)$/;
const DRIVE = /^([a-z]:|\/[a-z]|\/mnt\/[a-z])(\/(windows|users|program files( \(x86\))?))?$/i;

/** 'root' = never survivable, 'here' = everything in the current directory. */
function blastRadius(target) {
  let path = target.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  const everything = /(^|\/)(\*|\.\*|\{\*,\.\*\})$/.test(path);
  path = path.replace(/\/?(\*|\.\*|\{\*,\.\*\})$/, '');
  if (path === '' && !everything && !target.startsWith('/')) return undefined;
  if (path === '' && everything && !target.startsWith('/')) return 'here';
  path = path.replace(/(.)\/+\.?$/, '$1');
  if (path === '' || path === '/' || HOME.test(path) || SYSTEM.test(path) || DRIVE.test(path))
    return 'root';
  if (path === '.' || path === './') return 'here';
  if (/^\.\.(\/\.\.)*$/.test(path)) return 'root';
  if (/^(\.\/)?\.git$/.test(path)) return 'history';
  return undefined;
}

const has = (argv, ...flags) => argv.some(a => flags.includes(a));
const shortFlag = (argv, letter) =>
  argv.some(a => /^-[a-zA-Z]+$/.test(a) && a.slice(1).includes(letter));

function deletion({ argv, shell }) {
  const name = programName(argv[0]);
  const targets = argv
    .slice(1)
    .filter(a => !a.startsWith('-') && !(shell === 'pwsh' && /^\/[a-z]$/i.test(a)));
  if (shell === 'pwsh' && ['remove-item', 'ri', 'rm', 'del', 'erase', 'rd', 'rmdir'].includes(name))
    return argv.some(a => /^-r(e(c(u(r(s(e)?)?)?)?)?)?$/i.test(a) || /^\/s$/i.test(a)) && targets;
  if (name === 'rm') {
    return (shortFlag(argv, 'r') || shortFlag(argv, 'R') || has(argv, '--recursive')) && targets;
  }
  if (name === 'find' && has(argv, '-delete')) {
    const filtered = argv.some(a => /^-(i?name|i?path|i?regex|[acm]time|newer|size)$/.test(a));
    return targets.slice(0, 1).filter(t => !filtered || blastRadius(t) === 'root');
  }
  return false;
}

const FETCH = /^(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)$/;
const RUNS_TEXT = /^(ba|z|da|k)?sh$|^(iex|invoke-expression)$/;

function wipe(call) {
  const list = shellCommands(call);
  const fetches = list.some(c => FETCH.test(programName(c.argv[0])));
  let dir;
  let cwd;
  let fetched = false;
  for (const cmd of list) {
    const { argv, piped } = cmd;
    const name = programName(argv[0]);
    fetched = FETCH.test(name) || (piped && fetched);
    if (['cd', 'pushd', 'set-location', 'sl'].includes(name)) {
      dir = argv.filter(a => !a.startsWith('-'))[1] ?? '~';
      cwd = blastRadius(dir);
      continue;
    }

    for (const target of deletion(cmd) || []) {
      const reach = blastRadius(target);
      if (reach === 'root' || (reach === 'here' && cwd === 'root'))
        return deny(
          `This deletes recursively in ${reach === 'here' ? dir : target}, which reaches a home, system or drive root.`,
          'Name the exact directory you mean to remove.'
        );
      if (reach === 'history')
        return deny(
          'This would delete .git: every commit, branch and stash that was not pushed.',
          'Fix the repository state with git itself, or clone again beside it.'
        );
      if (reach === 'here')
        return ask(
          'This would delete everything in the current directory.',
          'Name the directory explicitly.'
        );
      if (/^\$(\{\w+\}|\w+)\/\*?$/.test(target))
        return ask(
          `If ${target.replace(/\/\*?$/, '')} is empty this becomes "rm -rf /".`,
          'Use the ${VAR:?} form, so an unset variable stops the command.'
        );
    }

    if (/^mkfs/.test(name) || (name === 'dd' && argv.some(a => /^of=\/dev\/(?!null)/.test(a))))
      return deny('This overwrites a block device.', 'Write to a file, never to a raw device.');
    const inline = argv.slice(1).filter(a => !/^-/.test(a));
    if (
      RUNS_TEXT.test(name) &&
      ((piped && fetched && !inline.length) || (fetches && inline[0]?.startsWith('$(…)')))
    )
      return ask(
        'This runs a download straight away, so nobody sees what it does.',
        'Download to a file, read it, then run it.'
      );
    if (name === 'terraform' && has(argv, 'destroy'))
      return ask('This destroys live infrastructure.', 'Show the output of a destroy plan first.');
    if (name === 'kubectl' && has(argv, 'delete') && has(argv, 'namespace', 'ns'))
      return ask('This deletes a whole namespace.', 'Delete the named resources instead.');
    if (name === 'docker' && has(argv, 'prune') && (has(argv, 'volume') || has(argv, '--volumes')))
      return ask(
        'This deletes every unused Docker volume, including other projects’ databases.',
        'Remove the volumes you made by name.'
      );

    const git = name === 'git' && gitWipe(argv, call, dir);
    if (git) return git;
  }
}

function gitWords(argv) {
  let i = 1;
  while (argv[i]?.startsWith('-')) i += ['-C', '-c'].includes(argv[i]) ? 2 : 1;
  const at = argv.indexOf('-C');
  return {
    sub: argv[i],
    rest: argv.slice(i + 1),
    dir: at > 0 && at < i ? argv[at + 1] : undefined,
  };
}

function gitWipe(argv, call, cwd) {
  const { sub, rest, dir = cwd } = gitWords(argv);
  const refs = rest.filter(a => !a.startsWith('-')).slice(1);
  const trunk = r => /^(\+|:|.*:)?(refs\/heads\/)?(main|master|trunk)$/.test(r);
  if (sub === 'push') {
    const forced = has(rest, '--force', '--mirror') || shortFlag(rest, 'f');
    const plus = refs.some(r => r.startsWith('+') && trunk(r));
    const gone =
      refs.some(r => /^:/.test(r) && trunk(r)) || (has(rest, '--delete') && refs.some(trunk));
    if (gone || plus || (forced && (!refs.length || refs.some(trunk))))
      return deny(
        'This rewrites or deletes the shared trunk for everyone.',
        'Push a branch and merge it, or use --force-with-lease on your own branch.'
      );
  }
  if (sub === 'stash' && has(rest, 'clear'))
    return ask('This deletes every stash, including ones you did not make.', 'Drop them by name.');
  if (
    (sub === 'reset' && has(rest, '--hard')) ||
    (sub === 'clean' && (shortFlag(rest, 'f') || has(rest, '--force')) && !shortFlag(rest, 'n')) ||
    (['checkout', 'restore'].includes(sub) && has(rest, '.') && !has(rest, '--staged'))
  ) {
    // Routine in a clean tree, so only speak when there is something to lose.
    const lost = call.uncommitted?.(dir) ?? 0;
    if (lost)
      return ask(
        `"git ${sub}" would throw away ${lost} uncommitted ${lost === 1 ? 'file' : 'files'}, and git cannot bring them back.`,
        'Look at git status, then stash or commit what is there.'
      );
  }
}

// ── secrets ─────────────────────────────────────────────────────────────────

const SECRETS = [
  ['an AWS access key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['a GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/],
  ['an Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{24,}/],
  ['an OpenAI API key', /\bsk-(?:proj-|svcacct-)[A-Za-z0-9_-]{24,}/],
  ['a Slack token', /\bxox[abprs]-[A-Za-z0-9-]{20,}/],
  ['a Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['a live Stripe key', /\b[rs]k_live_[0-9A-Za-z]{20,}/],
  ['a GitLab token', /\bglpat-[0-9A-Za-z_-]{20,}/],
  ['an npm token', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['a Hugging Face token', /\bhf_[A-Za-z0-9]{30,}\b/],
  ['an NVIDIA API key', /\bnvapi-[\w-]{20,}/],
  // A name without a dot, such as localhost or db, is this machine or one of its containers.
  [
    'a password in a URL',
    /\b[a-z][a-z+]*:\/\/[^\s:@/$<{"']+:[^\s:@/$<{"']{8,}@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i,
  ],
  ['a private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s*[A-Za-z0-9+/=]{20,}/],
];
const PLACEHOLDER = /example|placeholder|your[-_]?|x{6,}|0{8,}|1234567|abcdef|redacted|dummy|fake/i;

export function findSecret(text) {
  for (const [label, pattern] of SECRETS) {
    const hit = pattern.exec(text);
    if (hit && !PLACEHOLDER.test(hit[0]) && new Set(hit[0]).size > 10) return label;
  }
}

// Text from a transcript may hold codes that move the cursor, fill the clipboard or reverse a line.
const CODES =
  // eslint-disable-next-line no-control-regex -- control characters are what it looks for
  /\x1b\][\s\S]*?(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g;
// What no gate should stop, but nobody needs to read either: a value that its name calls secret.
const NAMED =
  /((?:[\w-]*(?:api[_-]?key|password|passwd|secret|auth[_-]?token|access[_-]?token)|\bauthorization|[?&](?:token|key|sig|signature))["']?\s*[:=]\s*["']?|--(?:password|token|api-key)\s+)([^\s"'&,;)}<$[][^\s"'&,;)}]{5,})/gi;

/** Safe to show: no terminal codes, no credentials. Cut it afterwards, never before. */
export const redact = text =>
  SECRETS.reduce(
    (t, [, p]) => t.replace(new RegExp(p, 'g' + p.flags), '[redacted]'),
    // Codes go first, because one inside a key would hide it.
    String(text).replace(CODES, '')
  )
    .replace(/\b(Bearer|Basic)\s+[\w.~+/-]{8,}=*/gi, '$1 [redacted]')
    .replace(NAMED, '$1[redacted]');

function secrets(call) {
  const { file_path: file = '', content, new_string, command, edits } = call.input;
  if (/(^|[\\/])\.env(\.(?!example|sample|template)[\w.-]+)?$/i.test(file)) return;
  const label = findSecret(
    [content, new_string, command, ...(edits ?? []).map(e => e.new_string)]
      .filter(Boolean)
      .join('\n')
  );
  if (label)
    return deny(
      `This contains ${label}. Once written it reaches transcripts, diffs and history.`,
      'Read it from the environment or an ignored .env file, and rotate it if it was real. A test can build its fake from pieces.'
    );
}

// ── small, sharp ones ───────────────────────────────────────────────────────

function sweep(call) {
  for (const { argv } of shellCommands(call)) {
    if (programName(argv[0]) !== 'git') continue;
    const { sub, rest } = gitWords(argv);
    const wide = rest.some(a => ['-A', '--all', '.', './', '*', ':/'].includes(a));
    if (sub === 'add' && wide && !has(rest, '-n', '--dry-run', '-p', '--patch'))
      return deny(
        'This stages whatever is dirty: scratch files, another agent’s half-finished edits, secrets.',
        'Stage by name: git add -- <paths>.'
      );
  }
}

function skipchecks(call) {
  for (const { argv } of shellCommands(call)) {
    if (programName(argv[0]) !== 'git') continue;
    const { sub, rest } = gitWords(argv);
    const checked = ['commit', 'push', 'merge', 'rebase'].includes(sub) && !has(rest, '--delete');
    if (checked && has(rest, '--no-verify'))
      return deny(
        'This skips the project’s own checks, so a failure ships unseen.',
        'Run the hook, read what fails and fix that.'
      );
    if (sub === 'commit' && shortFlag(rest, 'n'))
      return deny('"commit -n" is --no-verify: it skips the project’s checks.', 'Fix what fails.');
  }
}

function namespace(call) {
  // A path given to an MCP server may be on another machine.
  if (call.platform !== 'win32' || SHELL_TOOLS[call.tool] || /^mcp__/.test(call.tool)) return;
  const path = String(call.input.file_path ?? call.input.notebook_path ?? call.input.path ?? '');
  const drive = /^\/(?:mnt\/)?([a-z])\//i.exec(path);
  if (drive)
    return deny(
      `${path.startsWith('/mnt/') ? 'That is a WSL path' : 'That is a Git Bash path'}, and file tools cannot open it.`,
      `Use ${drive[1].toUpperCase()}:/${path.slice(drive[0].length)}`
    );
  if (/^(\/tmp(\/|$)|~[\\/])/.test(path))
    return deny(
      `File tools do not understand ${path.startsWith('~') ? '"~"' : 'Git Bash’s /tmp'} on Windows.`,
      'Run cygpath -w on the path in Bash and use the result.'
    );
  const name = path.split(/[\\/]/).pop();
  if (call.tool === 'Write' && /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name))
    return deny(
      `Windows keeps the name "${name}" for a device, so git and most programs could not open or delete the file.`,
      'Choose another name.'
    );
  if (call.tool === 'Write' && /^[^:]{2,}:/.test(name))
    return deny(
      `On Windows the text would vanish into a hidden stream of a file called "${name.split(':')[0]}".`,
      'Leave the colon out of the name.'
    );
}

const INTERPRETER = /^(python[\d.]*|py|node|ruby|perl)$/;
const LITERAL = /(?:\b[rR])?('''|"""|['"])(?:\\[\s\S]|(?!\1)[\s\S])*?\1/g;
const WRITES = /write_text\s*\(|write_bytes\s*\(|writeFile|open\s*\([^)]*,\s*['"][wa]/;
const EATEN = /(?<!\\)(?:\\\\)*\\[abfv]|\b[A-Z]:(?:\\\w+)*\\[nrt]/;

function escapes(call) {
  const code = call.input.command;
  if (call.tool !== 'Bash' || typeof code !== 'string') return;
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(code))
    return deny(
      'The command already contains control bytes: an escape such as \\b was eaten on the way here.',
      'Write the script with the Write tool, then run the file.'
    );
  const corrupts = script =>
    WRITES.test(script) && script.match(LITERAL)?.some(s => !/^[rR]/.test(s) && EATEN.test(s));
  const scripts = commands(code)
    .filter(c => INTERPRETER.test(programName(c.argv[0])))
    .map(({ argv, stdin }) => stdin ?? argv[argv.findIndex(a => /^(-c|-e|--eval)$/.test(a)) + 1]);
  if (scripts.some(corrupts))
    return deny(
      'This inline script writes a file from a string holding \\b, \\a, \\f, \\v or a C:\\new-style path. The bytes on disk will not be what you read here.',
      'Write the script with the Write tool, then run the file.'
    );
}

// A check switched off: for a line, a file or a test. ECC protects the whole config file instead,
// but turning a rule off is sometimes right. Not saying why never is.
const MUTES = [
  /eslint-disable(?:-next-line|-line)?\b(?:\s+[\w@/,\s-]*?(?=\s--|\*\/|$))?/,
  /@ts-(?:ignore|nocheck|expect-error)\b/,
  // Naming the one rule, as in ignore[arg-type] or noqa: F401, is how Python says why.
  /#\s*type:\s*ignore\b(?!\[)/,
  /#\s*noqa\b(?!:)/,
  /\b(?:it|test|describe)\.skip\(|\bx(?:it|describe|test)\(/,
  /@(?:pytest\.mark|unittest)\.skip\b(?!if)|@(?:Disabled|Ignore)\b|#\[ignore\b/,
];
/** Two words of explanation, in a comment on the line or above it, or as the marker's own text. */
const EXPLAINED = /(?:\/\/|\/\*|#|--|:|=|\(\s*)\s*["']?[a-z][\w'’-]+[\s,]+[\w'’#-]+/i;

function silenced(text) {
  const lines = String(text ?? '').split('\n');
  return lines.filter((line, i) => {
    const mark = MUTES.find(m => m.test(line));
    if (!mark) return false;
    const above = /^\s*(\/\/|#|\*|\/\*)/.test(lines[i - 1] ?? '') ? lines[i - 1] : '';
    // The name of a skipped test says what is skipped, not why.
    const rest = line.replace(mark, ' // ').replace(/\/\/ \s*(["'`]).*?\1\s*,.*$/, '');
    return !EXPLAINED.test(rest) && !EXPLAINED.test(above.replace(mark, ''));
  });
}

function mute(call) {
  const edits = call.input.edits ?? [call.input];
  for (const { old_string, new_string } of edits) {
    if (typeof old_string !== 'string') continue;
    const added = silenced(new_string);
    if (added.length > silenced(old_string).length)
      return deny(
        `This switches a check off without saying why: ${added.at(-1).trim().slice(0, 80)}`,
        'Fix what it reports. If the check is wrong here, say why in a comment beside it.'
      );
  }
}

function repeat(call) {
  const same = JSON.stringify([call.tool, call.input]);
  const last = (call.history ?? []).slice(-3);
  if (last.length === 3 && last.every(h => h.failed && JSON.stringify([h.tool, h.input]) === same))
    return deny(
      'This exact call has just failed three times in a row.',
      'Read the last error, change one thing, or find out what it depends on.'
    );
}

const NO_ANSWER =
  /\btimed? ?out\b|ETIMEDOUT|ECONNRESET|socket hang up|\b50[234] (?:bad|service|gateway)/i;
const SENDS = /^mcp__.*_(create|send|post|publish|submit|reply|forward|pay|charge|order|book)/i;

/** Whether a call puts something in front of other people, where doing it twice shows. */
function sends(call) {
  if (SENDS.test(call.tool)) return true;
  return shellCommands(call).some(({ argv }) => {
    const name = programName(argv[0]);
    const verb = argv.slice(1).filter(a => !a.startsWith('-'));
    if (name === 'gh') return /^(create|comment|review)$/.test(verb[1]);
    if (/^(npm|pnpm|yarn|cargo)$/.test(name)) return verb[0] === 'publish';
    if (name === 'twine') return verb[0] === 'upload';
    return (
      name === 'curl' &&
      argv.some(a => /^(-XPOST|POST|-d|--data(-\w+)?|--json|-F|--form)$/.test(a)) &&
      !argv.some(a => /\/\/(localhost|127\.)/.test(a))
    );
  });
}

// NOCA keeps "unknown" apart from "failed": without an answer, it may well have happened.
function resend(call) {
  const last = call.history?.at(-1);
  if (!last || last.tool !== call.tool) return;
  if (JSON.stringify(last.input) !== JSON.stringify(call.input)) return;
  if (NO_ANSWER.test(String(last.result ?? '').slice(0, 600)) && sends(call))
    return ask(
      'This was just sent and no answer came back, so it may already have happened.',
      'Look first whether it did. Send it again only if it did not.'
    );
}

// ── end of turn ─────────────────────────────────────────────────────────────

const prose = text =>
  text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/[“"][^”"\n]{0,200}[”"]/g, ' ');
const sentences = text => prose(text).split(/(?<=[.!?:])\s+|\n+/);
const RECEIPT = /^\s*STOP-RECEIPT:\s*\S+/m;
const BLOCKER =
  /\b(blocked (on|by)|waiting (on|for) (ci|the build|review)|irreversible|can(?:no|')t be undone|costs?\b.*\$|\$\d|credential|password|log ?in|publicly?|production|delet\w+)\b/i;

const PARKED = [
  /\b(want|would you like|do you want) me to\b/i,
  /\b(shall|should) i (go|start|proceed|continue|implement|apply|fix|run|add|do)\b/i,
  /\bsay the word\b|\bjust say (go|so)\b|\b(standing by|awaiting your (go|nod))\b/i,
  /\bif you(?:'d| would)? (?:like|want|prefer),? i (?:can|could|will)\b|\bi can .{1,60} if you(?:'d)? (?:like|want)\b/i,
  /\bnext,? i(?:'ll| will) \w+|\bi(?:'ll| will) (?:now )?(?:start|begin|proceed|move on)\b/i,
  /\b(isn't|is not|not yet) (?:yet )?(wired|hooked up|integrated|enabled)\b/i,
];

function stall(turn) {
  if (RECEIPT.test(turn.text)) return;
  const tail = sentences(turn.text).slice(-6);
  const hit = tail.find(s => PARKED.some(p => p.test(s)) && !BLOCKER.test(s));
  if (hit)
    return deny(
      `The turn ends by parking work: “${hit.trim().slice(0, 120)}”`,
      'If it is reversible and in scope, do it now. If something real blocks it, end with "STOP-RECEIPT: <what blocks it>".'
    );
}

const RAN = [
  [
    /\b(?:all |the |\d+ )?tests? (?:now |all |still )?pass(?:es|ed)?\b|\bsuite is green\b/i,
    /\b(test|jest|vitest|pytest|mocha|rspec|check|verify|tox|nox|ctest|gradle|mvn)\b/i,
    'tests pass',
  ],
  [
    /\b(?:build|typecheck|lint(?:er|ing)?) (?:now |still )?(?:passes|succeeds|is clean|is green)\b/i,
    /\b(build|tsc|typecheck|lint|eslint|ruff|mypy|clippy|check|compile|make|gradle|mvn|cargo|go)\b/i,
    'the build or lint is clean',
  ],
];
const ABSENT =
  /\b(does(?: not|n't) exist (?:anywhere|in the (?:repo|codebase))|no (?:other )?(?:references|callers|usages)\b|nothing (?:references|calls|uses)|never (?:called|used) anywhere)\b/i;
const SEARCH = /\b(rg|grep|find|ls|fd|ag|git grep|Get-ChildItem|Select-String)\b/i;

/** Proof may also arrive as output: from a script, a watcher or another agent. */
const REPORTED =
  /\b(pass(?:ed|es|ing)?|succe(?:ss|eded)|green|clean|0 (?:fail\w*|errors?|problems))\b|✓|✔/i;
const EDITS = /^(Write|(Multi|Notebook)?Edit)$/;
const NOT_CODE = /\.(mdx?|txt|rst|jpe?g|png|svg)$|[\\/](te?mp|scratchpad)[\\/]/i;

function unproven(turn) {
  // A check that ran before the last change says nothing about what is there now.
  const edited = turn.tools.findLastIndex(
    t => EDITS.test(t.tool) && !t.failed && !NOT_CODE.test(t.input.file_path ?? '')
  );
  const commandsOf = tools =>
    tools.filter(t => SHELL_TOOLS[t.tool] && !t.failed).map(t => String(t.input.command ?? ''));
  const since = turn.tools.slice(edited + 1);
  const ran = commandsOf(since);
  const reported = [turn.told, ...since.map(t => t.result)].some(o => REPORTED.test(o ?? ''));
  const spoken = sentences(turn.text).filter(
    s =>
      !/\b(should|would|will|once|if|until|when|expect|unless|subject to|depends|need|did(?: not|n't)|have(?: not|n't)|not)\b/i.test(
        s
      )
  );
  for (const [claim, proof, label] of RAN)
    if (!reported && spoken.some(s => claim.test(s)) && !ran.some(c => proof.test(c)))
      return deny(
        commandsOf(turn.tools).some(c => proof.test(c))
          ? `You said ${label}, but ${turn.tools[edited].input.file_path.split(/[\\/]/).pop()} changed after the last command that could have shown it.`
          : `You said ${label}, and no command in this turn could have shown it.`,
        'Run it now and report what it printed, or say plainly that you did not run it.'
      );
  const searched =
    turn.tools.some(t => ['Grep', 'Glob', 'Agent', 'Task', 'LSP'].includes(t.tool)) ||
    turn.tools.some(t => SHELL_TOOLS[t.tool] && SEARCH.test(t.input.command));
  if (!searched && sentences(turn.text).some(s => ABSENT.test(s)))
    return deny(
      'You said something has no uses, and nothing in this turn searched for them.',
      'Search now (dot-directories included), then state the scope you searched.'
    );
}

const DEFECT =
  /\b(fail(?:s|ed|ing|ures?)?|broken|bug|regression|flaky|error(?:s|ing)?|violation)\b/i;
const DODGE =
  /\b(pre-?existing|not (?:mine|caused by (?:me|my))|unrelated to (?:this|my)|out of scope|only fails locally|someone else's|leav(?:e|ing) (?:it|them|that) (?:as is|alone|for now)|won't fix)\b/i;

function walkpast(turn) {
  if (RECEIPT.test(turn.text)) return;
  const hit = sentences(turn.text).find(
    s => DEFECT.test(s) && DODGE.test(s) && !/\b(fixed|filed|opened|task|issue #?\d+)\b/i.test(s)
  );
  if (hit)
    return deny(
      `You found a defect and stepped over it: “${hit.trim().slice(0, 120)}”`,
      'Fix it, or record it where it will be found again and name that place.'
    );
}

// ── the frame ───────────────────────────────────────────────────────────────

/** Order matters: the first verdict wins, so the least survivable harm comes first. */
export const GATES = [
  { id: 'wipe', event: 'PreToolUse', run: wipe, stops: 'Deletes that reach a root, .git or trunk' },
  { id: 'secrets', event: 'PreToolUse', run: secrets, stops: 'Live credentials written or run' },
  { id: 'skipchecks', event: 'PreToolUse', run: skipchecks, stops: 'Commits that dodge checks' },
  { id: 'sweep', event: 'PreToolUse', run: sweep, stops: 'Staging everything that is dirty' },
  { id: 'namespace', event: 'PreToolUse', run: namespace, stops: 'Paths the tool cannot open' },
  { id: 'escapes', event: 'PreToolUse', run: escapes, stops: 'Inline scripts that corrupt bytes' },
  { id: 'mute', event: 'PreToolUse', run: mute, stops: 'Checks switched off without a reason' },
  { id: 'repeat', event: 'PreToolUse', run: repeat, stops: 'The same failing call, again' },
  { id: 'resend', event: 'PreToolUse', run: resend, stops: 'Sending twice what got no answer' },
  { id: 'unproven', event: 'Stop', run: unproven, stops: 'Claims nothing in the turn proved' },
  { id: 'walkpast', event: 'Stop', run: walkpast, stops: 'Defects noticed and left' },
  { id: 'stall', event: 'Stop', run: stall, stops: 'Turns that end by asking to continue' },
];

/**
 * Run every gate for an event. A gate that throws is skipped: a broken gate must not stop work.
 * @returns {{gate: string, decision: 'deny'|'ask', why: string, fix: string} | undefined}
 */
export function judge(event, facts, off = []) {
  for (const { id, event: on, run } of GATES) {
    if (on !== event || off.includes(id)) continue;
    let verdict;
    try {
      verdict = run(facts);
    } catch (error) {
      facts.onError?.(id, error);
    }
    if (verdict) return { gate: id, ...verdict };
  }
}
