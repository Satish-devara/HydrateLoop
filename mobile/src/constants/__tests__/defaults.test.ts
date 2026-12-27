import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_REMINDER_INTERVAL_MINUTES,
  DEFAULT_SETTINGS,
  MAX_REMINDER_INTERVAL_MINUTES,
  MIN_REMINDER_INTERVAL_MINUTES,
  SNOOZE_OPTIONS_MINUTES,
  formatIntervalLabel,
  isValidClockTime,
  normalizeIntervalMinutes,
} from '../defaults.ts';

describe('HydrateLoop defaults & helpers', () => {
  it('defaults to a 90-minute privacy-first configuration', () => {
    assert.equal(DEFAULT_SETTINGS.intervalMinutes, 90);
    assert.equal(DEFAULT_SETTINGS.isPaused, false);
    assert.equal(DEFAULT_SETTINGS.cameraPreviewEnabled, false);
    assert.equal(DEFAULT_SETTINGS.skipOtpEnabled, false);
    assert.equal(DEFAULT_SETTINGS.otpEmail, null);
    assert.deepEqual(SNOOZE_OPTIONS_MINUTES, [10, 20, 30]);
  });

  it('validates 24-hour HH:MM clock strings strictly', () => {
    assert.equal(isValidClockTime('08:00'), true);
    assert.equal(isValidClockTime('22:30'), true);
    assert.equal(isValidClockTime('00:00'), true);
    assert.equal(isValidClockTime('23:59'), true);

    assert.equal(isValidClockTime('24:00'), false);
    assert.equal(isValidClockTime('8:00'), false);
    assert.equal(isValidClockTime('12:60'), false);
    assert.equal(isValidClockTime('invalid'), false);
  });

  it('clamps and sanitizes reminder intervals safely', () => {
    assert.equal(normalizeIntervalMinutes(90), 90);
    assert.equal(normalizeIntervalMinutes(5), MIN_REMINDER_INTERVAL_MINUTES);
    assert.equal(normalizeIntervalMinutes(999), MAX_REMINDER_INTERVAL_MINUTES);
    assert.equal(normalizeIntervalMinutes(Number.NaN), DEFAULT_REMINDER_INTERVAL_MINUTES);
    assert.equal(normalizeIntervalMinutes(Number.POSITIVE_INFINITY), DEFAULT_REMINDER_INTERVAL_MINUTES);
    assert.equal(normalizeIntervalMinutes(45.6), 46);
  });

  it('formats human-readable interval labels', () => {
    assert.equal(formatIntervalLabel(60), 'Every 1 hr');
    assert.equal(formatIntervalLabel(120), 'Every 2 hrs');
    assert.equal(formatIntervalLabel(90), 'Every 90 min');
    assert.equal(formatIntervalLabel(45), 'Every 45 min');
  });
});
