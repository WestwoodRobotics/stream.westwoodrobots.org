export interface FtcSeason {
  year: number;
  game: string;
  label: string;
}

const SEASON_GAMES: Array<[number, string]> = [
  [2026, 'BIOBUZZ'],
  [2025, 'DECODE'],
  [2024, 'INTO THE DEEP'],
  [2023, 'CENTERSTAGE'],
  [2022, 'POWERPLAY'],
  [2021, 'FREIGHT FRENZY'],
  [2020, 'ULTIMATE GOAL'],
  [2019, 'SKYSTONE'],
];

export const FTC_SEASONS: FtcSeason[] = SEASON_GAMES.map(([year, game]) => ({
  year,
  game,
  label: `${year}–${year + 1}`,
}));

const KICKOFF_MONTH = 8;

const clean = (value: unknown): string =>
  String(value ?? '')
    .replace(/[™®©]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

export const seasonByYear = (year: number): FtcSeason | undefined =>
  FTC_SEASONS.find((season) => season.year === year);

export const seasonYearForDate = (date: Date): number =>
  date.getMonth() >= KICKOFF_MONTH ? date.getFullYear() : date.getFullYear() - 1;

export const currentSeasonYear = (now: Date = new Date()): number => {
  const override = Number(process.env.FTC_CURRENT_SEASON);
  return Number.isInteger(override) && override > 2000 ? override : seasonYearForDate(now);
};

export const currentSeason = (now: Date = new Date()): FtcSeason => {
  const year = currentSeasonYear(now);
  return seasonByYear(year) ?? { year, game: String(year), label: `${year}–${year + 1}` };
};

export const resolveSeason = (input: unknown): FtcSeason | undefined => {
  const value = clean(input);
  if (!value) return undefined;

  const byGame = FTC_SEASONS.find((season) => season.game === value || season.game.replace(/ /g, '') === value.replace(/ /g, ''));
  if (byGame) return byGame;

  const yearMatch = value.match(/^(\d{4})(?:\s*[-–/]\s*(?:\d{2}|\d{4}))?$/);
  if (yearMatch) return seasonByYear(Number(yearMatch[1]));

  return undefined;
};

export const canonicalSeasonName = (input: unknown, eventDate?: Date | string): string => {
  const resolved = resolveSeason(input);
  if (resolved) return resolved.game;

  const date = eventDate ? new Date(eventDate) : undefined;
  if (date && !Number.isNaN(date.getTime())) {
    const fromDate = seasonByYear(seasonYearForDate(date));
    if (fromDate) return fromDate.game;
  }

  const cleaned = String(input ?? '').replace(/[™®©]/g, '').trim();
  return cleaned && clean(cleaned) !== 'UNKNOWN' ? cleaned : 'Unknown';
};

export const seasonQueryValues = (input: unknown): string[] => {
  const resolved = resolveSeason(input);
  if (!resolved) return [String(input)];
  const { game, year } = resolved;
  return Array.from(
    new Set([
      game,
      `${game}™`,
      game.toLowerCase(),
      String(year),
      `${year}-${year + 1}`,
      `${year}–${year + 1}`,
      `${year}-${String(year + 1).slice(2)}`,
    ])
  );
};

export const seasonSortKey = (name: string): number => resolveSeason(name)?.year ?? 0;
