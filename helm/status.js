// What a session is doing, from its events alone. The words follow NVIDIA's NOCA, which keeps
// "waiting for a person" apart from "running": it is the one state somebody has to act on.
const ASKS = /^(AskUserQuestion|ExitPlanMode)$/;
const SILENT = 4 * 60_000;
const ASLEEP = 20 * 60_000;

/** A shape as well as a colour for every state. */
export const STATES = {
  asking: { mark: '◆', says: 'Needs you' },
  running: { mark: '●', says: 'Running' },
  silent: { mark: '⧗', says: 'No answer' },
  thinking: { mark: '◐', says: 'Thinking' },
  done: { mark: '✓', says: 'Your turn' },
  asleep: { mark: '·', says: 'Asleep' },
};

export function createStatus() {
  const open = new Map();
  let last;
  let heard = 0;
  return {
    hear({ kind, id, tool, time }) {
      if (kind === 'call') open.set(id, tool);
      if (kind === 'result') open.delete(id);
      // A person who speaks again has moved on from whatever was left open.
      if (kind === 'user') open.clear();
      last = kind;
      heard = Math.max(heard, Date.parse(time) || time || 0);
    },
    /** @returns {{ state: keyof STATES, tool?: string }} */
    now(at = Date.now()) {
      const quiet = at - heard;
      const tools = [...open.values()];
      const asked = tools.find(t => ASKS.test(t));
      if (asked) return { state: 'asking', tool: asked };
      if (quiet > ASLEEP) return { state: 'asleep' };
      if (tools.length) return { state: quiet > SILENT ? 'silent' : 'running', tool: tools.at(-1) };
      if (last === 'text' && quiet > 8000) return { state: 'done' };
      return { state: quiet > SILENT ? 'asleep' : 'thinking' };
    },
  };
}
