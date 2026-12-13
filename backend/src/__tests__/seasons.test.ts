import { describe, it, expect, afterEach } from '@jest/globals';
import {
  canonicalSeasonName,
  currentSeason,
  currentSeasonYear,
  resolveSeason,
  seasonQueryValues,
} from '../utils/seasons';

describe('season registry', () => {
  afterEach(() => {
    delete process.env.FTC_CURRENT_SEASON;
  });

  it('resolves BIOBUZZ from its name, trademark form, year and year range', () => {
    for (const input of ['BIOBUZZ', 'biobuzz™', ' BioBuzz ', '2026', 2026, '2026-2027', '2026–27']) {
      expect(resolveSeason(input)?.game).toBe('BIOBUZZ');
    }
  });

  it('normalizes the legacy DECODE™ label stored on existing streams', () => {
    expect(canonicalSeasonName('DECODE™')).toBe('DECODE');
    expect(canonicalSeasonName('2025')).toBe('DECODE');
  });

  it('infers the season from the event date when none is given', () => {
    expect(canonicalSeasonName('Unknown', '2026-10-17T00:00:00Z')).toBe('BIOBUZZ');
    expect(canonicalSeasonName('', '2026-03-01T00:00:00Z')).toBe('DECODE');
  });

  it('keeps an unrecognised season label instead of discarding it', () => {
    expect(canonicalSeasonName('Offseason Scrimmage')).toBe('Offseason Scrimmage');
  });

  it('rolls over to the new season at the September kickoff', () => {
    expect(currentSeasonYear(new Date('2026-08-31T12:00:00'))).toBe(2025);
    expect(currentSeasonYear(new Date('2026-09-01T12:00:00'))).toBe(2026);
    expect(currentSeasonYear(new Date('2027-04-15T12:00:00'))).toBe(2026);
    expect(currentSeason(new Date('2026-12-12T12:00:00')).game).toBe('BIOBUZZ');
  });

  it('honours an explicit current season override', () => {
    process.env.FTC_CURRENT_SEASON = '2025';
    expect(currentSeason(new Date('2026-12-12T12:00:00')).game).toBe('DECODE');
  });

  it('matches every stored spelling of a season when filtering', () => {
    const values = seasonQueryValues('BIOBUZZ');
    expect(values).toEqual(expect.arrayContaining(['BIOBUZZ', 'BIOBUZZ™', '2026']));
    expect(seasonQueryValues('DECODE')).toContain('DECODE™');
  });
});
