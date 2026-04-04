// Helper function to convert time string to seconds
const parseTimeToSeconds = (t: string) => {
  const parts = (t || '00:00:00').split(':').map((p) => Number(p));
  return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
};

// Helper function to format seconds to time string
const formatSecondsToTime = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return [h, m, sec].map(n => String(n).padStart(2, '0')).join(':');
};

// Helper function to validate time string
const validateTime = (t: string) => {
  if (!t) return '00:00:00';
  const match = t.match(/^\d{2}:\d{2}:\d{2}$/);
  return match ? t : '00:00:00';
};

// Main metadata builder function
export const buildMetadataFromForm = ({
  description,
  eventDate,
  season,
  eventCode,
  venue,
  ftcScoutLink,
  matches,
  hasMetadataFlag
}: {
  description: string;
  eventDate: string;
  season: string;
  eventCode: string;
  venue: string;
  ftcScoutLink?: string;
  matches: any[];
  hasMetadataFlag: boolean;
}) => {
  // Create event title from event info
  const eventTitle = [eventCode, description]
    .filter(Boolean)
    .join(' - ') || 'Untitled Stream';

  return {
    title: eventTitle,
    description: description || '',
    eventInfo: {
      date: new Date(eventDate).toISOString(),
      season: season || 'Unknown',
      eventCode: eventCode || 'UNKNOWN',
        venue: venue || 'Unknown',
        // Optional link to ftcscout.org event page
        ftcScoutLink: ftcScoutLink || undefined
    },
    bookmarks: [], // Initialize empty bookmarks array as required by schema
    matches: matches.map((m) => {
      // Time calculations
      const matchStart = validateTime(m.startTime);
      const matchStartSec = parseTimeToSeconds(matchStart);
      const matchEnd = formatSecondsToTime(matchStartSec + 158); // Match length: 2:38 (158 seconds)

      // Use alliance scores directly
      const redAllianceScore = m.scores?.red || 0;
      const blueAllianceScore = m.scores?.blue || 0;
      const matchWinner = redAllianceScore > blueAllianceScore ? 'red' : 
                       blueAllianceScore > redAllianceScore ? 'blue' : 'tie';

      // Create standard match events
      const matchEvents = [
        { description: 'Autonomous Start', time: matchStart, type: 'autonomous_start' },
        { description: 'Autonomous End', time: formatSecondsToTime(matchStartSec + 30), type: 'autonomous_end' },
        { description: 'TeleOp Start', time: formatSecondsToTime(matchStartSec + 38), type: 'teleop_start' },
        { description: 'Match End', time: matchEnd, type: 'match_end' }
      ];

      // Create participants array with proper team info
      const participants = [
        { number: Number(m.participants[0]?.number || 0), name: m.participants[0]?.name || 'Red 1', alliance: 'red' },
        { number: Number(m.participants[1]?.number || 0), name: m.participants[1]?.name || 'Red 2', alliance: 'red' },
        { number: Number(m.participants[2]?.number || 0), name: m.participants[2]?.name || 'Blue 1', alliance: 'blue' },
        { number: Number(m.participants[3]?.number || 0), name: m.participants[3]?.name || 'Blue 2', alliance: 'blue' }
      ].filter(p => p.number > 0); // Only include teams with valid numbers

      return {
        id: m.id,
        startTime: matchStart,
        endTime: matchEnd,
        matchNumber: Number(m.matchNumber || 0),
        participants,
        scores: {
          red: redAllianceScore,
          blue: blueAllianceScore
        },
        events: matchEvents,
        winner: matchWinner
      };
    }),
    hasMetadata: hasMetadataFlag || (matches.length > 0)
  };
};