import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables if not already loaded. In production the main
// `index.ts` typically loads dotenv. However when this module is imported
// directly (or compiled into dist/) the process working directory or __dirname
// may point to the compiled `dist` folder which may not contain a .env. Try
// a few sensible locations and avoid overriding existing process.env values.
const triedPaths: string[] = [];
const tryLoadEnv = () => {
  // If FTC token already present, don't load anything
  if (process.env.FTC_API_TOKEN || process.env.FTC_API_KEY) return;

  // Candidate locations: project root (process.cwd()), backend package dir (two levels up),
  // and __dirname's parent. This covers both dev (src/) and prod (dist/) layouts.
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '..', '.env'),
    path.resolve(__dirname, '..', '..', '.env')
  ];

  for (const p of candidates) {
    try {
      triedPaths.push(p);
      dotenv.config({ path: p });
      if (process.env.FTC_API_TOKEN || process.env.FTC_API_KEY) {
        console.log('[FTC API] Loaded .env from:', p);
        return;
      }
    } catch (e) {
      // ignore and try next
    }
  }
};

tryLoadEnv();
console.log('[FTC API] Tried .env paths:', triedPaths.join(', '));

const FTC_API_URL = 'https://ftc-api.firstinspires.org/v2.0';
const AUTH_TOKEN = process.env.FTC_API_TOKEN || process.env.FTC_API_KEY;

// Debug: Log all environment variables that start with FTC_ (for debugging only)
console.log('[FTC API] Environment check:');
console.log('[FTC API] FTC_API_TOKEN exists:', !!process.env.FTC_API_TOKEN);
console.log('[FTC API] FTC_API_TOKEN value:', process.env.FTC_API_TOKEN ? `${process.env.FTC_API_TOKEN.substring(0, 8)}...` : 'NOT SET');
console.log('[FTC API] FTC_API_KEY exists:', !!process.env.FTC_API_KEY);
console.log('[FTC API] AUTH_TOKEN will be:', AUTH_TOKEN ? `${AUTH_TOKEN.substring(0, 8)}...` : 'undefined');
console.log('[FTC API] AUTH_TOKEN length:', AUTH_TOKEN ? AUTH_TOKEN.length : 0);

if (!AUTH_TOKEN) {
  // Don't throw automatically so importing modules in environments without the token still works —
  // callers can detect and handle the missing token.
  console.warn('[FTC API] FTC_API_TOKEN or FTC_API_KEY is not set. FTC API calls will fail until it is provided via environment.');
  console.warn('[FTC API] Please set FTC_API_TOKEN in your .env file or environment variables.');
} else {
  console.log('[FTC API] API token found, length:', AUTH_TOKEN.length);
  console.log('[FTC API] Token preview (first 8 chars):', AUTH_TOKEN.substring(0, 8) + '...');
}

// FTC Events API authentication
// The API typically uses Basic auth with username:token format
// Or X-Api-Key header. Let's try both approaches.
const FTC_USERNAME = process.env.FTC_API_USERNAME || process.env.FTC_USERNAME || 'mikhailgundogdu';

// Prepare auth headers. Some FTC endpoints accept Basic auth (username:token),
// others accept an X-Api-Key header. Send X-Api-Key by default when a token is
// available and also include a Basic Authorization header if a username is set.
let authHeader: string | undefined;
if (FTC_USERNAME && AUTH_TOKEN) {
  const basicAuth = Buffer.from(`${FTC_USERNAME}:${AUTH_TOKEN}`).toString('base64');
  authHeader = `Basic ${basicAuth}`;
  console.log('[FTC API] Prepared Basic auth header with username:', FTC_USERNAME);
}

const defaultHeaders: any = {
  Accept: 'application/json',
};
if (AUTH_TOKEN) {
  defaultHeaders['X-Api-Key'] = AUTH_TOKEN;
}
if (authHeader) {
  defaultHeaders['Authorization'] = authHeader;
}

console.log('[FTC API] Request headers will include:', Object.keys(defaultHeaders).join(', '));

const api = axios.create({
  baseURL: FTC_API_URL,
  headers: defaultHeaders,
  timeout: 20000,
});

// Add request interceptor for logging
api.interceptors.request.use(
  (config) => {
    console.log(`[FTC API] Making request to: ${config.baseURL}${config.url}`);
    const authHeader = config.headers?.['Authorization'];
    const apiKey = config.headers?.['X-Api-Key'];
    if (authHeader) {
      console.log(`[FTC API] Authorization header present (Basic auth)`);
    } else if (apiKey) {
      console.log(`[FTC API] X-Api-Key header present: ${apiKey.substring(0, 8)}...`);
    } else {
      console.warn('[FTC API] WARNING: No authentication header found!');
    }
    return config;
  },
  (error) => {
    console.error('[FTC API] Request error:', error);
    return Promise.reject(error);
  }
);

// Add response interceptor for logging
api.interceptors.response.use(
  (response) => {
    console.log(`[FTC API] Response status: ${response.status} for ${response.config.url}`);
    return response;
  },
  (error) => {
    if (error.response) {
      console.error(`[FTC API] Response error: ${error.response.status} ${error.response.statusText} for ${error.config?.url}`);
      if (error.response.status === 401) {
        console.error('[FTC API] Authentication failed. Check your API token.');
      }
    } else {
      console.error('[FTC API] Network error:', error.message);
    }
    return Promise.reject(error);
  }
);

export async function getTeams(season: number) {
  const resp = await api.get(`/teams?season=${season}`);
  const data = resp.data;
  // The API may return { teams: [...] } or other shapes; handle the common case.
  const teams = Array.isArray(data.teams) ? data.teams : data;
  return teams.map((team: any) => ({
    teamNumber: team.teamNumber,
    teamName: team.nameFull || team.name || team.teamName || null,
  }));
}

export async function getEvents(season: number) {
  const resp = await api.get(`/events/${season}`);
  const data = resp.data;
  return Array.isArray(data.events) ? data.events : data;
}

export async function getMatches(season: number, eventCode: string) {
  const resp = await api.get(`/matches/${season}/${eventCode}`);
  const data = resp.data;
  // Some endpoints return { matches: [...] }
  const matches = Array.isArray(data.matches) ? data.matches : data;
  return matches;
}

export async function getEventResults(season: number, eventCode: string) {
  const resp = await api.get(`/events/${season}/${eventCode}/rankings`);
  const data = resp.data;
  const rankings = Array.isArray(data.Rankings) ? data.Rankings : data;
  return rankings.map((r: any) => ({
    teamNumber: r.teamNumber,
    teamName: r.teamName,
    rankingPoints: r.rankingPoints,
  }));
}

export default api;