// Reads Claude Code session transcripts (JSONL). Pure: lines in, facts out.

/** User records the harness wrote itself. They are not a person starting a new turn. */
const INJECTED =
  /^\s*(<(system-reminder|task-notification|local-command|command-name|bash-)|\[SYSTEM NOTIFICATION|\[Request interrupted|Stop hook feedback|Caveat: The messages below|This session is being continued)/;

/** The rows that events() can use. Most of a transcript is bookkeeping. */
export const SPOKEN = /"type":"(user|assistant|queued_command)"/;

const byHarness = row =>
  row.isMeta === true ||
  /^(hook|harness)$/.test(row.rowSource) ||
  (row.origin?.kind ?? 'human') !== 'human';

const textOf = content =>
  typeof content === 'string'
    ? content
    : (content ?? [])
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('\n');

/**
 * Flatten a transcript into events, oldest first:
 *   { kind: 'user', text }  { kind: 'text', text }
 *   { kind: 'aside', text } what a person said without starting a turn: while Claude was
 *     working, or after the name of a command
 *   { kind: 'call', id, tool, input }  { kind: 'result', id, failed, text }
 */
export function events(lines) {
  const out = [];
  lines.forEach((line, index) => {
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      return; // The first line of a tail is usually cut in half.
    }
    const at = { line: index + 1, uuid: row.uuid, time: row.timestamp, cwd: row.cwd };
    const content = row.message?.content;
    if (row.type === 'assistant' && Array.isArray(content)) {
      for (const block of content) {
        if (block.type === 'text') out.push({ kind: 'text', text: block.text, ...at });
        else if (block.type === 'tool_use')
          out.push({
            kind: 'call',
            id: block.id,
            tool: block.name,
            input: block.input ?? {},
            ...at,
          });
      }
    } else if (row.type === 'user') {
      const results = Array.isArray(content) ? content.filter(b => b.type === 'tool_result') : [];
      for (const r of results)
        out.push({
          kind: 'result',
          id: r.tool_use_id,
          failed: r.is_error === true,
          text: textOf(r.content),
          ...at,
        });
      const text = textOf(content);
      if (!results.length && text) {
        const injected = byHarness(row) || INJECTED.test(text);
        out.push({ kind: injected ? 'injected' : 'user', text, ...at });
        const typed =
          /^\s*<command-name>([^<]+)<[\s\S]*<command-args>\s*(\S[\s\S]*?)\s*<\/command-args>/.exec(
            text
          );
        if (typed) out.push({ kind: 'aside', text: `${typed[1]} ${typed[2]}`, ...at });
      }
    } else if (row.attachment?.type === 'queued_command') {
      const { prompt, origin, commandMode } = row.attachment;
      if (commandMode === 'prompt' && origin?.kind === 'human' && textOf(prompt))
        out.push({ kind: 'aside', text: textOf(prompt), ...at });
    }
  });
  return out;
}

/** Tool calls joined to their results. `failed` is undefined while a call is still running. */
export function calls(list) {
  const results = new Map(list.filter(e => e.kind === 'result').map(e => [e.id, e]));
  return list
    .filter(e => e.kind === 'call')
    .map(e => ({ ...e, failed: results.get(e.id)?.failed, result: results.get(e.id)?.text }));
}

/** Everything since a person last spoke, or undefined if that is not in these events. */
export function currentTurn(list) {
  const start = list.findLastIndex(e => e.kind === 'user');
  if (start < 0) return undefined;
  const since = list.slice(start + 1);
  // Text followed by another tool call is narration, not the end of a turn.
  const last = since.findLast(e => e.kind !== 'injected');
  return {
    id: list[start].uuid,
    asked: list[start].text,
    text: last?.kind === 'text' ? last.text : '',
    told: since
      .filter(e => e.kind === 'injected')
      .map(e => e.text)
      .join('\n'),
    tools: calls(since),
  };
}
