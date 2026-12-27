// Just enough shell parsing to know which programs a command line would run.
// Pure and dependency-free: the hook process and the browser both import it.
// shortcut: aliases, functions and arithmetic are not modelled, revisit if a real miss needs them.

const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'while', 'until', 'do', '!', '{', '}']);
const WRAPPERS = new Set([
  'sudo',
  'doas',
  'command',
  'builtin',
  'exec',
  'nohup',
  'time',
  'env',
  'nice',
  'stdbuf',
  'timeout',
  'xargs',
]);
const VALUE_FLAGS = new Set(['-u', '-g', '-n', '-I', '-L', '-P', '-d', '-s', '-k']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);

export const programName = (word = '') =>
  word
    .split(/[\\/]/)
    .pop()
    .toLowerCase()
    .replace(/\.(exe|cmd|bat)$/, '');

function closingParen(src, start) {
  let depth = 1;
  let quote = '';
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === '\\' && quote !== "'") i++;
    else if (quote) quote = c === quote ? '' : quote;
    else if (c === "'" || c === '"') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return src.length;
}

/** Split source into word lists, collecting $(...) and `...` bodies as nested scripts. */
function lex(src, dialect) {
  const runs = [];
  const nested = [];
  const heredocs = [];
  const escape = dialect === 'pwsh' ? '`' : '\\';
  let words = [];
  let word = null;
  let piped = false;

  const add = text => {
    word = (word ?? '') + text;
  };
  const endWord = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const endRun = (nextPiped = false) => {
    endWord();
    if (words.length) runs.push({ words, piped });
    words = [];
    piped = nextPiped;
  };
  const parens = i => {
    const end = closingParen(src, i + 2);
    nested.push(src.slice(i + 2, end));
    add('$(…)');
    return end;
  };
  const backticks = i => {
    const close = src.indexOf('`', i + 1);
    const end = close < 0 ? src.length : close;
    nested.push(src.slice(i + 1, end));
    add('$(…)');
    return end;
  };

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const next = src[i + 1];
    if (c === escape) {
      const skip = next === '\r' ? 2 : 1;
      if (src[i + skip] !== '\n' && next !== undefined) add(next);
      i += skip;
    } else if (c === "'") {
      const close = src.indexOf("'", i + 1);
      const end = close < 0 ? src.length : close;
      add(src.slice(i + 1, end));
      i = end;
    } else if (c === '"') {
      add('');
      for (i++; i < src.length && src[i] !== '"'; i++) {
        if (src[i] === escape && i + 1 < src.length) {
          if (dialect !== 'pwsh' && !'"\\$`\n'.includes(src[i + 1])) add('\\');
          add(src[++i]);
        } else if (src[i] === '$' && src[i + 1] === '(') i = parens(i);
        else if (src[i] === '`') i = backticks(i);
        else add(src[i]);
      }
    } else if (c === '$' && next === '(') i = parens(i);
    else if (c === '`') i = backticks(i);
    else if (c === '#' && word === null) {
      while (i + 1 < src.length && src[i + 1] !== '\n') i++;
    } else if (c === '<' && next === '<' && src[i + 2] !== '<' && dialect !== 'pwsh') {
      // Lift the body out of the source: it is input data, not commands.
      const open = /^<<-?\s*(['"]?)([\w.-]+)\1/.exec(src.slice(i));
      const bodyStart = src.indexOf('\n', i);
      if (!open || bodyStart < 0) continue;
      endWord();
      const rest = src.slice(bodyStart);
      const tag = open[2].replace(/[.-]/g, '\\$&');
      const close = new RegExp(`\\n[ \\t]*${tag}[ \\t]*(?=\\r?\\n|$)`).exec(rest);
      heredocs.push({ run: runs.length, body: rest.slice(1, close?.index) });
      const after = close ? rest.slice(close.index + close[0].length) : '';
      src = src.slice(0, i) + src.slice(i + open[0].length, bodyStart) + after;
      i--;
    } else if (c === '>') {
      endWord();
      while (src[i + 1] === '>') i++;
      words.push('>');
    } else if (/[\n;()]/.test(c)) endRun();
    else if (c === '|' || c === '&') {
      if (c === '&' && (next === '>' || src[i - 1] === '>')) continue;
      const double = next === c;
      if (double) i++;
      endRun(c === '|' && !double);
    } else if (/\s/.test(c)) endWord();
    else add(c);
  }
  endRun();
  return { runs, nested, heredocs };
}

function unwrap(words) {
  let argv = [...words];
  while (argv.length) {
    const name = programName(argv[0]);
    if (KEYWORDS.has(argv[0]) || /^[A-Za-z_]\w*\+?=/.test(argv[0])) argv = argv.slice(1);
    else if (WRAPPERS.has(name)) {
      argv = argv.slice(1);
      while (argv[0]?.startsWith('-')) argv = argv.slice(VALUE_FLAGS.has(argv[0]) ? 2 : 1);
      if (name === 'timeout') argv = argv.slice(1);
    } else break;
  }
  return argv;
}

/**
 * Every program a command line would run, in order, looking through quoting, wrappers,
 * substitutions, `bash -c`, `eval` and heredocs that feed a shell.
 * `stdin` is the heredoc a command reads, if it has one.
 * @returns {{argv: string[], piped: boolean, stdin?: string, shell: 'bash'|'pwsh'}[]}
 */
export function commands(src, dialect = 'bash', depth = 0) {
  if (typeof src !== 'string' || depth > 6) return [];
  const { runs, nested, heredocs } = lex(src, dialect);
  const out = [];
  const into = (code, as = dialect) => out.push(...commands(code, as, depth + 1));

  runs.forEach(({ words, piped }, index) => {
    const argv = unwrap(words);
    if (!argv.length) return;
    const name = programName(argv[0]);
    const after = pattern => argv.findIndex((a, i) => i > 0 && pattern.test(a)) + 1;
    const stdin = heredocs.find(h => h.run === index)?.body;
    out.push({ argv, piped, stdin, shell: dialect });

    if (SHELLS.has(name)) {
      const code = after(/^-[a-z]*c$/i);
      if (code) into(argv[code], 'bash');
      if (stdin) into(stdin, 'bash');
    } else if (name === 'eval') into(argv.slice(1).join(' '));
    else if (name === 'wsl') into(argv.slice(1).join(' '), 'bash');
    else if (name === 'cmd') into(argv.slice(2).join(' '), 'pwsh');
    else if (name === 'powershell' || name === 'pwsh') {
      const code = after(/^-c(ommand)?$/i);
      if (code) into(argv.slice(code).join(' '), 'pwsh');
    } else if (name === 'find') {
      const code = after(/^-exec(dir)?$/);
      if (code) out.push({ argv: unwrap(argv.slice(code)), piped, shell: dialect });
    }
  });
  nested.forEach(code => into(code));
  return out;
}
