// Follows the sessions that are running right now and reports each tool call as it happens.
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { judge, redact } from './gates.js';
import { transcripts } from './replay.js';
import { tail } from './tail.js';
import { events } from './transcript.js';

const KB = 1024;

/** A short name for what a call does. Transcripts are private, so say little and redact it. */
export function label(tool, input = {}) {
  const what =
    input.command ??
    input.file_path ??
    input.notebook_path ??
    input.pattern ??
    input.skill ??
    input.url ??
    input.query ??
    input.description ??
    '';
  // Cut after redacting: half a credential would no longer look like one.
  return redact(what).replace(/\s+/g, ' ').trim().slice(0, 160);
}

function describe(event, session, history) {
  const base = { session: session.session, project: session.project, time: event.time };
  if (event.kind === 'call') {
    const { tool, input, id } = event;
    const verdict = judge('PreToolUse', {
      tool,
      input,
      platform: process.platform,
      history: [...history],
    });
    history.push({ tool, input, id });
    if (history.length > 8) history.shift();
    return { ...base, kind: 'call', id, tool, label: label(tool, input), verdict };
  }
  if (event.kind === 'result') {
    const call = history.find(c => c.id === event.id);
    if (call) call.failed = event.failed;
    return { ...base, kind: 'result', id: event.id, failed: event.failed };
  }
  // What people and Claude say to each other stays out of the yard.
  if (event.kind === 'user' || event.kind === 'text') return { ...base, kind: event.kind };
}

/** Bytes appended since `from`, up to the last whole line. */
function appended(path, from) {
  const { size } = statSync(path);
  if (size <= from) return { lines: [], to: Math.min(from, size) };
  const buffer = Buffer.alloc(Math.min(size - from, 4096 * KB));
  const fd = openSync(path, 'r');
  try {
    readSync(fd, buffer, 0, buffer.length, from);
  } finally {
    closeSync(fd);
  }
  const end = buffer.lastIndexOf(10) + 1;
  // A line longer than the buffer would stall us for ever, so step over it.
  if (!end) return { lines: [], to: buffer.length === 4096 * KB ? from + buffer.length : from };
  return { lines: buffer.toString('utf8', 0, end).split('\n').filter(Boolean), to: from + end };
}

/**
 * Watch the most recent sessions.
 * @param {(event: object) => void} send
 * @returns {() => void} stop
 */
export function follow(send, { trains = 4, every = 600 } = {}) {
  const watched = new Map();
  let ticks = 0;

  const look = () => {
    if (ticks++ % 10 === 0)
      for (const file of transcripts(trains).reverse()) {
        if (watched.has(file.path)) continue;
        const session = { ...file, to: file.size, history: [] };
        watched.set(file.path, session);
        const recent = events(tail(file.path, 256 * KB)).filter(e => e.kind !== 'injected');
        for (const event of recent.slice(-40)) emit(event, session, true);
      }
    for (const [path, session] of watched) {
      try {
        const { lines, to } = appended(path, session.to);
        session.to = to;
        for (const event of events(lines)) emit(event, session, false);
      } catch {
        watched.delete(path); // Deleted or locked: pick it up again if it comes back.
      }
    }
  };
  const emit = (event, session, past) => {
    const said = describe(event, session, session.history);
    if (said) send(past ? { ...said, past } : said);
  };

  look();
  const timer = setInterval(look, every);
  return () => clearInterval(timer);
}
