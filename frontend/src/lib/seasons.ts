export interface FtcSeason {
  year: number;
  game: string;
  label: string;
  firstSeason?: string;
}

export interface SeasonSummary {
  name: string;
  year: number | null;
  label: string | null;
  current: boolean;
  streamCount: number;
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

const FIRST_SEASONS: Record<number, string> = {
  2026: 'CANOPY',
  2025: 'AGE',
};

export const FTC_SEASONS: FtcSeason[] = SEASON_GAMES.map(([year, game]) => ({
  year,
  game,
  label: `${year}–${year + 1}`,
  firstSeason: FIRST_SEASONS[year],
}));

const clean = (value: unknown) =>
  String(value ?? '')
    .replace(/[™®©]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

export const seasonYearForDate = (date: Date): number =>
  date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;

export const resolveSeason = (input: unknown): FtcSeason | undefined => {
  const value = clean(input);
  if (!value) return undefined;
  const byGame = FTC_SEASONS.find((season) => season.game === value);
  if (byGame) return byGame;
  const year = value.match(/^(\d{4})/);
  return year ? FTC_SEASONS.find((season) => season.year === Number(year[1])) : undefined;
};

export const seasonForDate = (value: string): FtcSeason | undefined => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : FTC_SEASONS.find((s) => s.year === seasonYearForDate(date));
};

export const currentSeason = (): FtcSeason =>
  FTC_SEASONS.find((season) => season.year === seasonYearForDate(new Date())) ?? FTC_SEASONS[0];

export const seasonName = (input: unknown): string => {
  const resolved = resolveSeason(input);
  if (resolved) return `${resolved.game}™`;
  const raw = String(input ?? '').trim();
  return raw && clean(raw) !== 'UNKNOWN' ? raw : '';
};

export const seasonLabel = (input: unknown): string => {
  const resolved = resolveSeason(input);
  return resolved ? `${resolved.game}™ · ${resolved.label}` : seasonName(input);
};

export const fallbackSummaries = (names: string[] = []): SeasonSummary[] => {
  const current = currentSeason();
  const all = new Map<string, SeasonSummary>();
  const currentHasStreams = names.some((name) => resolveSeason(name)?.year === current.year);
  const previous = FTC_SEASONS.find((season) => season.year === current.year - 1);
  [current.game, ...(previous ? [previous.game] : []), ...names].forEach((name) => {
    const resolved = resolveSeason(name);
    const key = resolved?.game ?? name;
    if (!all.has(key)) {
      all.set(key, {
        name: key,
        year: resolved?.year ?? null,
        label: resolved?.label ?? null,
        current: resolved?.year === current.year,
        streamCount: resolved?.year === current.year && !currentHasStreams ? 0 : -1,
      });
    }
  });
  return Array.from(all.values()).sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
};
