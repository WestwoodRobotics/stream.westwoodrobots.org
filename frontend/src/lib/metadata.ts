import { currentSeason } from './seasons';
import { parseTimestamp, toClockString } from './format';

export type Alliance = 'red' | 'blue';

export interface DraftTeam {
  number: number;
  name: string;
  alliance: Alliance;
}

export interface DraftMatch {
  id: string;
  matchNumber: number;
  startTime: string;
  participants: DraftTeam[];
  scores: { red: number; blue: number };
}

export interface EventDraft {
  description: string;
  eventDate: string;
  season: string;
  eventCode: string;
  venue: string;
  ftcScoutLink: string;
}

const MATCH_LENGTH_SECONDS = 158;
const CLOCK_PATTERN = /^\d{2}:\d{2}:\d{2}$/;

const validClock = (value?: string) => (value && CLOCK_PATTERN.test(value) ? value : '00:00:00');

export const winnerOf = (red: number, blue: number): Alliance | 'tie' =>
  red > blue ? 'red' : blue > red ? 'blue' : 'tie';

export const emptyMatch = (matchNumber: number): DraftMatch => ({
  id: `match-${Date.now()}-${matchNumber}`,
  matchNumber,
  startTime: '00:00:00',
  participants: [
    { number: 0, name: '', alliance: 'red' },
    { number: 0, name: '', alliance: 'red' },
    { number: 0, name: '', alliance: 'blue' },
    { number: 0, name: '', alliance: 'blue' },
  ],
  scores: { red: 0, blue: 0 },
});

export const buildMetadata = (event: EventDraft, matches: DraftMatch[], hasMetadata: boolean) => {
  const title = [event.eventCode, event.description].filter(Boolean).join(' - ') || 'Untitled Stream';

  return {
    title,
    description: event.description || '',
    eventInfo: {
      date: new Date(event.eventDate).toISOString(),
      season: event.season || 'Unknown',
      eventCode: event.eventCode || 'UNKNOWN',
      venue: event.venue || 'Unknown',
      ftcScoutLink: event.ftcScoutLink || undefined,
    },
    bookmarks: [],
    matches: matches.map((match) => {
      const start = validClock(match.startTime);
      const startSeconds = parseTimestamp(start);
      const end = toClockString(startSeconds + MATCH_LENGTH_SECONDS);
      const red = Number(match.scores.red) || 0;
      const blue = Number(match.scores.blue) || 0;

      return {
        id: match.id,
        startTime: start,
        endTime: end,
        matchNumber: Number(match.matchNumber) || 0,
        participants: match.participants
          .map((team) => ({
            number: Number(team.number) || 0,
            name: team.name.trim() || `Team ${team.number}`,
            alliance: team.alliance,
          }))
          .filter((team) => team.number > 0),
        scores: { red, blue },
        events: [
          { description: 'Autonomous Start', time: start, type: 'autonomous_start' },
          { description: 'Autonomous End', time: toClockString(startSeconds + 30), type: 'autonomous_end' },
          { description: 'TeleOp Start', time: toClockString(startSeconds + 38), type: 'teleop_start' },
          { description: 'Match End', time: end, type: 'match_end' },
        ],
        winner: winnerOf(red, blue),
      };
    }),
    hasMetadata: hasMetadata || matches.length > 0,
  };
};

export const placeholderMetadata = (fileName: string) => ({
  title: fileName || 'Untitled Stream',
  description: 'Stream uploaded without metadata',
  eventInfo: {
    date: new Date().toISOString(),
    season: currentSeason().game,
    eventCode: 'UNKNOWN',
    venue: 'Unknown',
  },
  matches: [],
  bookmarks: [],
  hasMetadata: false,
});

export const normalizeMetadata = (input: any) => {
  const metadata = JSON.parse(JSON.stringify(input));

  if (!metadata.eventInfo) throw new Error('Event information is required.');
  if (!metadata.title) {
    if (!metadata.eventInfo.eventCode) throw new Error('A title or event code is required.');
    metadata.title = [metadata.eventInfo.eventCode, metadata.description].filter(Boolean).join(' - ');
  }

  const date = new Date(metadata.eventInfo.date);
  if (!metadata.eventInfo.date || Number.isNaN(date.getTime())) throw new Error('A valid event date is required.');
  metadata.eventInfo.date = date.toISOString();
  metadata.eventInfo.season ||= 'Unknown';
  metadata.eventInfo.eventCode ||= 'UNKNOWN';
  metadata.eventInfo.venue ||= 'Unknown';

  metadata.matches = (Array.isArray(metadata.matches) ? metadata.matches : []).map((match: any, index: number) => {
    const red = Number(match.scores?.red) || 0;
    const blue = Number(match.scores?.blue) || 0;
    const normalized = {
      ...match,
      id: match.id || `match-${metadata.eventInfo.eventCode}-${match.matchNumber || index + 1}`,
      startTime: validClock(match.startTime),
      endTime: match.endTime && CLOCK_PATTERN.test(match.endTime) ? match.endTime : '00:02:38',
      matchNumber: typeof match.matchNumber === 'number' && match.matchNumber > 0 ? match.matchNumber : index + 1,
      participants: (Array.isArray(match.participants) ? match.participants : [])
        .map((team: any) => ({
          number: Number(team.number) || 0,
          name: String(team.name || `Team ${team.number || ''}`).trim(),
          alliance: team.alliance === 'blue' ? 'blue' : 'red',
        }))
        .filter((team: DraftTeam) => team.number > 0),
      scores: { red, blue },
      events: Array.isArray(match.events) ? match.events : [],
    };
    if (!['red', 'blue', 'tie'].includes(normalized.winner)) delete normalized.winner;
    return normalized;
  });

  metadata.bookmarks = (Array.isArray(metadata.bookmarks) ? metadata.bookmarks : []).map(
    (bookmark: any, index: number) => ({
      ...bookmark,
      id: bookmark.id || `bookmark-${index + 1}`,
      time: validClock(bookmark.time),
      title: typeof bookmark.title === 'string' && bookmark.title ? bookmark.title : 'Untitled bookmark',
      teams: Array.isArray(bookmark.teams) ? bookmark.teams : [],
    })
  );

  if (metadata.hasMetadata === undefined) metadata.hasMetadata = metadata.matches.length > 0;
  return metadata;
};

export const ftcScoutLinkFrom = (ftcEventsUrl: string, season?: string, eventCode?: string): string => {
  const match = ftcEventsUrl.match(/ftc-events\.firstinspires\.org\/(\d{4})\/([A-Z0-9]+)/i);
  if (match) return `https://ftcscout.org/events/${match[1]}/${match[2]}/matches`;
  if (season && eventCode) return `https://ftcscout.org/events/${season}/${eventCode}/matches`;
  return '';
};
