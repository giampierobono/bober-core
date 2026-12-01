import { describe, expect, it } from 'vitest';

import {
  ago,
  entityPrecision,
  formatClock,
  formatDateTime,
  formatDayMonth,
  formatEntityNumber,
  formatMinutes,
  formatNumber,
  formatRate,
  formatTimestamp,
  isNumericEntity,
  isUnavailable,
  joinValueUnit,
  levelClass,
  localizeNumeric,
  localizeState,
  numberLocale,
  stateClass,
  toFixedSafe,
  toStateList,
} from '../src/format';
import { ent, hass } from './helpers';

const NOW = Date.parse('2026-11-29T12:00:00Z');

describe('format helpers', () => {
  const en = hass({}, { locale: { language: 'en' } });
  it('joinValueUnit', () => {
    expect(joinValueUnit('42', '%')).toBe('42%');
    expect(joinValueUnit('72', '°C')).toBe('72°C');
    expect(joinValueUnit('20', '°')).toBe('20°');
    expect(joinValueUnit('3.2', 'kW')).toBe('3.2 kW');
    expect(joinValueUnit('5', '')).toBe('5');
  });
  it('ago rounds to minutes, hours or days', () => {
    expect(ago('2026-11-29T11:59:40Z', NOW)).toEqual({ value: 0, unit: 'm', justNow: true });
    expect(ago('2026-11-29T11:59:20Z', NOW)).toEqual({ value: 1, unit: 'm', justNow: true });
    expect(ago('2026-11-29T11:55:00Z', NOW)).toEqual({ value: 5, unit: 'm', justNow: false });
    expect(ago('2026-11-29T09:00:00Z', NOW)).toEqual({ value: 3, unit: 'h', justNow: false });
    expect(ago('2026-11-27T12:00:00Z', NOW)).toEqual({ value: 2, unit: 'd', justNow: false });
    expect(ago('2026-11-29T12:05:00Z', NOW)).toEqual({ value: -5, unit: 'm', justNow: true });
  });
  it('ago is null for a missing or unparseable timestamp', () => {
    expect(ago('never', NOW)).toBeNull();
    expect(ago('', NOW)).toBeNull();
    expect(ago(null, NOW)).toBeNull();
    expect(ago(undefined, NOW)).toBeNull();
  });
  it('formatDateTime accepts epoch seconds, epoch milliseconds and ISO', () => {
    expect(formatDateTime(undefined, '1764417600')).toMatch(/^11\/29\/2025, \d\d?:00 [AP]M$/);
    expect(formatDateTime(undefined, '1764417600000')).toMatch(/^11\/29\/2025, \d\d?:00 [AP]M$/);
    expect(formatDateTime(undefined, '2026-11-29T12:00:00Z')).toMatch(/^11\/29\/2026, /);
    expect(formatDateTime(undefined, 'bogus')).toBeNull();
  });
  it('formatDateTime returns null for other input', () => {
    expect(formatDateTime(undefined, '1700000000.5')).toBeNull();
    expect(formatDateTime(undefined, '0')).toBeNull();
    expect(formatDateTime(undefined, '12345')).toBeNull();
    expect(formatDateTime(undefined, '170000000012')).toBeNull();
    expect(formatDateTime(undefined, 'a1b')).toBeNull();
  });
  it('formatDateTime shows a date-only string as a local date without a time', () => {
    const prof = (locale: Record<string, unknown>) =>
      hass({}, { locale: { language: 'it', ...locale } });
    expect(formatDateTime(prof({}), '2026-11-30')).toBe('30/11/2026');
    expect(formatDateTime(prof({ language: 'en-US' }), '2026-11-30')).toBe('11/30/2026');
    expect(formatDateTime(prof({ date_format: 'YMD' }), '2026-11-30')).toBe('2026/11/30');
    expect(formatDateTime(prof({}), '2026-02-31')).toBeNull();
  });
  it('formatDateTime handles midnight in every date and time format', () => {
    const at = new Date(2026, 10, 30, 0, 7).toISOString();
    const fmt = (time_format: string) =>
      formatDateTime(
        hass({}, { locale: { language: 'en-US', date_format: 'YMD', time_format } }),
        at,
      );
    expect(fmt('24')).toBe('2026/11/30 00:07');
    expect(fmt('12')).toBe('2026/11/30 12:07 AM');
    expect(fmt('language')).toBe('2026/11/30 12:07 AM');
  });
  it('formatTimestamp shows seconds in the profile format', () => {
    const d = new Date(2026, 10, 30, 14, 5, 9);
    const prof = (locale: Record<string, unknown>) =>
      hass({}, { locale: { language: 'it', ...locale } });
    expect(formatTimestamp(prof({}), d, true)).toBe('30/11/2026 14:05:09');
    expect(formatTimestamp(prof({ language: 'en-US' }), d, true)).toBe('11/30/2026, 2:05:09 PM');
    expect(formatTimestamp(prof({ time_format: '12' }), d, true)).toBe('30/11/2026 2:05:09 PM');
    expect(formatTimestamp(prof({}), d)).toBe('30/11/2026 14:05');
  });
  it('formatClock is the time of day alone, with optional seconds', () => {
    const d = new Date(2026, 10, 30, 14, 5, 9);
    const prof = (locale: Record<string, unknown>) =>
      hass({}, { locale: { language: 'it', ...locale } });
    expect(formatClock(prof({}), d, true)).toBe('14:05:09');
    expect(formatClock(prof({ time_format: '12' }), d, true)).toBe('2:05:09 PM');
    expect(formatClock(prof({ time_format: '24', language: 'en-US' }), d, false)).toBe('14:05');
    expect(formatClock(undefined, new Date(2026, 10, 30, 0, 5, 9), true)).toBe('12:05:09 AM');
  });
  it('24-hour clocks pad the hour, 12-hour clocks do not', () => {
    const am = new Date(2026, 10, 30, 9, 5, 7);
    const prof = (locale: Record<string, unknown>) =>
      hass({}, { locale: { language: 'it', ...locale } });
    expect(formatClock(prof({}), am)).toBe('09:05');
    expect(formatClock(prof({}), am, true)).toBe('09:05:07');
    expect(formatClock(prof({ time_format: '24', language: 'en-US' }), am)).toBe('09:05');
    expect(formatClock(prof({ language: 'en-US' }), am)).toBe('9:05 AM');
    expect(formatClock(prof({ time_format: '12' }), am)).toBe('9:05 AM');
    expect(formatClock(prof({ time_format: '24' }), new Date(2026, 10, 30, 0, 5))).toBe('00:05');
    expect(formatClock(prof({ time_format: '12' }), new Date(2026, 10, 30, 0, 5))).toBe('12:05 AM');
    expect(formatDateTime(prof({}), new Date(2026, 10, 30, 9, 5).toISOString())).toBe(
      '30/11/2026 09:05',
    );
    expect(formatTimestamp(prof({}), am, true)).toBe('30/11/2026 09:05:07');
  });
  it('formatDayMonth is the day and the short month of the language, un-cased', () => {
    const lang = (language: string) => hass({}, { locale: { language } });
    expect(formatDayMonth(lang('it'), new Date(2026, 10, 30))).toBe('30 nov');
    expect(formatDayMonth(lang('it'), new Date(2026, 11, 1))).toBe('1 dic');
    expect(formatDayMonth(lang('it'), new Date(2026, 0, 5))).toBe('5 gen');
    expect(formatDayMonth(lang('en-US'), new Date(2026, 11, 5))).toBe('5 Dec');
    expect(formatDayMonth(undefined, new Date(2026, 11, 5))).toBe('5 Dec');
  });
  it('formatDateTime follows the language of the profile', () => {
    const at = new Date(2026, 10, 30, 14, 5).toISOString();
    const lang = (language: string) => hass({}, { locale: { language } });
    expect(formatDateTime(lang('it'), at)).toBe('30/11/2026 14:05');
    expect(formatDateTime(lang('en-US'), at)).toBe('11/30/2026, 2:05 PM');
    expect(formatDateTime(lang('de'), at)).toBe('30.11.2026 14:05');
    expect(formatDateTime(lang('it'), String(new Date(2026, 10, 30, 14, 5).getTime() / 1000))).toBe(
      '30/11/2026 14:05',
    );
  });
  it('formatDateTime follows date_format', () => {
    const at = new Date(2026, 10, 30, 14, 5).toISOString();
    const fmt = (date_format: string, language = 'en-US') =>
      formatDateTime(hass({}, { locale: { language, date_format, time_format: '24' } }), at);
    expect(fmt('DMY')).toBe('30/11/2026 14:05');
    expect(fmt('MDY', 'it')).toBe('11/30/2026, 14:05');
    expect(fmt('YMD')).toBe('2026/11/30 14:05');
    expect(fmt('YMD', 'sv')).toBe('2026-11-30 14:05');
    expect(fmt('language', 'it')).toBe('30/11/2026 14:05');
    expect(fmt('nonsense', 'it')).toBe('30/11/2026 14:05');
  });
  it('formatDateTime follows time_format', () => {
    const at = new Date(2026, 10, 30, 14, 5).toISOString();
    const at24 = new Date(2026, 10, 30, 14, 5);
    const fmt = (time_format: string, language = 'it') =>
      formatDateTime(hass({}, { locale: { language, time_format } }), at);
    expect(fmt('12')).toMatch(/^30\/11\/2026 2:05 PM$/i);
    expect(fmt('24', 'en-US')).toBe('11/30/2026, 14:05');
    expect(fmt('language')).toBe('30/11/2026 14:05');
    expect(fmt('language', 'en-US')).toBe('11/30/2026, 2:05 PM');
    expect(fmt('system')).toBe(
      new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
        .format(at24)
        .replace(/[\u202f\u00a0]/g, ' ')
        .replace(/^/, '30/11/2026 '),
    );
  });
  it('formatDateTime keeps working with a bad language or input', () => {
    expect(
      formatDateTime(hass({}, { locale: { language: 'not a locale!' } }), '2026-11-30T12:00:00Z'),
    ).toMatch(/2026/);
    expect(formatDateTime(undefined, '')).toBeNull();
    expect(formatDateTime(hass({}, { locale: { language: 'it' } }), 'bogus')).toBeNull();
  });
  it('localizeNumeric formats plain numbers and leaves other text alone', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    expect(localizeNumeric(it_, '21.5')).toBe('21,5');
    expect(localizeNumeric(it_, '1234')).toBe('1.234');
    expect(localizeNumeric(it_, '21.50')).toBe('21,50');
    expect(localizeNumeric(it_, '-3.4')).toBe('-3,4');
    expect(localizeNumeric(en, '1234.5')).toBe('1,234.5');
    expect(localizeNumeric(undefined, '1234.5')).toBe('1,234.5');
    expect(localizeNumeric(it_, '007')).toBe('007');
    expect(localizeNumeric(it_, '1e3')).toBe('1e3');
    expect(localizeNumeric(it_, '10.0.0.1')).toBe('10.0.0.1');
    expect(localizeNumeric(it_, '1.234,5')).toBe('1.234,5');
    expect(localizeNumeric(it_, 'on')).toBe('on');
    expect(localizeNumeric(it_, '')).toBe('');
    const none = hass({}, { locale: { language: 'it', number_format: 'none' } });
    expect(localizeNumeric(none, '1234.5')).toBe('1234.5');
    const comma = hass({}, { locale: { language: 'it', number_format: 'comma_decimal' } });
    expect(localizeNumeric(comma, '1234.5')).toBe('1,234.5');
  });
  it('localizeNumeric never changes digits: text that does not round-trip is left alone', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    expect(localizeNumeric(it_, '12345678901234567')).toBe('12345678901234567');
    expect(localizeNumeric(it_, '1234567890123456')).toBe('1234567890123456');
    expect(localizeNumeric(it_, '0.1234567890123456789')).toBe('0.1234567890123456789');
    expect(localizeNumeric(it_, '123456789012345')).toBe('123.456.789.012.345');
    expect(localizeNumeric(it_, '-0')).toBe('-0');
  });
  it('isNumericEntity: sensors with a unit or state class, number-like domains', () => {
    const e = (id: string, attrs: Record<string, unknown> = {}) => ent('5', attrs, id);
    expect(isNumericEntity(e('sensor.t', { unit_of_measurement: '°C' }))).toBe(true);
    expect(isNumericEntity(e('sensor.t', { state_class: 'measurement' }))).toBe(true);
    expect(isNumericEntity(e('sensor.t'))).toBe(false);
    expect(isNumericEntity(e('sensor.t', { unit_of_measurement: '' }))).toBe(false);
    expect(isNumericEntity(e('number.n'))).toBe(true);
    expect(isNumericEntity(e('input_number.n'))).toBe(true);
    expect(isNumericEntity(e('counter.c'))).toBe(true);
    expect(isNumericEntity(e('input_text.t'))).toBe(false);
    expect(isNumericEntity(e('binary_sensor.b', { unit_of_measurement: 'x' }))).toBe(false);
  });
  it('localizeState localizes numeric entities only', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    const num = ent('1234.5', { unit_of_measurement: 'W' }, 'sensor.p');
    expect(localizeState(it_, num)).toBe('1.234,5');
    expect(localizeState(it_, ent('2026', {}, 'sensor.year'))).toBe('2026');
    expect(localizeState(it_, ent('2025.11', {}, 'sensor.version'))).toBe('2025.11');
    expect(localizeState(it_, ent('8080', {}, 'input_text.port'))).toBe('8080');
    expect(localizeState(it_, ent('1.10', {}, 'sensor.v'))).toBe('1.10');
    expect(localizeState(it_, ent('2026', {}, 'sensor.year'), true)).toBe('2.026');
    expect(localizeState(it_, undefined)).toBe('');
    expect(localizeState(it_, ent('unavailable', { unit_of_measurement: 'W' }, 'sensor.p'))).toBe(
      'unavailable',
    );
  });
  it('formatNumber can switch grouping off', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    expect(formatNumber(it_, 12345.6, 1, { grouping: false })).toBe('12345,6');
    expect(formatNumber(it_, 12345.6, 1)).toBe('12.345,6');
  });
  it('classes', () => {
    expect([levelClass('ok'), levelClass('warn'), levelClass('bad'), levelClass('off')]).toEqual([
      'g',
      'a',
      'r',
      'd',
    ]);
    expect([
      stateClass('on'),
      stateClass('off'),
      stateClass('unavailable'),
      stateClass('heat'),
    ]).toEqual(['g', 'd', 'r', 'c']);
    expect(stateClass(undefined)).toBe('r');
  });
  it('isUnavailable', () => {
    expect([
      isUnavailable(undefined),
      isUnavailable('unavailable'),
      isUnavailable('unknown'),
    ]).toEqual([true, true, true]);
    expect(isUnavailable('on')).toBe(false);
  });
});

describe('toStateList', () => {
  it('turns YAML 1.1 booleans into on/off and everything else into strings', () => {
    expect(toStateList([true, false, 3, 'idle'])).toEqual(['on', 'off', '3', 'idle']);
    expect(toStateList(undefined)).toEqual([]);
    expect(toStateList('on')).toEqual(['on']);
  });
});

describe('number formatting', () => {
  const en = hass({}, { locale: { language: 'en', number_format: 'language' } });
  const it_ = hass({}, { locale: { language: 'it', number_format: 'language' } });

  it('toFixedSafe clamps, truncates and ignores invalid decimals', () => {
    expect(toFixedSafe(67.34, 0)).toBe('67');
    expect(toFixedSafe(67.34, -1)).toBe('67');
    expect(toFixedSafe(67.34, 1.5)).toBe('67.3');
    expect(toFixedSafe(67.34, 200)).toBe('67.34000000000000341061');
    expect(toFixedSafe(67.34, NaN)).toBe('67.34');
    expect(toFixedSafe(67.34, undefined)).toBe('67.34');
    expect(toFixedSafe(67.34, 'x')).toBe('67.34');
    expect(toFixedSafe(67.34, '1')).toBe('67.3');
  });

  it('formatNumber uses the locale and fixed decimals', () => {
    expect(formatNumber(en, 12345.6, 2)).toBe('12,345.60');
    expect(formatNumber(it_, 12345.6, 2)).toBe('12.345,60');
    expect(formatNumber(it_, 3.25, 1)).toBe('3,3');
    expect(formatNumber(undefined, 2.5, 0)).toBe('3');
    expect(formatNumber(en, 67.34, -1)).toBe('67');
    expect(formatNumber(en, 67.34, 200)).toBe('67.34000000000000000000');
  });

  it('formatNumber without decimals keeps the digits of the value', () => {
    expect(formatNumber(it_, 1.2345)).toBe('1,2345');
    expect(formatNumber(en, 12000)).toBe('12,000');
  });

  it('follows number_format like Home Assistant', () => {
    const fmt = (number_format: string, language = 'en') =>
      formatNumber(hass({}, { locale: { language, number_format } }), 12345.6, 1);
    expect(fmt('none', 'it')).toBe('12345.6');
    expect(fmt('decimal_comma')).toBe('12.345,6');
    expect(fmt('comma_decimal', 'it')).toBe('12,345.6');
    expect(fmt('space_comma')).toBe('12\u202f345,6');
    expect(fmt('it')).toBe('12.345,6');
    expect(fmt('not a locale!')).toBe('12,345.6');
    expect(numberLocale(hass({}, { locale: { language: 'it', number_format: 'system' } }))).toEqual(
      { locales: undefined, useGrouping: true },
    );
  });

  it('entityPrecision reads the attribute, then the entity registry', () => {
    expect(entityPrecision(en, ent('1', { display_precision: 2 }))).toBe(2);
    const reg = hass(
      {},
      { entities: { 'sensor.x': { entity_id: 'sensor.x', display_precision: 1 } } },
    );
    expect(entityPrecision(reg, ent('1'))).toBe(1);
    expect(entityPrecision(en, ent('1'))).toBeUndefined();
  });

  it('formatEntityNumber: decimals, then precision, then the raw state', () => {
    const reg = hass(
      {},
      {
        locale: { language: 'it', number_format: 'language' },
        entities: { 'sensor.x': { entity_id: 'sensor.x', display_precision: 1 } },
      },
    );
    expect(formatEntityNumber(reg, ent('21.46'), 0)).toBe('21');
    expect(formatEntityNumber(reg, ent('21.46'))).toBe('21,5');
    expect(formatEntityNumber(en, ent('21.46'))).toBe('21.46');
    const it_ = hass({}, { locale: { language: 'it' } });
    expect(formatEntityNumber(it_, ent('1234.5', { unit_of_measurement: 'W' }))).toBe('1.234,5');
    expect(formatEntityNumber(it_, ent('2026'))).toBe('2026');
    expect(formatEntityNumber(reg, ent('heating'), 1)).toBe('heating');
    expect(formatEntityNumber(en, ent('21.46'), NaN)).toBe('21.46');
  });
});

describe('panel value formats', () => {
  const en = hass({}, { locale: { language: 'en' } });
  it('formatRate scales bytes per second by 1024', () => {
    expect(formatRate(en, null)).toBeNull();
    expect(formatRate(en, 0)).toBe('0 B/s');
    expect(formatRate(en, 1536)).toBe('1.5 KB/s');
    expect(formatRate(en, 1048576)).toBe('1.0 MB/s');
    expect(formatRate(en, 5e12)).toBe('4,656.6 GB/s');
    expect(formatRate(en, Number.NaN)).toBeNull();
    expect(formatRate(en, 1023.96 * 1024)).toBe('1.0 MB/s');
  });

  it('formatRate follows the number format of the profile', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    expect(formatRate(it_, 1536)).toBe('1,5 KB/s');
    expect(formatRate(it_, 5e12)).toBe('4.656,6 GB/s');
    const none = hass({}, { locale: { language: 'it', number_format: 'none' } });
    expect(formatRate(none, 5e12)).toBe('4656.6 GB/s');
    const comma = hass({}, { locale: { language: 'it', number_format: 'comma_decimal' } });
    expect(formatRate(comma, 1536)).toBe('1.5 KB/s');
    expect(formatRate(undefined, 1536)).toBe('1.5 KB/s');
  });

  it('formatMinutes shows minutes, or H:MM from an hour up', () => {
    expect(formatMinutes(null)).toBeNull();
    expect(formatMinutes(Number.POSITIVE_INFINITY)).toBeNull();
    expect(formatMinutes(45)).toBe('45');
    expect(formatMinutes(125)).toBe('2:05');
    expect(formatMinutes(60)).toBe('1:00');
  });

  it('ago keeps its thresholds at the unit boundaries', () => {
    const MIN = 60000;
    const at = (ms: number) => new Date(NOW - ms).toISOString();
    expect(ago(at(59 * MIN), NOW)).toMatchObject({ value: 59, unit: 'm' });
    expect(ago(at(60 * MIN), NOW)).toMatchObject({ value: 1, unit: 'h' });
    expect(ago(at(1439 * MIN), NOW)).toMatchObject({ value: 24, unit: 'h' });
    expect(ago(at(1440 * MIN), NOW)).toMatchObject({ value: 1, unit: 'd' });
  });
});
