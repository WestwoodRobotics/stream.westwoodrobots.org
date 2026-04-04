import dotenv from 'dotenv';
dotenv.config();

import { getTeams, getEvents, getMatches, getEventResults } from '../utils/ftcApi';

async function main() {
  try {
    const season = 2025;
    console.log('Fetching events for season', season);
    const events = await getEvents(season);
    console.log('Events (first 10):', events.slice(0, 10));

    if (events.length > 0) {
      const ev = events[0];
      // event code is sometimes in `eventCode` or `id` depending on endpoint
      const eventCode = ev.eventCode || ev.code || ev.id;
      console.log('Using event:', eventCode);

      console.log('Fetching matches...');
      const matches = await getMatches(season, eventCode);
      console.log(`Matches for ${eventCode} (first 10):`, matches.slice(0, 10));

      console.log('Fetching teams...');
      const teams = await getTeams(season);
      console.log('Teams (first 10):', teams.slice(0, 10));

      console.log('Fetching event results/rankings...');
      const results = await getEventResults(season, eventCode);
      console.log('Event results (first 10):', results.slice(0, 10));
    }
  } catch (err: any) {
    console.error('Error during FTC API example run:', err.response?.data || err.message || err);
  }
}

main();
