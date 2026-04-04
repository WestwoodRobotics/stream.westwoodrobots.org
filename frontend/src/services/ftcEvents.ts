import axios from 'axios';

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
  venue: string;
  startDate: string;
  endDate: string;
}

export interface FtcEventsImportResult {
  eventInfo: FtcEventsEventInfo;
  matches: FtcEventsMatch[];
}

export async function importFtcEvents(eventUrl: string): Promise<FtcEventsImportResult> {
  // Proxy through backend to avoid CORS
  // Use the same logic as the main API client to determine the backend URL
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  let backendBase: string;
  
  if (hostname === 'stream.westwoodrobots.org' || hostname === 'www.stream.westwoodrobots.org') {
    backendBase = 'https://api-stream.westwoodrobots.org';
  } else if (hostname === 'localhost' || hostname === '127.0.0.1') {
    backendBase = 'http://localhost:3001';
  } else if (hostname.includes('stream')) {
    backendBase = `https://${hostname.replace('stream', 'api-stream')}`;
  } else {
    backendBase = `https://api-${hostname}`;
  }
  
  // Use /api/import/fetch first - this innocuous path avoids ad blocker detection
  // that triggers on "ftc-events" or "ftc" in URLs
  const url = `${backendBase}/api/import/fetch?link=${encodeURIComponent(eventUrl)}`;

  let resp;
  try {
    resp = await axios.get(url);
  } catch (err: any) {
    // If the request was blocked by a browser extension (ERR_BLOCKED_BY_CLIENT) or
    // there's a network-level failure, try a POST-based fallback that sends the
    // target event URL in the request body. Putting the external link in the
    // querystring can trigger blockers that inspect query parameters.
    const isNetworkError = !err?.response && (err?.message === 'Network Error' || err?.code === 'ERR_NETWORK' || err?.request);
    if (isNetworkError) {
      try {
        // Try POST to the import path
        const postUrl = `${backendBase}/api/import/fetch`;
        resp = await axios.post(postUrl, { link: eventUrl }, { headers: { 'Content-Type': 'application/json' } });
      } catch (err2: any) {
        if (err2?.response?.data?.message) {
          throw new Error(err2.response.data.message);
        }
        throw new Error(err2?.message || 'Network error while contacting backend to import FTC Events');
      }
    } else {
      // If backend responded with an error payload, surface that message for clarity
      if (err?.response?.data?.message) {
        throw new Error(err.response.data.message);
      }
      // Generic axios message or network error
      throw new Error(err?.message || 'Failed to fetch FTC Events data from backend');
    }
  }

  if (!resp.data || resp.data.success !== true) {
    const info = resp.data || {};
    let msg = info.message || 'Failed to fetch FTC Events data from backend';
    // Include optional suggestion and identifying info when available to aid debugging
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
