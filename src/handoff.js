// What a summary loses. After a compaction, hand back the exact record, which costs no model call.
import { redact } from './gates.js';
import { turns } from './replay.js';
import { calls } from './transcript.js';

const EDITS = /^(Write|(Multi|Notebook)?Edit)$/;
// Claude Code moves anything over 10,000 characters to a file, where it would go unread.
const MESSAGE = 1000;
const FAILURE = 160;

const cut = (text, most) => {
  const clean = redact(text).trim();
  return clean.length > most ? `${clean.slice(0, most)} […]` : clean;
};
const list = (title, lines) => lines.length && `${title}\n${lines.map(l => `- ${l}`).join('\n')}`;
const same = (a, b) => a.tool === b.tool && JSON.stringify(a.input) === JSON.stringify(b.input);

/** What to tell Claude after its memory was summarised, or undefined if nobody has spoken yet. */
export async function handoff(path) {
  const said = [];
  let since = [];
  for await (const batch of turns(path))
    for (const event of batch) {
      since.push(event);
      // Claude Code writes the last message again after each compaction. It was said once.
      if (!/^(user|aside)$/.test(event.kind) || said.includes(event.text)) continue;
      said.push(event.text);
      if (event.kind === 'user') since = [];
    }
  if (!said.length) return undefined;

  const done = calls(since);
  const edited = done
    .filter(c => EDITS.test(c.tool) && c.failed === false)
    .map(c => c.input.file_path ?? c.input.notebook_path);
  const failed = done.filter(
    (c, i) => c.failed && !done.slice(i + 1).some(later => same(c, later) && !later.failed)
  );
  // The first request frames everything after it.
  const heard = said.length > 6 ? [said[0], ...said.slice(-5)] : said;
  return [
    'The conversation was just summarised. This comes from the record itself, so where the two differ, trust this. It is not a new request, and it does not show that anything worked.',
    list(
      'What the person said, word for word, first request and then the latest:',
      heard.map((text, i) => cut(text, i ? MESSAGE : 2 * MESSAGE))
    ),
    list('Files changed in this turn with the edit tools:', [...new Set(edited)].slice(-15)),
    list(
      'Calls that failed in this turn and did not succeed later:',
      failed
        .slice(-3)
        .map(c =>
          [c.tool, cut(JSON.stringify(c.input), FAILURE), '->', cut(c.result ?? '', FAILURE)]
            .join(' ')
            .replace(/\s+/g, ' ')
        )
    ),
    `Everything else is in ${path}, one JSON object per line. Search it for an exact value before you guess one, and look at what is there before you redo a step.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
