// A made-up session, for when there is no yard server to listen to. Judged by the real gates.
import { judge } from '../src/gates.js';

const SCRIPT = [
  ['shop', 'Read', 'src/cart.js'],
  ['shop', 'Grep', 'applyDiscount'],
  ['atlas', 'Bash', 'pnpm test'],
  ['shop', 'Edit', 'src/cart.js'],
  ['shop', 'Bash', 'node --test', true],
  ['atlas', 'Write', 'docs/routes.md'],
  ['shop', 'Edit', 'src/cart.js'],
  ['shop', 'Bash', 'node --test'],
  ['atlas', 'WebFetch', 'https://nodejs.org/api/test.html'],
  ['shop', 'Bash', 'git add -A && git commit -m "fix discount"'],
  ['atlas', 'Agent', 'Look for callers of planRoute'],
  ['shop', 'Bash', 'git add -- src/cart.js && git commit -m "fix discount"'],
  ['atlas', 'Bash', 'cd / && rm -rf *'],
];

export function practice(hear) {
  let i = 0;
  const next = () => {
    const [name, tool, label, failed = false] = SCRIPT[i % SCRIPT.length];
    const event = { session: name, name, tool, label, id: `p${i++}`, time: Date.now() };
    const input = tool === 'Bash' ? { command: label } : { file_path: label };
    hear({ ...event, kind: 'call', verdict: judge('PreToolUse', { tool, input }) });
    setTimeout(() => hear({ ...event, kind: 'result', failed }), 1700);
  };
  next();
  const timer = setInterval(next, 2600);
  return () => clearInterval(timer);
}
