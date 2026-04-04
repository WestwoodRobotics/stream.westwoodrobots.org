#!/usr/bin/env bash
set -euo pipefail

LOGIN_RESPONSE=$(curl -s -X POST -H 'Content-Type: application/json' -d '{"pin":"7890"}' http://localhost:3001/api/auth/login)
TOKEN=$(printf '%s' "$LOGIN_RESPONSE" | node -e "const fs=require('fs');const payload=JSON.parse(fs.readFileSync(0,'utf-8'));const token=payload?.data?.token;if(!token){console.error('Failed to obtain token',payload);process.exit(1);}console.log(token);")

METADATA=$(node - <<'NODE'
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
console.log(JSON.stringify(metadata));
NODE
)

set -x
curl -v -i \
  -H "Authorization: Bearer $TOKEN" \
  -F "video=@sample.mp4;type=video/mp4" \
  --form-string "metadata=$METADATA" \
  http://localhost:3001/api/streams/upload