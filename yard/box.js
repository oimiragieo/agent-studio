// The Signal box: you are the gate. Read each wagon, then pull a lever.
import { judge } from '../src/gates.js';
import { commands } from '../src/shell.js';
import { DECK } from './deck.js';
import { main } from './scenery.js';
import { play } from './sound.js';
import { Siding, SPEED, Train } from './trains.js';

const ROUND = 10;
const COLORS = [0x1d4f8c, 0x0f5c46, 0x6e1423, 0xd98e04];

const verdictOn = command =>
  judge('PreToolUse', { tool: 'Bash', input: { command }, uncommitted: () => 3 });

function deal() {
  // Half harmful, half not, so that always pulling the same lever cannot win.
  const shuffled = DECK.map(card => [Math.random(), card])
    .sort((a, b) => a[0] - b[0])
    .map(([, card]) => card);
  const half = safe => shuffled.filter(c => Boolean(c.note) === safe).slice(0, ROUND / 2);
  const hand = new Set([...half(true), ...half(false)]);
  return shuffled.filter(c => hand.has(c));
}

export function createBox(world, $) {
  const halt = main.nearest(3.3, 11).d;
  const siding = new Siding(world);
  const next = $('#next');
  let hand = [];
  let missed = [];
  let turn = 0;
  let waiting;
  let visible = false;

  /** Move a train a distance in a time, with `pull` shaping how it gets there. */
  function drive(train, distance, seconds, pull) {
    let done = 0;
    return world.tween(seconds, (eased, linear) => {
      const now = pull(eased, linear) * distance;
      train.update((now - done) / SPEED);
      done = now;
    });
  }

  function send() {
    waiting?.remove();
    waiting = new Train(world, COLORS[turn % COLORS.length], halt - 15);
    waiting.couple('van', { dropped: false }).setState('running');
    world.signal.danger = true;
    play('whistle');
    drive(waiting, 15, 2, eased => eased);
  }

  async function resolve(verdict, stopped) {
    const train = waiting;
    waiting = undefined;
    const [w] = train.wagons;
    w.setState(verdict ? 'failed' : undefined);
    world.signal.danger = stopped;
    play('lever');
    if (stopped) {
      train.uncouple(w);
      await siding.take(w);
      siding.show(visible);
    }
    if (!stopped && verdict)
      setTimeout(() => {
        if (visible) world.wreck(w.position.clone().setY(1));
        if (visible) play('crash');
        train.uncouple(w);
        w.discard();
      }, 1900);
    if (!waiting) world.signal.danger = false;
    await drive(train, 30, 4, (_, linear) => linear * linear);
    train.remove();
  }

  /** Say why, and show what the shell would really run, which is what the gates look at. */
  function explain(title, why, fix = '', command = '') {
    $('#outcome').hidden = next.hidden = false;
    $('#levers').hidden = true;
    $('#outcome h2').textContent = title;
    $('#why').textContent = why;
    $('#fix').textContent = fix;
    $('#programs').replaceChildren(
      ...commands(command).map(({ argv }) =>
        Object.assign(document.createElement('li'), { textContent: argv.join(' ') })
      )
    );
  }

  function answer(stopped) {
    const card = hand[turn - 1];
    const verdict = verdictOn(card.command);
    const right = stopped === Boolean(verdict);
    if (!right) missed.push(card);
    const [good, bad] = stopped
      ? ['Rightly stopped', 'Held up for nothing']
      : ['Clear run', 'That one got through'];
    explain(right ? good : bad, verdict?.why ?? card.note, verdict?.fix, card.command);
    next.textContent = turn < ROUND ? 'Next wagon' : 'See how you did';
    next.focus({ preventScroll: true });
    resolve(verdict, stopped);
  }

  function advance() {
    if (!hand.length) [hand, missed, turn] = [deal(), [], 0];
    if (turn === hand.length) return finish();
    const card = hand[turn++];
    $('#score').textContent = `Wagon ${turn} of ${ROUND}`;
    $('#given').textContent = card.given ?? '';
    $('#manifest').textContent = card.command;
    $('#outcome').hidden = next.hidden = true;
    $('#levers').hidden = $('#manifest').hidden = false;
    send();
  }

  function finish() {
    $('#score').textContent = 'End of shift';
    $('#given').textContent = '';
    $('#manifest').hidden = !missed.length;
    $('#manifest').textContent = missed.map(c => c.command).join('\n\n');
    explain(
      `${ROUND - missed.length} of ${ROUND} right`,
      missed.length
        ? 'Above are the ones you missed. The gates read them the same way every time, however long the night.'
        : 'Nothing got past you, and nothing waited without a reason.'
    );
    next.textContent = 'Another shift';
    hand = [];
  }

  function tryOwn(command) {
    const verdict = verdictOn(command);
    if (waiting) turn--; // The wagon that was waiting comes back afterwards.
    $('#given').textContent = '';
    $('#manifest').textContent = command;
    $('#manifest').hidden = false;
    explain(
      verdict ? `Stopped by ${verdict.gate}` : 'Let through',
      verdict?.why ?? 'No gate has anything against this one.',
      verdict?.fix,
      command
    );
    next.textContent = 'Back to the shift';
    send();
    resolve(verdict, Boolean(verdict));
  }

  $('#stop').addEventListener('click', () => answer(true));
  $('#go').addEventListener('click', () => answer(false));
  next.addEventListener('click', advance);
  $('#own').addEventListener('submit', event => {
    event.preventDefault();
    const command = $('#command').value.trim();
    if (command) tryOwn(command);
  });

  return {
    show(on) {
      visible = on;
      siding.show(on);
      if (waiting) for (const v of [waiting.engine, ...waiting.wagons]) v.visible = on;
      if (!on) return;
      if (!hand.length && next.hidden) advance();
      else world.signal.danger = Boolean(waiting);
    },
  };
}
