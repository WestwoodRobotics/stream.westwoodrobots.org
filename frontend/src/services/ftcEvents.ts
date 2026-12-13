import axios from 'axios';
import { BACKEND_ORIGIN } from '../lib/config';

export interface FtcEventsScoreRound {
  label: string;
  red: number;
  blue: number;
}

export interface FtcEventsMatch {
  matchNumber: number;
  redTeams: number[];
  blueTeams: number[];
  redTeamNames?: string[];
  blueTeamNames?: string[];
  redScore: number;
  blueScore: number;
  scores?: {
    red: number;
    blue: number;
    rounds?: FtcEventsScoreRound[];
  };
}

export interface FtcEventsEventInfo {
  eventCode: string;
  name: string;
  season: string;
  seasonYear?: number;
  venue: string;
  startDate: string;
  endDate: string;
}

export interface FtcEventsImportResult {
  eventInfo: FtcEventsEventInfo;
  matches: FtcEventsMatch[];
}

export async function importFtcEvents(eventUrl: string): Promise<FtcEventsImportResult> {
  const backendBase = BACKEND_ORIGIN;
  const url = `${backendBase}/api/import/fetch?link=${encodeURIComponent(eventUrl)}`;

  let resp;
  try {
    resp = await axios.get(url);
  } catch (err: any) {
    const isNetworkError = !err?.response && (err?.message === 'Network Error' || err?.code === 'ERR_NETWORK' || err?.request);
    if (isNetworkError) {
      try {
        const postUrl = `${backendBase}/api/import/fetch`;
        resp = await axios.post(postUrl, { link: eventUrl }, { headers: { 'Content-Type': 'application/json' } });
      } catch (err2: any) {
        if (err2?.response?.data?.message) {
          throw new Error(err2.response.data.message);
        }
        throw new Error(err2?.message || 'Network error while contacting backend to import FTC Events');
      }
    } else {
      if (err?.response?.data?.message) {
        throw new Error(err.response.data.message);
      }
      throw new Error(err?.message || 'Failed to fetch FTC Events data from backend');
    }
  }

  if (!resp.data || resp.data.success !== true) {
    const info = resp.data || {};
    let msg = info.message || 'Failed to fetch FTC Events data from backend';
    if (info.suggestion) msg += `: ${info.suggestion}`;
    if (info.eventCode || info.season) {
      msg += ` (${info.eventCode ? `eventCode=${info.eventCode}` : ''}${info.season ? `${info.eventCode ? ', ' : ''}season=${info.season}` : ''})`;
    }
    throw new Error(msg);
  }

  const data = resp.data.data || {};
  const eventInfoData = data.eventInfo || {};
  const matchesData = data.matches || [];

  const eventInfo: FtcEventsEventInfo = {
    eventCode: eventInfoData.eventCode || '',
    name: eventInfoData.name || '',
    season: eventInfoData.season || '',
    seasonYear: Number(eventInfoData.seasonYear) || undefined,
    venue: eventInfoData.venue || '',
    startDate: eventInfoData.startDate || '',
    endDate: eventInfoData.endDate || '',
  };

  const matches: FtcEventsMatch[] = Array.isArray(matchesData)
    ? matchesData.map((m: any) => {
        const redScoreValue = Number(m.redScore ?? m.scores?.red ?? 0);
        const blueScoreValue = Number(m.blueScore ?? m.scores?.blue ?? 0);
        const roundScores = Array.isArray(m.scores?.rounds)
          ? m.scores.rounds.map((round: any) => ({
              label: round?.label || round?.name || 'Round',
              red: Number(round?.red ?? round?.redScore ?? 0),
              blue: Number(round?.blue ?? round?.blueScore ?? 0)
            }))
          : undefined;

        return {
          matchNumber: Number(m.matchNumber ?? m.MatchNumber ?? 0),
          redTeams: Array.isArray(m.redTeams) ? m.redTeams.map((n: any) => Number(n)) : [],
          blueTeams: Array.isArray(m.blueTeams) ? m.blueTeams.map((n: any) => Number(n)) : [],
          redTeamNames: Array.isArray(m.redTeamNames) ? m.redTeamNames : undefined,
          blueTeamNames: Array.isArray(m.blueTeamNames) ? m.blueTeamNames : undefined,
          redScore: redScoreValue,
          blueScore: blueScoreValue,
          scores: {
            red: redScoreValue,
            blue: blueScoreValue,
            rounds: roundScores
          }
        };
      })
    : [];

  return { eventInfo, matches };
}
