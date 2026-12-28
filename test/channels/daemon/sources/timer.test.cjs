'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  TimerSource,
  dueUserSchedules,
} = require('../../../../scripts/channels/daemon/sources/timer.cjs');

describe('TimerSource', () => {
  it('module loads without error', () => {
    assert.ok(TimerSource);
  });

  it('constructor accepts config with schedules', () => {
    const source = new TimerSource(
      {
        schedules: [{ name: 'test', cron: '0 9 * * *', prompt: 'hello' }],
        tickIntervalMs: 1000,
      },
      () => {}
    );
    assert.equal(source.schedules.length, 1);
    assert.equal(source.running, false);
  });

  it('_matchesCron matches exact hour:minute', () => {
    const source = new TimerSource({ schedules: [] }, () => {});
    assert.equal(source._matchesCron('30 9 * * *', 9, 30, 1), true);
    assert.equal(source._matchesCron('30 9 * * *', 9, 31, 1), false);
    assert.equal(source._matchesCron('30 9 * * *', 10, 30, 1), false);
  });

  it('_matchesCron matches wildcard', () => {
    const source = new TimerSource({ schedules: [] }, () => {});
    assert.equal(source._matchesCron('* * * * *', 14, 30, 3), true);
    assert.equal(source._matchesCron('0 * * * *', 14, 0, 3), true);
    assert.equal(source._matchesCron('0 * * * *', 14, 1, 3), false);
  });

  it('_matchesCron matches day-of-week range (1-5 = Mon-Fri)', () => {
    const source = new TimerSource({ schedules: [] }, () => {});
    assert.equal(source._matchesCron('0 9 * * 1-5', 9, 0, 1), true); // Monday
    assert.equal(source._matchesCron('0 9 * * 1-5', 9, 0, 5), true); // Friday
    assert.equal(source._matchesCron('0 9 * * 1-5', 9, 0, 0), false); // Sunday
    assert.equal(source._matchesCron('0 9 * * 1-5', 9, 0, 6), false); // Saturday
  });

  it('_matchesCron handles step intervals', () => {
    const source = new TimerSource({ schedules: [] }, () => {});
    assert.equal(source._matchesCron('*/5 * * * *', 10, 0, 1), true);
    assert.equal(source._matchesCron('*/5 * * * *', 10, 5, 1), true);
    assert.equal(source._matchesCron('*/5 * * * *', 10, 3, 1), false);
  });

  it('fires dispatch when cron matches', t => {
    // A fake clock: on the real one the minute can roll over before the tick.
    const now = new Date(2026, 0, 5, 9, 30);
    t.mock.timers.enable({ apis: ['setInterval', 'Date'], now });
    const dispatched = [];
    const source = new TimerSource(
      {
        schedules: [
          {
            name: 'test-fire',
            cron: `${now.getMinutes()} ${now.getHours()} * * *`,
            prompt: 'test prompt',
            chatIds: ['123'],
          },
        ],
        tickIntervalMs: 100,
      },
      event => dispatched.push(event),
      () => Infinity
    ); // Infinity = very idle

    source.start();
    t.mock.timers.tick(100);
    source.stop();
    assert.equal(dispatched.length, 1);
    assert.equal(dispatched[0].type, 'timer.test-fire');
    assert.equal(dispatched[0].data.prompt, 'test prompt');
  });

  it('does not fire when user is active (<5min idle)', t => {
    // At a real rollover the cron would not match, and this would pass for the wrong reason.
    const now = new Date(2026, 0, 5, 9, 30);
    t.mock.timers.enable({ apis: ['setInterval', 'Date'], now });
    const dispatched = [];
    const source = new TimerSource(
      {
        schedules: [
          {
            name: 'test-suppress',
            cron: `${now.getMinutes()} ${now.getHours()} * * *`,
            prompt: 'should not fire',
          },
        ],
        tickIntervalMs: 100,
      },
      event => dispatched.push(event),
      () => 60000
    ); // 1 min idle — too active

    source.start();
    t.mock.timers.tick(300);
    source.stop();
    assert.equal(dispatched.length, 0, 'Should NOT have dispatched — user is active');
  });

  it('deduplicates — fires only once per schedule per day', t => {
    const now = new Date(2026, 0, 5, 9, 30);
    t.mock.timers.enable({ apis: ['setInterval', 'Date'], now });
    const dispatched = [];
    const source = new TimerSource(
      {
        schedules: [
          {
            name: 'test-dedup',
            cron: `${now.getMinutes()} ${now.getHours()} * * *`,
            prompt: 'dedup test',
          },
        ],
        tickIntervalMs: 50,
      },
      event => dispatched.push(event),
      () => Infinity
    );

    source.start();
    t.mock.timers.tick(300);
    source.stop();
    assert.equal(dispatched.length, 1, 'Should fire exactly once (deduped)');
  });

  it('stop() clears timer', () => {
    const source = new TimerSource({ schedules: [], tickIntervalMs: 100 }, () => {});
    source.start();
    assert.equal(source.running, true);
    source.stop();
    assert.equal(source.running, false);
    assert.equal(source.timer, null);
  });
});

describe('schedules people set', () => {
  const monday = new Date(2026, 0, 5, 9, 0);
  const saturday = new Date(2026, 0, 10, 9, 0);
  const weekdays = { cron: '0 9 * * 1-5', prompt: 'good morning' };

  it('reach every chat, and every prompt, that shares a time', () => {
    const mine = [weekdays, { ...weekdays, prompt: 'and the news' }];
    const due = dueUserSchedules(
      new Map([
        ['1', mine],
        ['2', [weekdays]],
      ]),
      new Set(),
      monday
    );
    assert.deepEqual(
      due.map(d => `${d.chatId} ${d.prompt}`),
      ['1 good morning', '1 and the news', '2 good morning']
    );
  });

  it('keep to their weekdays and fire once a day', () => {
    const all = new Map([['1', [weekdays]]]);
    const fired = new Set();
    assert.equal(dueUserSchedules(all, fired, saturday).length, 0);
    assert.equal(dueUserSchedules(all, fired, monday).length, 1);
    assert.equal(dueUserSchedules(all, fired, monday).length, 0);
    const tuesday = new Date(2026, 0, 6, 9, 0);
    assert.equal(dueUserSchedules(all, fired, tuesday).length, 1);
  });
});
