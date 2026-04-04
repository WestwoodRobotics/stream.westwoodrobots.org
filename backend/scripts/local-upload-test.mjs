import fs from 'node:fs';
import path from 'node:path';
import { FormData } from 'undici';

const API_BASE = 'http://localhost:3001';

async function fetchToken() {
  const response = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: '7890' })
  });

  const data = await response.json();
  if (!data?.data?.token) {
    throw new Error('Login failed: ' + JSON.stringify(data));
  }
  return data.data.token;
}

(async () => {
  const token = await fetchToken();

  const metadata = {
    title: 'Test Upload',
    description: 'Testing upload pipeline locally',
    eventInfo: {
      date: '2025-12-30',
      season: '2025',
      eventCode: 'TEST-EVENT',
      venue: 'Test Venue',
      ftcScoutLink: ''
    },
    matches: [
      {
        id: 'match-1',
        startTime: '00:00:00',
        endTime: '00:30:00',
        matchNumber: 1,
        participants: [
          { number: 1234, name: 'Team Red', alliance: 'red' },
          { number: 5678, name: 'Team Blue', alliance: 'blue' }
        ],
        scores: { red: 10, blue: 20 },
        events: [
          { description: 'Match started', time: '00:00:00', type: 'match_start' }
        ],
        winner: 'blue'
      }
    ],
    bookmarks: [],
    hasMetadata: true
  };

  const form = new FormData();
  form.set('video', fs.createReadStream(path.resolve('backend', 'sample.mp4')));
  form.set('metadata', JSON.stringify(metadata));

  const response = await fetch(`${API_BASE}/api/streams/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: form
  });

  console.log('Upload status:', response.status);
  console.log('Upload response:', await response.text());
  if (!response.ok) {
    process.exitCode = 1;
  }
})().catch((err) => {
  console.error('Upload test failed:', err);
  process.exit(1);
});
