import { Router } from 'express';
import { canonicalSeasonName, currentSeasonYear } from '../utils/seasons';
import api from '../utils/ftcApi';
import axios from 'axios';

const router = Router();

// Helper to scrape team name from event page
async function scrapeTeamNameFromEventPage(eventCode: string, season: string, teamNumber: number): Promise<string | null> {
  try {
    const eventUrl = `https://ftc-events.firstinspires.org/${season}/${eventCode}`;
    console.log(`[FTC Events] Attempting to scrape team ${teamNumber} name from: ${eventUrl}`);
    
    const response = await axios.get(eventUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      timeout: 10000
    });
    
    const html = response.data;
    const teamNumberStr = teamNumber.toString();
    
    // The event page has a table with team numbers and names
    // Pattern: <a href="/2025/team/11009">11009</a> followed by team name in next column
    // Or: [  11009](/2025/team/11009) | Robodogs
    
    // Try to find team name in the "Match Participants" table
    // The table structure is: Number | Name | From
    // Look for the team number link followed by the name in the next table cell
    const tablePattern = new RegExp(
      `(?:<a[^>]*href="[^"]*team/${teamNumberStr}"[^>]*>\\s*${teamNumberStr}\\s*</a>|\\[\\s*${teamNumberStr}\\s*\\]\\([^)]*team/${teamNumberStr}\\))[^|]*\\|[^|]*\\|\\s*([^|\\n<]+)`,
      'i'
    );
    
    let match = html.match(tablePattern);
    if (match && match[1]) {
      const name = match[1].trim();
      if (name && name.length > 0 && name !== teamNumberStr && !name.match(/^\d+$/)) {
        console.log(`[FTC Events] Scraped team ${teamNumber} name from table: "${name}"`);
        return name;
      }
    }
    
    // Alternative: Look for team number in a table row, then get the name from the next cell
    // Pattern: <td>11009</td> or <a>11009</a> followed by <td>Robodogs</td>
    const rowPattern = new RegExp(
      `<tr[^>]*>[^<]*(?:<td[^>]*>|<a[^>]*>)[^<]*${teamNumberStr}[^<]*(?:</a>|</td>)[^<]*<td[^>]*>([^<]+)</td>`,
      'i'
    );
    
    match = html.match(rowPattern);
    if (match && match[1]) {
      const name = match[1].trim();
      if (name && name.length > 0 && name !== teamNumberStr && !name.match(/^\d+$/)) {
        console.log(`[FTC Events] Scraped team ${teamNumber} name from table row: "${name}"`);
        return name;
      }
    }
    
    // Try to find team name using markdown-style table format
    // Pattern: | [  11009](/2025/team/11009) | Robodogs | ...
    const markdownTablePattern = new RegExp(
      `\\|\\s*\\[\\s*${teamNumberStr}\\s*\\]\\([^)]+\\)\\s*\\|\\s*([^|\\n]+)`,
      'i'
    );
    
    match = html.match(markdownTablePattern);
    if (match && match[1]) {
      const name = match[1].trim();
      if (name && name.length > 0 && name !== teamNumberStr && !name.match(/^\d+$/)) {
        console.log(`[FTC Events] Scraped team ${teamNumber} name from markdown table: "${name}"`);
        return name;
      }
    }
    
    // Try to find in JSON data embedded in the page
    const jsonMatch = html.match(/<script[^>]*>[\s\S]*?window\.__INITIAL_STATE__\s*=\s*({[\s\S]*?});/i) ||
                      html.match(/<script[^>]*>[\s\S]*?var\s+data\s*=\s*({[\s\S]*?});/i);
    
    if (jsonMatch) {
      try {
        const jsonData = JSON.parse(jsonMatch[1]);
        // Try to find team in nested structures
        const findTeamInObject = (obj: any): any => {
          if (Array.isArray(obj)) {
            for (const item of obj) {
              const found = findTeamInObject(item);
              if (found) return found;
            }
          } else if (obj && typeof obj === 'object') {
            if (obj.teamNumber === teamNumber || obj.team === teamNumber || obj.number === teamNumber) {
              return obj;
            }
            for (const key in obj) {
              const found = findTeamInObject(obj[key]);
              if (found) return found;
            }
          }
          return null;
        };
        
        const team = findTeamInObject(jsonData);
        if (team) {
          // Try nameShort first (this is usually the team name, not sponsor)
          const name = team.nameShort || team.name || team.teamName || team.nameFull;
          if (name) {
            console.log(`[FTC Events] Found team ${teamNumber} name in page JSON: "${name}"`);
            return name;
          }
        }
      } catch (e) {
        // JSON parse failed, continue
      }
    }
    
    return null;
  } catch (err: any) {
    console.warn(`[FTC Events] Failed to scrape team ${teamNumber} name from event page:`, err?.message);
    return null;
  }
}

// Helper to fetch team information
async function fetchTeamInfo(season: string, teamNumber: number, eventCode?: string): Promise<{ name: string } | null> {
  try {
    // Try multiple endpoint formats
    let resp: any = null;
    let data: any = null;
    
    // Format 1: /{season}/teams/{teamNumber}
    try {
      resp = await api.get(`/${season}/teams/${teamNumber}`);
      data = resp.data;
    } catch (err1: any) {
      // Format 2: /{season}/teams?teamNumber={teamNumber}
      try {
        resp = await api.get(`/${season}/teams`, { params: { teamNumber } });
        data = resp.data;
      } catch (err2: any) {
        // Format 3: /teams?teamNumber={teamNumber} (no season)
        try {
          resp = await api.get(`/teams`, { params: { teamNumber } });
          data = resp.data;
        } catch (err3: any) {
          console.warn(`[FTC Events] All API endpoint formats failed for team ${teamNumber}`);
          return null;
        }
      }
    }
    
    console.log(`[FTC Events] Team ${teamNumber} API response keys:`, Object.keys(data || {}));
    console.log(`[FTC Events] Team ${teamNumber} API response (first 1000 chars):`, JSON.stringify(data).substring(0, 1000));
    
    // The API might return the team directly or wrapped in a teams array
    let team = data;
    if (data.teams && Array.isArray(data.teams) && data.teams.length > 0) {
      team = data.teams.find((t: any) => (t.teamNumber || t.TeamNumber) === teamNumber) || data.teams[0];
    } else if (Array.isArray(data) && data.length > 0) {
      team = data.find((t: any) => (t.teamNumber || t.TeamNumber) === teamNumber) || data[0];
    }
    
    // Try various possible field names for team name (checking common FTC API field names)
    // Note: nameShort is usually the team name (e.g., "Robodogs"), while nameFull might be sponsor info
    const teamName = team?.nameShort ||  // Try nameShort first (this is usually the actual team name)
                     team?.name || 
                     team?.teamName || 
                     team?.nickname ||
                     team?.nameFull ||  // nameFull might contain sponsor info, so try it later
                     team?.shortName ||
                     team?.teamNameFull ||
                     team?.fullName ||
                     team?.NameShort ||
                     team?.NameFull ||
                     team?.Name ||
                     team?.TeamName ||
                     null;
    
    if (teamName) {
      console.log(`[FTC Events] Successfully fetched team ${teamNumber}: "${teamName}"`);
      return { name: teamName };
    } else {
      // Log the structure to help debug
      console.warn(`[FTC Events] Team ${teamNumber} response structure:`, JSON.stringify(team).substring(0, 1000));
      console.warn(`[FTC Events] Team ${teamNumber} keys:`, Object.keys(team || {}));
      
      // Fallback: Try scraping from event page if eventCode is provided
      if (eventCode) {
        console.log(`[FTC Events] Attempting to scrape team ${teamNumber} name from event page as fallback...`);
        const scrapedName = await scrapeTeamNameFromEventPage(eventCode, season, teamNumber);
        if (scrapedName) {
          return { name: scrapedName };
        }
      }
      
      return null;
    }
  } catch (err: any) {
    console.warn(`[FTC Events] Failed to fetch team ${teamNumber}:`, err?.response?.status, err?.response?.statusText || err?.message);
    if (err?.response?.data) {
      console.warn(`[FTC Events] Error response data:`, JSON.stringify(err.response.data).substring(0, 200));
    }
    
    // Fallback: Try scraping from event page if eventCode is provided
    if (eventCode) {
      console.log(`[FTC Events] Attempting to scrape team ${teamNumber} name from event page as fallback...`);
      const scrapedName = await scrapeTeamNameFromEventPage(eventCode, season, teamNumber);
      if (scrapedName) {
        return { name: scrapedName };
      }
    }
    
    return null;
  }
}

// Helper to extract season and event code from a variety of inputs
function parseInput(input: string): { season?: string; eventCode?: string } {
  try {
    // full URL like https://ftc-events.firstinspires.org/2025/USTXCREM1
    const m = input.match(/ftc-events\.firstinspires\.org\/(\d{4})\/([A-Z0-9]+)/i);
    if (m) return { season: m[1], eventCode: m[2] };

    // ftcscout.org links (legacy) like https://ftcscout.org/events/2025/USTXCREM1/matches
    const s = input.match(/ftcscout\.org\/events\/(\d{4})\/([A-Z0-9]+)/i);
    if (s) return { season: s[1], eventCode: s[2] };

    // path-like input '2025/USTXCREM1'
    const m2 = input.match(/^(\d{4})\/(.+)$/);
    if (m2) return { season: m2[1], eventCode: m2[2].toUpperCase() };

    // just event code
    if (/^[A-Z0-9]+$/i.test(input)) return { eventCode: input.toUpperCase() };
  } catch (err) {
    // ignore
  }
  return {};
}

// Heuristic: search a nested object for an array that looks like a list of matches.
function findMatchesArray(obj: any, depth = 0): any[] | null {
  if (!obj || depth > 6) return null;
  if (Array.isArray(obj) && obj.length > 0 && typeof obj[0] === 'object') {
    // Heuristic: array of objects where objects contain match-like keys
    const first = obj[0];
    const keys = Object.keys(first).map(k => k.toLowerCase());
    const likely = keys.some(k => ['matchnumber', 'match_num', 'match', 'teams', 'alliances', 'redteams', 'blueteams', 'match_number', 'stationteams'].includes(k)) || keys.some(k => k.includes('match'));
    if (likely) return obj;
  }

  if (typeof obj === 'object') {
    for (const k of Object.keys(obj)) {
      try {
        const v = obj[k];
        if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object') {
          const found = findMatchesArray(v, depth + 1);
          if (found) return found;
        } else if (typeof v === 'object') {
          const found = findMatchesArray(v, depth + 1);
          if (found) return found;
        }
      } catch (e) {
        // ignore
      }
    }
  }
  return null;
}

type Alliance = 'red' | 'blue';

function normalizeTeamNumber(value: any): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
}

function normalizeAlliance(value: any): Alliance | undefined {
  if (typeof value !== 'string') return undefined;
  const lower = value.toLowerCase();
  if (lower.includes('red')) return 'red';
  if (lower.includes('blue')) return 'blue';
  if (lower === '1' || lower === '2') return 'red';
  if (lower === '3' || lower === '4') return 'blue';
  return undefined;
}

function stationPriority(station: any): number {
  if (station === null || station === undefined) return 999;
  const normalized = String(station).toLowerCase();
  if (normalized.includes('red1') || normalized === '1' || normalized.includes('red 1')) return 0;
  if (normalized.includes('red2') || normalized === '2' || normalized.includes('red 2')) return 1;
  if (normalized.includes('blue1') || normalized === '3' || normalized.includes('blue 1')) return 2;
  if (normalized.includes('blue2') || normalized === '4' || normalized.includes('blue 2')) return 3;
  return 999;
}

function resolveTeamName(teamNumber: number, hint: string | undefined, teamInfoMap: Map<number, string>): string {
  if (hint && typeof hint === 'string' && hint.trim().length > 0 && !hint.match(/^\d+$/)) {
    return hint.trim();
  }
  if (teamInfoMap.has(teamNumber)) {
    return teamInfoMap.get(teamNumber)!;
  }
  return `Team ${teamNumber}`;
}

function collectTeamNumbersFromMatch(match: any): number[] {
  const unique = new Set<number>();
  const add = (value: any) => {
    const n = normalizeTeamNumber(value);
    if (n) unique.add(n);
  };

  if (Array.isArray(match.teams)) {
    match.teams.forEach((entry: any) => {
      add(entry.teamNumber ?? entry.TeamNumber ?? entry.team ?? entry.number);
    });
  }

  if (Array.isArray(match.stationTeams)) {
    match.stationTeams.forEach((entry: any) => add(entry.teamNumber ?? entry.TeamNumber ?? entry.team ?? entry.number));
  }

  const redArrays = [match.redTeams, match.redAlliance, match.redAllianceTeams, match.redAllianceScore?.teams, match.alliances?.red];
  const blueArrays = [match.blueTeams, match.blueAlliance, match.blueAllianceTeams, match.blueAllianceScore?.teams, match.alliances?.blue];

  redArrays.forEach((candidate) => {
    if (!candidate) return;
    if (Array.isArray(candidate)) candidate.forEach(add);
    else add(candidate.teamNumber ?? candidate.TeamNumber ?? candidate.team ?? candidate.number);
  });
  blueArrays.forEach((candidate) => {
    if (!candidate) return;
    if (Array.isArray(candidate)) candidate.forEach(add);
    else add(candidate.teamNumber ?? candidate.TeamNumber ?? candidate.team ?? candidate.number);
  });

  return Array.from(unique);
}

function buildMatchTeams(match: any, teamInfoMap: Map<number, string>): { redTeams: number[]; blueTeams: number[]; redTeamNames: string[]; blueTeamNames: string[] } {
  const redTeams: number[] = [];
  const blueTeams: number[] = [];
  const redTeamNames: string[] = [];
  const blueTeamNames: string[] = [];
  const seenRed = new Set<number>();
  const seenBlue = new Set<number>();

  const queue: Array<{ alliance: Alliance; teamNumber: number; name?: string; priority: number }> = [];

  const queueTeam = (teamNumber: number, alliance: Alliance | undefined, name?: string, priority = 999) => {
    if (!teamNumber || !alliance) return;
    queue.push({ alliance, teamNumber, name, priority });
  };

  if (Array.isArray(match.teams)) {
    match.teams.forEach((teamEntry: any) => {
      const teamNumber = normalizeTeamNumber(teamEntry.teamNumber ?? teamEntry.TeamNumber ?? teamEntry.team ?? teamEntry.number);
      if (!teamNumber) return;
      const alliance = normalizeAlliance(teamEntry.alliance ?? teamEntry.Alliance ?? teamEntry.teamAlliance) || normalizeAlliance(teamEntry.station) || normalizeAlliance(teamEntry.stationName);
      const priority = stationPriority(teamEntry.station ?? teamEntry.stationNumber ?? teamEntry.stationName);
      queueTeam(teamNumber, alliance, teamEntry.teamName || teamEntry.name || teamEntry.teamNameFull, priority);
    });
  }

  if (Array.isArray(match.stationTeams)) {
    match.stationTeams.forEach((teamEntry: any) => {
      const teamNumber = normalizeTeamNumber(teamEntry.teamNumber ?? teamEntry.TeamNumber ?? teamEntry.team ?? teamEntry.number);
      if (!teamNumber) return;
      const alliance = normalizeAlliance(teamEntry.station) || normalizeAlliance(teamEntry.alliance);
      const priority = stationPriority(teamEntry.station ?? teamEntry.stationNumber ?? teamEntry.stationName);
      queueTeam(teamNumber, alliance, teamEntry.teamName || teamEntry.name, priority);
    });
  }

  if (Array.isArray(match.redTeams)) {
    match.redTeams.forEach((entry: any) => {
      const teamNumber = normalizeTeamNumber(entry);
      if (teamNumber) queueTeam(teamNumber, 'red', undefined, 0);
    });
  }
  if (Array.isArray(match.blueTeams)) {
    match.blueTeams.forEach((entry: any) => {
      const teamNumber = normalizeTeamNumber(entry);
      if (teamNumber) queueTeam(teamNumber, 'blue', undefined, 0);
    });
  }

  queue.sort((a, b) => a.priority - b.priority);

  const pushFinal = (alliance: Alliance, teamNumber: number, name?: string) => {
    const resolvedName = resolveTeamName(teamNumber, name, teamInfoMap);
    if (alliance === 'red') {
      if (seenRed.has(teamNumber)) return;
      seenRed.add(teamNumber);
      redTeams.push(teamNumber);
      redTeamNames.push(resolvedName);
    } else {
      if (seenBlue.has(teamNumber)) return;
      seenBlue.add(teamNumber);
      blueTeams.push(teamNumber);
      blueTeamNames.push(resolvedName);
    }
  };

  queue.forEach((entry) => pushFinal(entry.alliance, entry.teamNumber, entry.name));

  const fillFromField = (source: any, alliance: Alliance) => {
    if (!source) return;
    const entries = Array.isArray(source) ? source : [source];
    entries.forEach((entry: any) => {
      const teamNumber = normalizeTeamNumber(entry.teamNumber ?? entry.TeamNumber ?? entry.team ?? entry.number ?? entry);
      if (!teamNumber) return;
      pushFinal(alliance, teamNumber, entry.teamName || entry.name);
    });
  };

  fillFromField(match.redAlliance?.teams ?? match.alliances?.red?.teams, 'red');
  fillFromField(match.blueAlliance?.teams ?? match.alliances?.blue?.teams, 'blue');

  while (redTeams.length < 2) {
    redTeams.push(0);
    redTeamNames.push('');
  }
  while (blueTeams.length < 2) {
    blueTeams.push(0);
    blueTeamNames.push('');
  }

  return { redTeams, blueTeams, redTeamNames, blueTeamNames };
}

type ScoreRound = { label: string; red: number; blue: number };

type ScoreCandidate = { source: any[] | undefined; labelPrefix: string };

const allianceScorePaths = ['Score', 'score', 'Points', 'points', 'Pts', 'pts', 'Total', 'total'];

function toFiniteScore(value: any): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) return parsed;
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

function extractAllianceScore(entry: any, alliance: Alliance): number | null {
  if (!entry || typeof entry !== 'object') return null;
  
  // FTC API uses scoreRedFinal / scoreBlueFinal for final match scores
  const allianceCap = alliance.charAt(0).toUpperCase() + alliance.slice(1); // 'red' -> 'Red'
  
  const keysToTry = [
    // FTC API specific fields (most common)
    `score${allianceCap}Final`,      // scoreRedFinal, scoreBlueFinal
    `score${allianceCap}`,           // scoreRed, scoreBlue
    `score${allianceCap}Auto`,       // scoreRedAuto, scoreBlueAuto (for round breakdown)
    `score${allianceCap}Teleop`,     // scoreRedTeleop, scoreBlueTeleop
    `score${allianceCap}End`,        // scoreRedEnd, scoreBlueEnd (endgame)
    // Generic variations
    `${alliance}Score`,
    `${alliance}_score`,
    `${alliance}Points`,
    `${alliance}_points`,
    `${alliance}Pts`,
    `${alliance}_pts`,
    `${alliance}Total`,
    `${alliance}_total`,
    `${alliance}`
  ];
  for (const key of keysToTry) {
    if (Object.prototype.hasOwnProperty.call(entry, key)) {
      const val = toFiniteScore(entry[key]);
      if (val !== null) return val;
    }
  }

  if (entry.scores && typeof entry.scores === 'object') {
    const val = toFiniteScore(entry.scores[alliance]);
    if (val !== null) return val;
  }

  if (entry.score && typeof entry.score === 'object') {
    const val = toFiniteScore(entry.score[alliance] ?? entry.score[alliance.toUpperCase()]);
    if (val !== null) return val;
  }

  if (entry.alliances && entry.alliances[alliance]) {
    const val = toFiniteScore(entry.alliances[alliance].score ?? entry.alliances[alliance].points);
    if (val !== null) return val;
  }

  if (entry.allianceScores && entry.allianceScores[alliance]) {
    const val = toFiniteScore(entry.allianceScores[alliance].score ?? entry.allianceScores[alliance].points);
    if (val !== null) return val;
  }

  return null;
}

function buildScoreRoundsFromArray(arr: any[], prefix: string): ScoreRound[] {
  const rounds: ScoreRound[] = [];
  arr.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const label = (entry.label || entry.name || entry.round || entry.type || entry.phase || `${prefix} ${index + 1}`).toString();
    const red = extractAllianceScore(entry, 'red');
    const blue = extractAllianceScore(entry, 'blue');
    if (red === null && blue === null) return;
    rounds.push({ label, red: red ?? 0, blue: blue ?? 0 });
  });
  return rounds;
}

function extractRoundBreakdown(match: any): ScoreRound[] {
  const rounds: ScoreRound[] = [];
  
  // FTC API specific: Extract Auto, Teleop, Endgame scores from match object directly
  // These are the standard FTC match phases
  const ftcPhases = [
    { label: 'Auto', redKey: 'scoreRedAuto', blueKey: 'scoreBlueAuto' },
    { label: 'Teleop', redKey: 'scoreRedTeleop', blueKey: 'scoreBlueTeleop' },
    { label: 'Endgame', redKey: 'scoreRedEnd', blueKey: 'scoreBlueEnd' },
    { label: 'End Game', redKey: 'scoreRedEndGame', blueKey: 'scoreBlueEndGame' },
    { label: 'Penalty', redKey: 'scoreRedPenalty', blueKey: 'scoreBluePenalty' }
  ];
  
  for (const phase of ftcPhases) {
    const redScore = toFiniteScore(match[phase.redKey]);
    const blueScore = toFiniteScore(match[phase.blueKey]);
    if (redScore !== null || blueScore !== null) {
      rounds.push({ label: phase.label, red: redScore ?? 0, blue: blueScore ?? 0 });
    }
  }
  
  // If we found FTC-style phase scores, return them
  if (rounds.length > 0) {
    return rounds;
  }
  
  // Fallback to generic extraction for other API formats
  const candidates: ScoreCandidate[] = [
    { source: Array.isArray(match.rounds) ? match.rounds : undefined, labelPrefix: 'Round' },
    { source: Array.isArray(match.RoundScores) ? match.RoundScores : undefined, labelPrefix: 'Round' },
    { source: Array.isArray(match.roundScores) ? match.roundScores : undefined, labelPrefix: 'Round' },
    { source: Array.isArray(match.roundBreakdown) ? match.roundBreakdown : undefined, labelPrefix: 'Round' },
    { source: Array.isArray(match.scoreBreakdown?.rounds) ? match.scoreBreakdown.rounds : undefined, labelPrefix: 'Round' },
    { source: Array.isArray(match.scoreBreakdown?.breakdown) ? match.scoreBreakdown.breakdown : undefined, labelPrefix: 'Breakdown' },
    { source: Array.isArray(match.scoreBreakdown?.phases) ? match.scoreBreakdown.phases : undefined, labelPrefix: 'Phase' },
    { source: Array.isArray(match.scoreBreakdown?.periods) ? match.scoreBreakdown.periods : undefined, labelPrefix: 'Period' },
    { source: Array.isArray(match.periods) ? match.periods : undefined, labelPrefix: 'Period' },
    { source: Array.isArray(match.phases) ? match.phases : undefined, labelPrefix: 'Phase' }
  ];

  candidates.forEach((candidate) => {
    if (candidate.source) {
      buildScoreRoundsFromArray(candidate.source, candidate.labelPrefix).forEach((round) => rounds.push(round));
    }
  });

  const redAlliancesRounds = match.allianceScores?.red?.rounds || match.allianceScores?.red?.breakdown || match.allianceScores?.red?.phases;
  const blueAlliancesRounds = match.allianceScores?.blue?.rounds || match.allianceScores?.blue?.breakdown || match.allianceScores?.blue?.phases;

  if (Array.isArray(redAlliancesRounds) && Array.isArray(blueAlliancesRounds) && redAlliancesRounds.length === blueAlliancesRounds.length) {
    redAlliancesRounds.forEach((redEntry: any, idx: number) => {
      const blueEntry = blueAlliancesRounds[idx];
      const label = (redEntry?.label || redEntry?.name || `Round ${idx + 1}`).toString();
      const red = extractAllianceScore(redEntry, 'red');
      const blue = extractAllianceScore(blueEntry, 'blue');
      if (red === null && blue === null) return;
      rounds.push({ label, red: red ?? 0, blue: blue ?? 0 });
    });
  }

  return rounds;
}

function sumRoundScores(rounds: ScoreRound[], alliance: Alliance): number {
  return rounds.reduce((total, round) => {
    return total + (alliance === 'red' ? round.red : round.blue);
  }, 0);
}

function getMatchAllianceScore(match: any, alliance: Alliance, rounds: ScoreRound[]): number {
  const direct = extractAllianceScore(match, alliance);
  if (direct !== null) {
    return direct;
  }
  if (rounds.length > 0) {
    const sum = sumRoundScores(rounds, alliance);
    if (Number.isFinite(sum)) return sum;
  }
  return 0;
}
// Core handler used by both GET (query) and POST (body) to avoid exposing the target URL
async function handleFetchLink(link: string, res: any) {
  const parsed = parseInput(link);
  let { season, eventCode } = parsed;

  if (!eventCode) {
    return res.status(400).json({ success: false, message: 'Could not extract event code from URL. Please provide a valid FTC Events URL.' });
  }

  try {
    // If we don't have season, attempt to discover it by trying recent years
    const currentYear = currentSeasonYear();
    const seasonsToTry = season ? [season] : [
      currentYear.toString(),
      (currentYear - 1).toString(),
      (currentYear - 2).toString()
    ];
    
    let eventInfoData: any = null;
    let matchesData: any = null;
    let usedSeason: string | undefined = season;

    console.log(`[FTC Events] Trying to fetch event ${eventCode} for seasons: ${seasonsToTry.join(', ')}`);

    for (const s of seasonsToTry) {
      try {
        console.log(`[FTC Events] Attempting to fetch event info and matches for season ${s}...`);
        // Try the authenticated FTC API via our axios instance. Perform calls sequentially
        // so we can properly detect and surface authentication errors (401) and
        // other upstream HTTP failures with clearer messages.
        let evResp: any = null;
        let msResp: any = null;
        try {
          evResp = await api.get(`/${s}/events/${encodeURIComponent(eventCode)}`);
        } catch (errEv: any) {
          console.log(`[FTC Events] Event info request failed for season ${s}:`, errEv?.response?.status, errEv?.response?.statusText || errEv?.message);
          if (errEv?.response?.status === 401) {
            return res.status(502).json({ success: false, message: 'FTC API authentication failed (401). Check backend FTC_API_TOKEN.' });
          }
          evResp = null;
        }

        try {
          msResp = await api.get(`/${s}/matches/${encodeURIComponent(eventCode)}`);
        } catch (errMs: any) {
          console.log(`[FTC Events] Matches request failed for season ${s}:`, errMs?.response?.status, errMs?.response?.statusText || errMs?.message);
          if (errMs?.response?.status === 401) {
            return res.status(502).json({ success: false, message: 'FTC API authentication failed (401). Check backend FTC_API_TOKEN.' });
          }
          if (errMs?.response?.data) {
            console.log(`[FTC Events] Error details:`, JSON.stringify(errMs.response.data).substring(0, 200));
          }
          msResp = null;
        }

        if (evResp?.data) {
          eventInfoData = Array.isArray(evResp.data.events) ? evResp.data.events[0] ?? null : evResp.data;
          if (eventInfoData && !usedSeason) usedSeason = s;
          console.log(`[FTC Events] Successfully fetched event info for season ${s}`);
        } else {
          console.log(`[FTC Events] No event info data received for season ${s}`);
        }
        
        if (msResp?.data) {
          matchesData = msResp.data;
          console.log(`[FTC Events] Received matches data for season ${s}, checking format...`);
          
          // Check if we got valid match data
          // Try common array locations first, then fallback to a recursive search
          let foundArray: any[] | null = null;
          if (Array.isArray(matchesData.Matches)) foundArray = matchesData.Matches;
          else if (Array.isArray(matchesData.matches)) foundArray = matchesData.matches;
          else if (Array.isArray(matchesData)) foundArray = matchesData;
          else if (Array.isArray(matchesData.Results)) foundArray = matchesData.Results;

          if (!foundArray) {
            try {
              // Use heuristic recursive search to find a match-like array inside the response
              const recursiveFound = findMatchesArray(matchesData);
              if (recursiveFound && Array.isArray(recursiveFound)) {
                foundArray = recursiveFound;
                console.log(`[FTC Events] Located matches array via recursive search (length=${foundArray.length})`);
              }
            } catch (e) {
              console.warn('[FTC Events] Recursive match array search failed:', (e as any)?.message || e);
            }
          }

          if (foundArray) {
            const matchCount = foundArray.length || 0;
            // Replace matchesData with the found array for downstream processing
            matchesData = foundArray;
            usedSeason = s;
            console.log(`[FTC Events] Found ${matchCount} matches for season ${s}`);
            break;
          } else {
            console.log(`[FTC Events] Matches data received but no valid match array found. Data keys:`, Object.keys(matchesData || {}));
          }
        } else {
          console.log(`[FTC Events] No matches data received for season ${s}`);
        }

        if (eventInfoData) {
          usedSeason = s;
          break;
        }
      } catch (err: any) {
        console.error(`[FTC Events] Unexpected error fetching for season ${s}:`, err?.message || err);
        if (err?.response) {
          console.error(`[FTC Events] Response status: ${err.response.status}, data:`, JSON.stringify(err.response.data).substring(0, 300));
        }
        // Try next season
        continue;
      }
    }

    const hasMatchArray = matchesData && (Array.isArray(matchesData.Matches) || Array.isArray(matchesData.matches) || Array.isArray(matchesData) || Array.isArray(matchesData.Results));

    if (!hasMatchArray && eventInfoData) {
      const seasonYear = Number(usedSeason || season) || currentYear;
      return res.json({
        success: true,
        message: 'Event found, but FTC Events has no match results for it yet.',
        data: {
          eventInfo: {
            eventCode: (eventInfoData.code || eventInfoData.eventCode || eventCode || '').toString().toUpperCase(),
            name: eventInfoData.name || eventInfoData.eventName || '',
            season: canonicalSeasonName(seasonYear),
            seasonYear,
            venue: eventInfoData.venue || eventInfoData.location || '',
            startDate: eventInfoData.dateStart || eventInfoData.startDate || eventInfoData.eventStart || '',
            endDate: eventInfoData.dateEnd || eventInfoData.endDate || eventInfoData.eventEnd || ''
          },
          matches: []
        }
      });
    }

    if (!hasMatchArray) {
      return res.status(404).json({ 
        success: false, 
        message: 'No matches found', 
        eventCode, 
        season: usedSeason,
        suggestion: 'Please verify the event code and season are correct. The event might not have match data available yet.'
      });
    }

    // Normalize event info
    const seasonYear = Number(usedSeason || season) || currentYear;
    const eventInfo = {
      eventCode: (eventInfoData?.code || eventInfoData?.eventCode || eventCode || '').toString().toUpperCase(),
      name: eventInfoData?.name || eventInfoData?.eventName || '',
      season: canonicalSeasonName(seasonYear),
      seasonYear,
      venue: eventInfoData?.venue || eventInfoData?.location || '',
      startDate: eventInfoData?.dateStart || eventInfoData?.startDate || eventInfoData?.eventStart || '',
      endDate: eventInfoData?.dateEnd || eventInfoData?.endDate || eventInfoData?.eventEnd || ''
    };

    // Normalize matches
    let rawMatches: any[] = [];
    if (Array.isArray(matchesData.Matches)) rawMatches = matchesData.Matches;
    else if (Array.isArray(matchesData.matches)) rawMatches = matchesData.matches;
    else if (Array.isArray(matchesData)) rawMatches = matchesData;
    else if (Array.isArray(matchesData.Results)) rawMatches = matchesData.Results;

    console.log(`[FTC Events] Processing ${rawMatches.length} matches`);
    
    // Debug: Log first match structure to understand the API response format
    if (rawMatches.length > 0) {
      console.log(`[FTC Events] Sample match keys:`, Object.keys(rawMatches[0]));
      const sample = rawMatches[0];
      console.log(`[FTC Events] Sample match score fields:`, {
        scoreRedFinal: sample.scoreRedFinal,
        scoreBlueFinal: sample.scoreBlueFinal,
        scoreRedAuto: sample.scoreRedAuto,
        scoreBlueAuto: sample.scoreBlueAuto,
        scoreRedTeleop: sample.scoreRedTeleop,
        scoreBlueTeleop: sample.scoreBlueTeleop,
        scoreRedEnd: sample.scoreRedEnd,
        scoreBlueEnd: sample.scoreBlueEnd
      });
    }

    const allTeamNumbers = new Set<number>();
    rawMatches.forEach((match) => {
      collectTeamNumbersFromMatch(match).forEach((teamNumber) => allTeamNumbers.add(teamNumber));
    });

    const seasonForLookup = usedSeason || season || '';
    const teamInfoMap = new Map<number, string>();
    for (const teamNumber of allTeamNumbers) {
      if (!teamNumber) continue;
      const info = await fetchTeamInfo(seasonForLookup, teamNumber, eventCode);
      if (info?.name) {
        teamInfoMap.set(teamNumber, info.name);
      }
    }

    // Convert matches to our simplified shape
    const normalizedMatches = rawMatches.map((m: any) => {
      const matchNumber = Number(m.matchNumber ?? m.MatchNumber ?? m.Match ?? m.match ?? 0);
      const { redTeams, blueTeams, redTeamNames, blueTeamNames } = buildMatchTeams(m, teamInfoMap);
      const roundBreakdown = extractRoundBreakdown(m);
      const redScore = getMatchAllianceScore(m, 'red', roundBreakdown);
      const blueScore = getMatchAllianceScore(m, 'blue', roundBreakdown);

      return {
        matchNumber,
        redTeams,
        blueTeams,
        redTeamNames,
        blueTeamNames,
        redScore,
        blueScore,
        scores: {
          red: redScore,
          blue: blueScore,
          rounds: roundBreakdown.length ? roundBreakdown : undefined
        }
      };
    });

    return res.json({ success: true, data: { eventInfo, matches: normalizedMatches } });
  } catch (err: any) {
    console.error('[FTC Events] Fatal error while fetching matches:', err?.message || err);
    return res.status(500).json({ success: false, message: 'Failed to fetch matches due to an internal error' });
  }
}

// GET /api/ftc-events/fetch?link=<URL_OR_SEASON/EVENTCODE>
router.get('/fetch', async (req, res) => {
  const { link } = req.query as any;
  if (!link || typeof link !== 'string') {
    return res.status(400).json({ success: false, message: 'Missing link query parameter' });
  }
  return handleFetchLink(link, res);
});

// POST /api/ftc-events/fetch  (accepts JSON body { link })
// Using POST moves the potentially-blocked target URL out of the request query
// and can avoid client-side blockers that inspect querystrings. The frontend
// also uses a shorter alias (/api/ftc) to reduce filters matching on "ftc-events".
router.post('/fetch', async (req, res) => {
  const { link } = req.body as any;
  if (!link || typeof link !== 'string') {
    return res.status(400).json({ success: false, message: 'Missing link in request body' });
  }
  return handleFetchLink(link, res);
});

export default router;
