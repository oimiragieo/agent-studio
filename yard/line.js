// The Line: every session on this machine is a train, and every tool call is a wagon.
import { flap } from './flaps.js';
import { practice } from './practice.js';
import { main } from './scenery.js';
import { play } from './sound.js';
import { KINDS, kindOf } from './stock.js';
import { Siding, SPEED, Train } from './trains.js';

const COLORS = [0x6e1423, 0x0f5c46, 0x1d4f8c, 0xd98e04];
const ROWS = 7;
const small = matchMedia('(max-width: 760px)');

export function createLine(world, $) {
  const trains = new Map();
  const siding = new Siding(world);
  const board = $('#board');
  const rides = $('#rides');
  const invitation = rides.textContent;
  let ridden;
  let phase = 0;
  let running = true;
  let shown = true;
  let signalFor = 0;

  $('#legend').append(
    ...Object.entries(KINDS).map(([kind, name]) => {
      const li = document.createElement('li');
      li.dataset.kind = kind;
      li.textContent = name;
      return li;
    })
  );

  function trainFor(event) {
    let train = trains.get(event.session);
    if (!train) {
      if (trains.size === COLORS.length) {
        const [quietest] = [...trains]
          .filter(([id]) => id !== ridden)
          .sort((a, b) => a[1].heard - b[1].heard)[0];
        trains.get(quietest).button.remove();
        trains.get(quietest).remove();
        trains.delete(quietest);
      }
      const slot = COLORS.findIndex((_, i) => ![...trains.values()].some(t => t.slot === i));
      train = new Train(world, COLORS[slot], phase - (slot * main.length) / COLORS.length);
      train.slot = slot;
      train.name = event.name;
      // Sessions in one folder share its name.
      for (let n = 2; [...trains.values()].some(t => t.name === train.name); n++)
        train.name = `${event.name} ${n}`;
      train.engine.visible = shown;
      train.engine.event = { session: event.session, name: train.name };
      train.button = document.createElement('button');
      train.button.type = 'button';
      train.button.textContent = train.name;
      train.button.style.setProperty('--load', `#${COLORS[slot].toString(16).padStart(6, '0')}`);
      train.button.setAttribute('aria-pressed', false);
      train.button.addEventListener('click', () => ride(event.session));
      $('#trains').append(train.button);
      trains.set(event.session, train);
      tidy();
    }
    train.heard = performance.now();
    return train;
  }

  small.addEventListener('change', tidy);

  const rows = new Map();
  // A forked session copies the calls of the first one, ids and all.
  const keyOf = event => `${event.session} ${event.id}`;
  /** Show the newest rows, of one session while its train is being ridden. */
  function tidy() {
    const counts = new Map();
    let visible = 0;
    for (const row of [...board.children]) {
      const n = (counts.get(row.session) ?? 0) + 1;
      counts.set(row.session, n);
      if (n > ROWS || !trains.has(row.session)) {
        rows.delete(row.call);
        row.remove();
      } else
        row.hidden = (ridden && row.session !== ridden) || ++visible > (small.matches ? 3 : ROWS);
    }
    board.classList.toggle('one', trains.size === 1 || Boolean(ridden));
  }

  function announce(event, status, tone) {
    let row = rows.get(keyOf(event));
    if (!row) {
      row = document.createElement('li');
      row.innerHTML = '<span class="what"></span><span class="status"></span><small></small>';
      row.dataset.kind = kindOf(event.tool);
      Object.assign(row, { session: event.session, call: keyOf(event) });
      board.prepend(row);
      rows.set(keyOf(event), row);
      const what = event.label || event.tool.replace(/^mcp__/, '').replaceAll('_', ' ');
      // Paths are whole ones, and their end is what tells them apart.
      const path = /^(Read|Write|(Multi|Notebook)?Edit)$/.test(event.tool);
      flap(row.children[0], path ? what.split(/[\\/]/).slice(-2).join('/') : what);
      row.title = `${event.tool}: ${what}`;
      row.lastElementChild.textContent = event.name;
      tidy();
    }
    row.dataset.tone = tone;
    flap(row.children[1], status);
  }

  /** Climb onto a session's train, or off it when that is the one being ridden. */
  function ride(session) {
    // A stopped wagon stays on the siding after its train has left.
    if (session && !trains.has(session)) return;
    ridden = session === ridden ? undefined : session;
    const train = trains.get(ridden);
    world.ride(train?.engine);
    rides.textContent = train ? `Riding ${train.name}. Choose it again to get off:` : invitation;
    for (const [id, { button }] of trains) button.setAttribute('aria-pressed', id === ridden);
    tidy();
  }

  function hear(event) {
    const train = trainFor(event);
    event.name = train.name;
    if (event.kind === 'user' && !event.past) train.whistle(1);
    if (event.kind === 'call') {
      const w = train.couple(kindOf(event.tool), { dropped: shown && !event.past });
      w.visible = shown;
      w.event = event;
      w.setState('running');
      if (event.verdict) {
        announce(event, `Stopped: ${event.verdict.gate}`, 'stopped');
        if (shown) world.signal.danger = true;
        if (shown && !event.past) play('lever');
        signalFor = 4;
        setTimeout(
          () => {
            train.uncouple(w);
            w.setState();
            siding.take(w);
          },
          event.past ? 0 : 1100
        );
      } else announce(event, 'Running', 'running');
    }
    if (event.kind === 'result') {
      const w = [...train.wagons, ...siding.wagons].find(
        x => x.event && keyOf(x.event) === keyOf(event)
      );
      if (!w) return;
      w.setState(event.failed ? 'failed' : undefined);
      if (!w.event.verdict && rows.has(keyOf(event)))
        announce(w.event, event.failed ? 'Failed' : '', event.failed ? 'failed' : 'arrived');
    }
  }

  world.onTick(dt => {
    if (!shown) return;
    if (signalFor > 0 && (signalFor -= dt) <= 0) world.signal.danger = false;
    if (!running) return;
    phase += SPEED * dt;
    for (const train of trains.values()) train.update(dt);
  });

  const status = $('#link');
  let stopPractice;
  const source = new EventSource('/api/live');
  source.onopen = () => {
    status.textContent = 'Following your sessions';
    stopPractice?.();
  };
  source.onmessage = message => hear(JSON.parse(message.data));
  source.onerror = () => {
    if (trains.size) {
      status.textContent = 'Lost the yard server. Trying again';
      return;
    }
    status.textContent = 'A practice timetable. Run “studio yard” to follow your own sessions';
    source.close();
    stopPractice = practice(hear);
  };

  return {
    show(on) {
      shown = on;
      ride();
      if (on) world.signal.danger = false;
      siding.show(on);
      for (const t of trains.values()) for (const v of [t.engine, ...t.wagons]) v.visible = on;
    },
    ride,
    /** The call or the engine under the pointer. */
    at(event) {
      const stock = [...trains.values()].flatMap(t => [t.engine, ...t.wagons]);
      let hit = world.pick(event, [...stock, ...siding.wagons])?.object;
      while (hit && !hit.event) hit = hit.parent;
      return hit?.event;
    },
    run(on) {
      running = on;
    },
  };
}
