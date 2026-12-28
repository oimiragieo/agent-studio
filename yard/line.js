// The Line: every session on this machine is a train, and every tool call is a wagon.
import { flap } from './flaps.js';
import { practice } from './practice.js';
import { main } from './scenery.js';
import { play } from './sound.js';
import { KINDS, kindOf } from './stock.js';
import { Siding, SPEED, Train } from './trains.js';

const COLORS = [0x6e1423, 0x0f5c46, 0x1d4f8c, 0xd98e04];
const ROWS = 7;

export function createLine(world, $) {
  const trains = new Map();
  const siding = new Siding(world);
  const board = $('#board');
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
        const [quietest] = [...trains].sort((a, b) => a[1].heard - b[1].heard)[0];
        trains.get(quietest).remove();
        trains.delete(quietest);
      }
      const slot = COLORS.findIndex((_, i) => ![...trains.values()].some(t => t.slot === i));
      train = new Train(world, COLORS[slot], phase - (slot * main.length) / COLORS.length);
      train.slot = slot;
      train.engine.visible = shown;
      trains.set(event.session, train);
    }
    train.heard = performance.now();
    return train;
  }

  const rows = new Map();
  function announce(event, status, tone) {
    let row = rows.get(event.id);
    if (!row) {
      row = document.createElement('li');
      row.innerHTML = '<time></time><b></b><span class="what"></span><span class="status"></span>';
      board.prepend(row);
      rows.set(event.id, row);
      const time = new Date(event.time ?? Date.now());
      const [clock, name, what] = row.children;
      flap(
        clock,
        time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      );
      flap(name, event.name);
      flap(what, `${event.tool.replace(/^mcp__/, '').replaceAll('_', ' ')} ${event.label}`.trim());
      what.title = event.label;
      while (board.children.length > ROWS) {
        const last = board.lastElementChild;
        for (const [id, r] of rows) if (r === last) rows.delete(id);
        last.remove();
      }
    }
    row.dataset.tone = tone;
    flap(row.lastElementChild, status);
  }

  function hear(event) {
    const train = trainFor(event);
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
      const w = [...train.wagons, ...siding.wagons].find(x => x.event?.id === event.id);
      if (!w) return;
      w.setState(event.failed ? 'failed' : undefined);
      if (!w.event.verdict)
        announce(w.event, event.failed ? 'Failed' : 'Arrived', event.failed ? 'failed' : 'arrived');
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
      if (on) world.signal.danger = false;
      siding.show(on);
      for (const t of trains.values()) for (const v of [t.engine, ...t.wagons]) v.visible = on;
    },
    /** The call under the pointer, for the tooltip. */
    at(event) {
      const wagons = [...[...trains.values()].flatMap(t => t.wagons), ...siding.wagons];
      let hit = world.pick(event, wagons)?.object;
      while (hit && !hit.event) hit = hit.parent;
      return hit?.event;
    },
    run(on) {
      running = on;
    },
  };
}
