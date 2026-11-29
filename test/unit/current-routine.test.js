/**
 * @fileoverview The slot shown under "Do this now": the one containing the selected hour,
 * else the next one, else the first one of the plan.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { pickCurrentRoutine } from '../../src/js/app.js';
import { generateOfflineCleanAirPlan } from '../../src/js/offline-advisor.js';
import { DEFAULT_PRESET } from '../../src/js/config.js';

/**
 * Builds plan slots from time slot texts.
 *
 * @param {...string} timeSlots - Time slot texts.
 * @returns {Array<{timeSlot: string}>}
 */
function slots(...timeSlots) {
  return timeSlots.map((timeSlot) => ({ timeSlot }));
}

/**
 * Picks a slot and reduces the answer to its time text and relation.
 *
 * @param {Array<{timeSlot: string}>} routines - Plan slots.
 * @param {number|null} [hour] - Selected hour.
 * @returns {[string, string]}
 */
function pick(routines, hour) {
  const { routine, relation } = pickCurrentRoutine(routines, hour);
  return [routine.timeSlot, relation];
}

const MORNING = '06:30 AM - 09:30 AM';
const NOON = '12:30 PM - 01:30 PM';
const EVENING = '06:00 PM - 09:30 PM';
const DAY = slots(MORNING, NOON, EVENING);

describe('pickCurrentRoutine', () => {
  test('test_pickCurrentRoutine_hourInsideSlot_returnsThatSlotAsNow', () => {
    assert.deepEqual(pick(DAY, 13), [NOON, 'now']);
    assert.deepEqual(pick(DAY, 18), [EVENING, 'now']);
  });

  test('test_pickCurrentRoutine_noHour_usesHalfPastSeven', () => {
    assert.deepEqual(pick(DAY, null), [MORNING, 'now']);
    assert.deepEqual(pick(DAY), [MORNING, 'now']);
  });

  test('test_pickCurrentRoutine_slotEnd_isNotPartOfTheSlot', () => {
    assert.deepEqual(pick(DAY, 9.5), [NOON, 'next']);
  });

  test('test_pickCurrentRoutine_hourBetweenSlots_returnsTheEarliestLaterOne', () => {
    assert.deepEqual(pick(slots(EVENING, NOON, MORNING), 10), [NOON, 'next']);
    assert.deepEqual(pick(DAY, 0), [MORNING, 'next']);
  });

  test('test_pickCurrentRoutine_hourAfterEverySlot_returnsTheFirst', () => {
    assert.deepEqual(pick(DAY, 23), [MORNING, 'first']);
  });

  test('test_pickCurrentRoutine_slotAcrossMidnight_containsBothSides', () => {
    const night = slots(NOON, '10:00 PM - 05:00 AM');
    assert.deepEqual(pick(night, 23.5), ['10:00 PM - 05:00 AM', 'now']);
    assert.deepEqual(pick(night, 1), ['10:00 PM - 05:00 AM', 'now']);
    assert.deepEqual(pick(night, 5), [NOON, 'next']);
  });

  test('test_pickCurrentRoutine_twentyFourHourAndNoonMidnightClocks_areRead', () => {
    assert.deepEqual(pick(slots('06:00-09:00', '18:00 to 21:30'), 19), ['18:00 to 21:30', 'now']);
    assert.deepEqual(pick(slots('12:00 AM – 01:00 AM', '12:00 PM — 01:00 PM'), 12.5),
      ['12:00 PM — 01:00 PM', 'now']);
  });

  test('test_pickCurrentRoutine_unreadableSlots_fallBackToTheFirst', () => {
    for (const text of ['Morning window', '', '25:00 - 26:00', '13:00 PM - 02:00 PM',
      '06:00 AM - 09:00', '06:75 - 07:00', 'After 06:00 - 09:00']) {
      assert.deepEqual(pick(slots(text, 'Evening window'), 7.5), [text, 'first']);
    }
  });

  test('test_pickCurrentRoutine_mixedSlots_neverClaimANextOne', () => {
    const mixed = slots('Morning window', NOON);
    assert.deepEqual(pick(mixed, 13), [NOON, 'now']);
    assert.deepEqual(pick(mixed, 10), ['Morning window', 'first']);
  });

  test('test_pickCurrentRoutine_noSlots_returnsNull', () => {
    assert.equal(pickCurrentRoutine([], 7.5), null);
    assert.equal(pickCurrentRoutine(undefined, 7.5), null);
  });

  test('test_pickCurrentRoutine_offlinePlan_hasReadableSlots', () => {
    const { hourlyRoutines } = generateOfflineCleanAirPlan({ ...DEFAULT_PRESET });
    assert.equal(pickCurrentRoutine(hourlyRoutines, 7.5).relation, 'now');
    assert.equal(pickCurrentRoutine(hourlyRoutines, 10).relation, 'next');
    assert.equal(pickCurrentRoutine(hourlyRoutines, 23).relation, 'first');
  });
});
