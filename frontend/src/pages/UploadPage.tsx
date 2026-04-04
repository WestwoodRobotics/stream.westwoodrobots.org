import React, { useState, useEffect, useCallback } from 'react';
import { buildMetadataFromForm } from './buildMetadataFromForm';
import {
  Container,
  Paper,
  TextField,
  Button,
  Typography,
  Box,
  Alert,
  CircularProgress,
  Stepper,
  Step,
  StepLabel,
  Card,
  CardContent,
  Divider,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Chip,
  LinearProgress,
} from '@mui/material';
import { useDropzone } from 'react-dropzone';
import { useForm } from 'react-hook-form';
import { useAppSelector, useAppDispatch } from '../hooks/redux';
import { uploadStream, clearError } from '../store/slices/streamsSlice';
import { importFtcEvents } from '../services/ftcEvents';
import { CloudUpload, VideoFile, CheckCircle, ExpandMore } from '@mui/icons-material';
import { Add, Delete } from '@mui/icons-material';
import SurfaceCard from '../components/layout/SurfaceCard';

interface UploadFormData {
  metadata: string;
}

const UploadPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { uploadLoading, uploadError } = useAppSelector((state) => state.streams);
  const [activeStep, setActiveStep] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedThumbnail, setSelectedThumbnail] = useState<File | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [uploadSpeed, setUploadSpeed] = useState(0);
  const [uploadStalled, setUploadStalled] = useState(false);
  // Use refs for speed calculation to avoid stale closure issues
  const speedTrackingRef = React.useRef({ lastTime: 0, lastBytes: 0, lastProgressTime: 0 });
  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<UploadFormData>();

  const metadataValue = watch('metadata');

  const onDrop = (acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      setSelectedFile(acceptedFiles[0]);
      setActiveStep(1);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'video/*': ['.mp4', '.mkv', '.avi', '.mov', '.webm']
    },
  maxFiles: 1,
  });

  const onSubmit = async (data: UploadFormData) => {
    if (!selectedFile) return;

    try {
      // Log metadata before dispatch for debugging
      console.log('Submitting metadata:', data.metadata);
      
      // Parse and verify metadata before sending
      try {
        const parsedMetadata = JSON.parse(data.metadata);
        console.log('Parsed metadata:', parsedMetadata);
        
        // Ensure required fields are present (more flexible for copied metadata)
        if (!parsedMetadata.title) {
          // Try to generate title from eventCode if available
          if (parsedMetadata.eventInfo?.eventCode) {
            parsedMetadata.title = parsedMetadata.eventInfo.eventCode + (parsedMetadata.description ? ` - ${parsedMetadata.description}` : '');
          } else {
            throw new Error('Title or eventCode is required');
          }
        }
        
        // Ensure eventInfo exists
        if (!parsedMetadata.eventInfo) {
          throw new Error('Event info is required');
        }
        
        // Ensure required eventInfo fields with defaults
        if (!parsedMetadata.eventInfo.date) {
          throw new Error('Event date is required');
        }
        // Ensure date is in ISO format
        try {
          const dateValue = parsedMetadata.eventInfo.date;
          // If already in ISO format (ends with Z or has timezone), use as-is
          if (typeof dateValue === 'string' && (dateValue.endsWith('Z') || dateValue.includes('T'))) {
            // Validate it's a valid ISO date
            const testDate = new Date(dateValue);
            if (isNaN(testDate.getTime())) {
              throw new Error('Invalid ISO date format');
            }
            parsedMetadata.eventInfo.date = testDate.toISOString();
          } else {
            // Try to parse and convert to ISO
            const parsedDate = new Date(dateValue);
            if (isNaN(parsedDate.getTime())) {
              throw new Error('Invalid date format');
            }
            parsedMetadata.eventInfo.date = parsedDate.toISOString();
          }
        } catch (dateError) {
          throw new Error(`Invalid event date format: ${dateError instanceof Error ? dateError.message : 'Unknown error'}`);
        }
        
        // Set defaults for optional fields
        if (!parsedMetadata.eventInfo.season) {
          parsedMetadata.eventInfo.season = 'Unknown';
        }
        if (!parsedMetadata.eventInfo.eventCode) {
          parsedMetadata.eventInfo.eventCode = 'UNKNOWN';
        }
        if (!parsedMetadata.eventInfo.venue) {
          parsedMetadata.eventInfo.venue = 'Unknown';
        }
        
        // Ensure matches array exists and validate each match
        if (!Array.isArray(parsedMetadata.matches)) {
          parsedMetadata.matches = [];
        } else {
          // Validate and normalize each match to ensure it has all required fields
          parsedMetadata.matches = parsedMetadata.matches.map((match: any, index: number) => {
            // Ensure required fields exist
            if (!match.id) {
              match.id = `match-${parsedMetadata.eventInfo?.eventCode || 'unknown'}-${match.matchNumber || index + 1}`;
            }
            if (!match.startTime || !/^\d{2}:\d{2}:\d{2}$/.test(match.startTime)) {
              match.startTime = '00:00:00';
            }
            if (!match.endTime || !/^\d{2}:\d{2}:\d{2}$/.test(match.endTime)) {
              match.endTime = '00:02:38';
            }
            if (!match.matchNumber || typeof match.matchNumber !== 'number') {
              match.matchNumber = index + 1;
            }
            // Ensure participants array exists and is valid
            if (!Array.isArray(match.participants)) {
              match.participants = [];
            } else {
              // Validate each participant
              match.participants = match.participants.map((p: any) => ({
                number: Number(p.number) || 0,
                name: String(p.name || `Team ${p.number || ''}`).trim(),
                alliance: (p.alliance === 'red' || p.alliance === 'blue') ? p.alliance : 'red'
              })).filter((p: any) => p.number > 0);
            }
            // Ensure scores object exists
            if (!match.scores || typeof match.scores !== 'object') {
              match.scores = { red: 0, blue: 0 };
            } else {
              match.scores = {
                red: Number(match.scores.red) || 0,
                blue: Number(match.scores.blue) || 0
              };
            }
            // Ensure events array exists (optional but should be array if present)
            if (match.events && !Array.isArray(match.events)) {
              match.events = [];
            }
            // Ensure winner is valid if present
            if (match.winner && !['red', 'blue', 'tie'].includes(match.winner)) {
              delete match.winner;
            }
            return match;
          });
        }
        
        // Ensure bookmarks array exists and validate each bookmark
        if (!Array.isArray(parsedMetadata.bookmarks)) {
          parsedMetadata.bookmarks = [];
        } else {
          // Validate and normalize each bookmark
          parsedMetadata.bookmarks = parsedMetadata.bookmarks.map((bookmark: any, index: number) => {
            if (!bookmark.id) {
              bookmark.id = `bookmark-${index + 1}`;
            }
            if (!bookmark.time || !/^\d{2}:\d{2}:\d{2}$/.test(bookmark.time)) {
              bookmark.time = '00:00:00';
            }
            if (!bookmark.title || typeof bookmark.title !== 'string') {
              bookmark.title = 'Untitled Bookmark';
            }
            // Ensure teams array is valid if present
            if (bookmark.teams && !Array.isArray(bookmark.teams)) {
              bookmark.teams = [];
            }
            return bookmark;
          });
        }
        
        // Ensure hasMetadata flag exists
        if (parsedMetadata.hasMetadata === undefined) {
          parsedMetadata.hasMetadata = parsedMetadata.matches.length > 0;
        }
        
        // Re-stringify the validated metadata
        data.metadata = JSON.stringify(parsedMetadata);
      } catch (parseError) {
        console.error('Metadata validation error:', parseError);
        throw parseError;
      }

      // Reset progress before starting upload
      setUploadProgress(0);
      setUploadedBytes(0);
      setTotalBytes(0);
      setUploadSpeed(0);
      setUploadStalled(false);
      speedTrackingRef.current = { lastTime: Date.now(), lastBytes: 0, lastProgressTime: Date.now() };

      const result = await dispatch(uploadStream({
        videoFile: selectedFile,
        metadata: data.metadata,
        thumbnailFile: selectedThumbnail || undefined,
        onProgress: (progress: number, loaded: number, total: number) => {
          setUploadProgress(progress);
          setUploadedBytes(loaded);
          setTotalBytes(total);
          
          // Calculate upload speed using ref to avoid stale closure
          const now = Date.now();
          const timeDiff = (now - speedTrackingRef.current.lastTime) / 1000; // seconds
          
          // Check if upload has stalled (no progress in 10 seconds)
          if (loaded > speedTrackingRef.current.lastBytes) {
            speedTrackingRef.current.lastProgressTime = now;
            setUploadStalled(false);
          } else if (now - speedTrackingRef.current.lastProgressTime > 10000) {
            setUploadStalled(true);
          }
          
          if (timeDiff >= 0.5) { // Update speed every 0.5 seconds
            const bytesDiff = loaded - speedTrackingRef.current.lastBytes;
            const speed = bytesDiff / timeDiff; // bytes per second
            setUploadSpeed(speed);
            speedTrackingRef.current = { ...speedTrackingRef.current, lastTime: now, lastBytes: loaded };
          }
        },
      }));

      if (uploadStream.fulfilled.match(result)) {
        setUploadSuccess(true);
        setUploadProgress(100);
        setActiveStep(3);
      } else if (uploadStream.rejected.match(result)) {
        // Error is already stored in Redux state and will be displayed
        // Stay on current step to show error
        setUploadProgress(0);
        console.error('Upload failed:', result.payload);
        // Scroll to top to show error alert
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (error) {
      console.error('Upload error:', error);
      // Ensure error is displayed even if dispatch fails
      const errorMessage = error instanceof Error ? error.message : 'Upload failed';
      // Dispatch a manual error to Redux if needed
      // The error should already be in Redux state from the rejected action
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setSelectedThumbnail(null);
    setActiveStep(0);
    setUploadSuccess(false);
    setUploadProgress(0);
    setUploadedBytes(0);
    setTotalBytes(0);
    setUploadSpeed(0);
    setUploadStalled(false);
    setValue('metadata', '');
    dispatch(clearError());
  };

  const exampleMetadata = {
    title: "FTC State Championship Day 1 - Morning Session",
    description: "Qualifier matches 1-24, Texas State Championship",
    eventInfo: {
      date: "2024-01-15T14:00:00Z",
      season: "CENTERSTAGE",
      eventCode: "USTXCREM1",
      venue: "Westwood High School"
    },
    matches: [
      {
        id: "match-1",
        startTime: "00:05:30",
        endTime: "00:08:45",
        matchNumber: 1,
        matchType: "Qual",
        participants: [
          { number: 1234, name: "Team Alpha", alliance: "red" },
          { number: 5678, name: "Team Beta", alliance: "red" },
          { number: 9012, name: "Team Gamma", alliance: "blue" },
          { number: 3456, name: "Team Delta", alliance: "blue" }
        ],
        scores: {
          red: 120,
          blue: 115
        },
        events: [
          { description: "Autonomous Start", time: "00:05:30", type: "autonomous_start" },
          { description: "Autonomous End", time: "00:06:00", type: "autonomous_end" },
          { description: "TeleOp Start", time: "00:06:08", type: "teleop_start" },
          { description: "Match End", time: "00:08:00", type: "match_end" }
        ],
        winner: "red"
      }
    ],
    hasMetadata: true
  };

  const steps = ['Select Video', 'Add Metadata', 'Review & Upload', 'Complete'];

  // Form-mode states for metadata composition (JSON mode removed from step 2, form only now)
  // Accordion expand states
  const [eventInfoExpanded, setEventInfoExpanded] = useState(true);
  const [matchesExpanded, setMatchesExpanded] = useState(true);
  const [metadataPreviewExpanded, setMetadataPreviewExpanded] = useState(false);
  // title removed; use eventCode as primary identifier
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [season, setSeason] = useState('');
  const [eventCode, setEventCode] = useState('');
  const [venue, setVenue] = useState('');
  const [ftcEventsUrl, setFtcEventsUrl] = useState('');
  const [ftcScoutLink, setFtcScoutLink] = useState('');
  const [hasMetadataFlag, setHasMetadataFlag] = useState(false);
  const [matches, setMatches] = useState<Array<{
    id: string;
    startTime: string;
    endTime: string;
    matchNumber: number;
    participants: Array<{
      number: number;
      name: string;
      alliance: 'red' | 'blue';
    }>;
    scores: {
      red: number;
      blue: number;
    };
    events: Array<{
      description: string;
      time: string;
      type: string;
    }>;
    winner?: 'red' | 'blue' | 'tie';
  }>>([]);

  // Bookmarks state (used by some helper functions and example metadata)
  const [bookmarks, setBookmarks] = useState<Array<{
    id: string;
    time: string;
    title: string;
    description?: string;
    teams?: Array<{ number: number; name?: string }>|string;
  }>>([]);

  // Simple deep clone helper to avoid shared object references
  const deepClone = (obj: any) => {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch {
      return obj;
    }
  };

  const [ftcImportLoading, setFtcImportLoading] = useState(false);
  const [ftcImportError, setFtcImportError] = useState<string | null>(null);
  const [ftcImportSuccess, setFtcImportSuccess] = useState<string | null>(null);

  const handleImportFromFtcEvents = async () => {
    if (!ftcEventsUrl) {
      setFtcImportError('Please provide an FTC Events URL');
      return;
    }
    try {
      setFtcImportLoading(true);
      setFtcImportError(null);
      setFtcImportSuccess(null);
      const result = await importFtcEvents(ftcEventsUrl);
      
      console.log('[FTC Events Import] Received data:', {
        eventInfo: result.eventInfo,
        matchCount: result.matches.length,
        firstMatch: result.matches[0]
      });
      
      // Fill form-level metadata
      setEventCode(result.eventInfo.eventCode || eventCode);
      setSeason(result.eventInfo.season || season);
      setVenue(result.eventInfo.venue || venue);
      if (result.eventInfo.startDate) {
        try {
          setEventDate(new Date(result.eventInfo.startDate).toISOString().slice(0, 10));
        } catch {}
      }
      
      // Convert FTC Events URL to ftcscout.org format for the ftcScoutLink
      // Example: https://ftc-events.firstinspires.org/2025/USTXCREM1 -> https://ftcscout.org/events/2025/USTXCREM1/matches
      if (ftcEventsUrl) {
        try {
          // Extract season and event code from the URL
          const urlMatch = ftcEventsUrl.match(/ftc-events\.firstinspires\.org\/(\d{4})\/([A-Z0-9]+)/i);
          if (urlMatch) {
            const [, seasonFromUrl, eventCodeFromUrl] = urlMatch;
            const ftcScoutUrl = `https://ftcscout.org/events/${seasonFromUrl}/${eventCodeFromUrl}/matches`;
            setFtcScoutLink(ftcScoutUrl);
            console.log('[FTC Events Import] Converted FTC Events URL to ftcscout.org format:', ftcScoutUrl);
          } else {
            // Try to use the event info from the API response
            const season = result.eventInfo.season || new Date().getFullYear().toString();
            const eventCode = result.eventInfo.eventCode;
            if (season && eventCode) {
              const ftcScoutUrl = `https://ftcscout.org/events/${season}/${eventCode}/matches`;
              setFtcScoutLink(ftcScoutUrl);
              console.log('[FTC Events Import] Created ftcscout.org URL from event info:', ftcScoutUrl);
            }
          }
        } catch (err) {
          console.warn('[FTC Events Import] Failed to convert FTC Events URL to ftcscout.org format:', err);
        }
      }
      // Map matches from FTC Events shape to our form matches
      const mappedMatches = result.matches.map((m, idx) => {
        // Ensure we have exactly 2 red and 2 blue teams (pad with empty if needed)
        const red1 = m.redTeams[0] || 0;
        const red2 = m.redTeams[1] || 0;
        const blue1 = m.blueTeams[0] || 0;
        const blue2 = m.blueTeams[1] || 0;

        // Get team names from API if available
        const red1Name = (m.redTeamNames && m.redTeamNames[0]) || `Team ${red1}` || '';
        const red2Name = (m.redTeamNames && m.redTeamNames[1]) || `Team ${red2}` || '';
        const blue1Name = (m.blueTeamNames && m.blueTeamNames[0]) || `Team ${blue1}` || '';
        const blue2Name = (m.blueTeamNames && m.blueTeamNames[1]) || `Team ${blue2}` || '';

        // Create participants array in correct order: red teams first, then blue teams
        // Must have exactly 4 participants for the form to work correctly
        const participants = [
          { number: red1, name: red1Name, alliance: 'red' as const },
          { number: red2, name: red2Name, alliance: 'red' as const },
          { number: blue1, name: blue1Name, alliance: 'blue' as const },
          { number: blue2, name: blue2Name, alliance: 'blue' as const }
        ];
        
        const matchData = {
          id: `match-${result.eventInfo.eventCode}-${m.matchNumber}`,
          startTime: '00:00:00',
          endTime: '00:00:00',
          matchNumber: Number(m.matchNumber) || idx + 1,
          matchType: 'Qual',
          participants,
          scores: { red: m.redScore || 0, blue: m.blueScore || 0 },
          events: [
            { description: 'Autonomous Start', time: '00:00:00', type: 'autonomous_start' },
            { description: 'Autonomous End', time: '00:00:30', type: 'autonomous_end' },
            { description: 'TeleOp Start', time: '00:00:38', type: 'teleop_start' },
            { description: 'Match End', time: '00:02:38', type: 'match_end' },
          ],
          winner: (m.redScore > m.blueScore) ? 'red' : (m.blueScore > m.redScore ? 'blue' : 'tie')
        };
        
        // Log first match for debugging
        if (idx === 0) {
          console.log('[FTC Events Import] Sample mapped match:', {
            matchNumber: matchData.matchNumber,
            participants: matchData.participants,
            scores: matchData.scores
          });
        }
        
        return matchData;
      });
      
  console.log(`[FTC Events Import] Mapped ${mappedMatches.length} matches`);
  // mappedMatches comes from external API mapping; cast to the internal match type to satisfy TypeScript
  setMatches(mappedMatches as any);
      setHasMetadataFlag(true);
      try {
        const md = buildMetadataFromFormLocal();
        setValue('metadata', JSON.stringify(md, null, 2));
      } catch (e) {
        console.warn('Failed to build metadata after import:', e);
      }
      setFtcImportSuccess(`Successfully imported ${mappedMatches.length} match${mappedMatches.length !== 1 ? 'es' : ''} from FTC Events.`);
    } catch (err: any) {
      setFtcImportError(err?.message || 'Failed to import from FTC Events');
      setFtcImportSuccess(null);
      console.error('FTC Events import error:', err);
    } finally {
      setFtcImportLoading(false);
    }
  };

  const addBookmark = () => {
    setBookmarks(prev => [...prev, { id: `bm-${Date.now()}`, time: '00:00:00', title: '', description: '', teams: '' }]);
  };

  // Matches helpers
  const addMatch = () => {
    setMatches(prev => [...prev, {
      id: `match-${Date.now()}`,
      startTime: '00:00:00',
      endTime: '00:00:00',
      matchNumber: prev.length + 1,
      participants: [
        { number: 0, name: '', alliance: 'red' },
        { number: 0, name: '', alliance: 'red' },
        { number: 0, name: '', alliance: 'blue' },
        { number: 0, name: '', alliance: 'blue' }
      ],
      scores: { red: 0, blue: 0 },
      events: [],
      winner: undefined
    }]);
  };

  const updateMatch = (index: number, patch: Partial<any>) => {
    setMatches(prev => prev.map((m, i) => i === index ? deepClone({ ...m, ...patch }) : deepClone(m)));
  };

  const removeMatch = (index: number) => {
    setMatches(prev => prev.filter((_, i) => i !== index));
  };

  const addTeam = (matchIdx: number, alliance: 'red' | 'blue') => {
    setMatches(prev => prev.map((m, i) => {
      if (i !== matchIdx) return m;
      return {
        ...m,
        participants: [
          ...m.participants,
          { number: 0, name: '', alliance }
        ]
      };
    }));
  };

  const updateTeam = (matchIdx: number, teamIdx: number, patch: Partial<any>) => {
    setMatches(prev => prev.map((m, i) => {
      if (i !== matchIdx) return m;
      return {
        ...m,
        participants: m.participants.map((t, ti) => 
          ti === teamIdx ? { ...t, ...patch } : t
        )
      };
    }));
  };

  const removeTeam = (matchIdx: number, teamIdx: number) => {
    setMatches(prev => prev.map((m, i) => {
      if (i !== matchIdx) return m;
      return {
        ...m,
        participants: m.participants.filter((_, ti) => ti !== teamIdx)
      };
    }));
  };

  const updateScore = (matchIdx: number, alliance: 'red' | 'blue', score: number) => {
    setMatches(prev => prev.map((m, i) => {
      if (i !== matchIdx) return m;
      return {
        ...m,
        scores: {
          ...m.scores,
          [alliance]: score
        }
      };
    }));
  };

  const addMatchEvent = (matchIdx: number) => {
    setMatches(prev => prev.map((m, i) => {
      const copy = deepClone(m);
      if (i !== matchIdx) return copy;
      copy.events = [...(copy.events || []), { description: '', time: '00:00:00', type: 'other' }];
      return copy;
    }));
  };

  const updateMatchEvent = (matchIdx: number, eventIdx: number, patch: Partial<any>) => {
    setMatches(prev => prev.map((m, i) => {
      const copy = deepClone(m);
      if (i !== matchIdx) return copy;
      copy.events = copy.events.map((e: any, ei: number) => ei === eventIdx ? { ...e, ...patch } : e);
      return copy;
    }));
  };

  const removeMatchEvent = (matchIdx: number, eventIdx: number) => {
    setMatches(prev => prev.map((m, i) => {
      const copy = deepClone(m);
      if (i !== matchIdx) return copy;
      copy.events = copy.events.filter((_: any, ei: number) => ei !== eventIdx);
      return copy;
    }));
  };

  const updateBookmark = (index: number, patch: Partial<{ id: string; time: string; title: string; description?: string; teams?: string }>) => {
    setBookmarks(prev => prev.map((b, i) => i === index ? { ...b, ...patch } : b));
  };

  const removeBookmark = (index: number) => {
    setBookmarks(prev => prev.filter((_, i) => i !== index));
  };

  const buildMetadataFromFormLocal = useCallback(() => {
    return buildMetadataFromForm({
      description,
      eventDate,
      season,
      eventCode,
      venue,
      ftcScoutLink,
      matches,
      hasMetadataFlag
    });
  }, [description, eventDate, season, eventCode, venue, ftcScoutLink, matches, hasMetadataFlag]);

  // Automatically update metadata JSON when form data or matches change
  useEffect(() => {
    if (eventCode || matches.length > 0) {
      try {
        const md = buildMetadataFromFormLocal();
        setValue('metadata', JSON.stringify(md, null, 2));
      } catch (error) {
        console.warn('Failed to update metadata JSON:', error);
      }
    }
  }, [eventCode, matches.length, buildMetadataFromFormLocal, setValue]);

  return (
    <Container maxWidth="lg" sx={{ py: 2 }}>
      <Typography variant="h4" component="h1" gutterBottom align="center" sx={{ fontWeight: 700 }}>
        Upload Stream
      </Typography>
      <Typography variant="body1" color="text.secondary" align="center" sx={{ mb: 4 }}>
        Upload an event stream and add timestamps
      </Typography>

      <SurfaceCard
        sx={{
          p: { xs: 2.5, md: 4 },
          background: 'rgba(255, 255, 255, 0.03)',
          backgroundImage: 'none',
          backdropFilter: 'blur(14px)',
        }}
      >
        <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
        
        {activeStep === 1 && (
          <Box sx={{ mb: 3 }}>
            
            <Box display="flex" gap={2} justifyContent="center">
              <Button
                variant="outlined"
                onClick={() => {
                  setValue('metadata', JSON.stringify({
                    title: selectedFile?.name || 'Untitled Stream',
                    description: "Stream uploaded without metadata",
                    eventInfo: {
                          date: new Date().toISOString(),
                          season: "Unknown",
                          eventCode: "UNKNOWN",
                          venue: "Unknown"
                    },
                    matches: [],
                    bookmarks: [],
                    hasMetadata: false
                  }, null, 2));
                  setActiveStep(2);
                }}
              >
                Skip Metadata
              </Button>
            </Box>
          </Box>
        )}

        {uploadError && (
          <Alert severity="error" sx={{ mb: 3 }}>
            <div>
              <strong>{uploadError.message}</strong>
              {uploadError.errors && uploadError.errors.length > 0 && (
                <ul style={{ marginTop: '8px', marginBottom: 0 }}>
                  {uploadError.errors.map((err, i) => (
                    <li key={i}>{err.field}: {err.message}</li>
                  ))}
                </ul>
              )}
            </div>
          </Alert>
        )}

        {uploadSuccess && (
          <Alert severity="success" sx={{ mb: 3 }}>
            Stream uploaded successfully!
          </Alert>
        )}

        {/* Step 1: File Selection */}
        {activeStep === 0 && (
          <Box>
            <Typography variant="h6" gutterBottom>
              Select Video File
            </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Choose a video file to upload (MP4, MKV, AVI, MOV, WebM)
            </Typography>
            
            <Box
              {...getRootProps()}
              sx={{
                border: '2px dashed',
                borderColor: isDragActive ? 'primary.main' : 'grey.300',
                borderRadius: 'var(--radius-md)',
                p: 4,
                textAlign: 'center',
                cursor: 'pointer',
                backgroundColor: isDragActive ? 'rgba(255, 255, 255, 0.06)' : 'rgba(255, 255, 255, 0.02)',
                transition: 'all 0.2s',
                '&:hover': {
                  borderColor: 'primary.main',
                  backgroundColor: 'rgba(255, 255, 255, 0.06)',
                },
              }}
            >
              <input {...getInputProps()} />
              <CloudUpload sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
              <Typography variant="h6" gutterBottom>
                {isDragActive ? 'Drop the video here' : 'Drag & drop a video file here'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                or click to select a file
              </Typography>
            </Box>
          </Box>
        )}

        {/* Step 2: Metadata */}
        {activeStep === 1 && (
          <Box>
            <Typography variant="h6" gutterBottom>
              Add Metadata
            </Typography>

            {/* Selected file info - compact display */}
            {selectedFile && (
              <Card sx={{ mb: 3, backgroundColor: 'rgba(255, 255, 255, 0.03)', backgroundImage: 'none' }}>
                <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                  <Box display="flex" alignItems="center" gap={2}>
                    <VideoFile color="primary" />
                    <Box flex={1}>
                      <Typography variant="subtitle2">{selectedFile.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                      </Typography>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            )}

            <Box>
                {/* Event Info Section - Collapsible */}
                <Accordion 
                  expanded={eventInfoExpanded} 
                  onChange={() => setEventInfoExpanded(!eventInfoExpanded)}
                  sx={{ mb: 2, '&:before': { display: 'none' } }}
                >
                  <AccordionSummary expandIcon={<ExpandMore />}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <Typography variant="subtitle1" fontWeight={600}>Event Information</Typography>
                      {eventCode && <Chip label={eventCode} size="small" color="primary" />}
                    </Box>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {/* FTC Events Import - Most important action */}
                      <Card variant="outlined" sx={{ p: 2, backgroundColor: 'rgba(255, 255, 255, 0.03)', backgroundImage: 'none' }}>
                        <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 600 }}>
                          Quick Import from FTC Events
                        </Typography>
                        <TextField
                          fullWidth
                          size="small"
                          label="FTC Events URL"
                          placeholder="https://ftc-events.firstinspires.org/2025/USTXCREM1"
                          value={ftcEventsUrl}
                          onChange={(e) => setFtcEventsUrl(e.target.value)}
                          sx={{ mb: 1 }}
                        />
                        <Box display="flex" gap={1}>
                          <Button
                            variant="contained"
                            size="small"
                            onClick={handleImportFromFtcEvents}
                            disabled={!ftcEventsUrl || ftcImportLoading}
                            startIcon={ftcImportLoading ? <CircularProgress size={16} /> : undefined}
                          >
                            {ftcImportLoading ? 'Importing...' : 'Import Matches'}
                          </Button>
                          {ftcEventsUrl && (
                            <Button variant="text" size="small" onClick={() => { 
                              setFtcEventsUrl(''); 
                              setFtcImportError(null); 
                              setFtcImportSuccess(null);
                            }}>
                              Clear
                            </Button>
                          )}
                        </Box>
                        {ftcImportError && (
                          <Alert severity="error" sx={{ mt: 1 }} onClose={() => setFtcImportError(null)}>
                            {ftcImportError}
                          </Alert>
                        )}
                        {ftcImportSuccess && (
                          <Alert severity="success" sx={{ mt: 1 }} onClose={() => setFtcImportSuccess(null)}>
                            {ftcImportSuccess}
                          </Alert>
                        )}
                      </Card>

                      <Divider></Divider>

                      <TextField fullWidth size="small" label="Event Name" value={description} onChange={(e) => setDescription(e.target.value)} />
                      <TextField fullWidth size="small" label="Event Code" value={eventCode} onChange={(e) => setEventCode(e.target.value)} placeholder="e.g. USTXCREM1" />
                      <Box display="flex" gap={2}>
                        <TextField size="small" label="Event Date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ flex: 1 }} />
                        <TextField size="small" label="Season" value={season} onChange={(e) => setSeason(e.target.value)} placeholder="e.g. 2025" sx={{ flex: 1 }} />
                      </Box>
                      <TextField fullWidth size="small" label="Venue" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Westwood High School" />
                      
                      {/* Thumbnail */}
                      <Card variant="outlined" sx={{ p: 2, mt: 1 }}>
                        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>Stream Thumbnail</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                          Add a thumbnail image for this stream (recommended: 16:9 aspect ratio)
                        </Typography>
                        <Box display="flex" alignItems="center" gap={2}>
                          <input
                            id="thumbnail-input-form"
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const f = e.target.files && e.target.files[0];
                              if (f) setSelectedThumbnail(f);
                            }}
                          />
                          {selectedThumbnail && (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <img alt="thumb-preview" src={URL.createObjectURL(selectedThumbnail)} style={{ maxWidth: 120, maxHeight: 68, borderRadius: '10px' }} />
                              <Button size="small" color="error" onClick={() => setSelectedThumbnail(null)}>Remove</Button>
                            </Box>
                          )}
                        </Box>
                      </Card>
                    </Box>
                  </AccordionDetails>
                </Accordion>

                {/* Matches Section - Collapsible */}
                <Accordion 
                  expanded={matchesExpanded} 
                  onChange={() => setMatchesExpanded(!matchesExpanded)}
                  sx={{ mb: 2, '&:before': { display: 'none' } }}
                >
                  <AccordionSummary expandIcon={<ExpandMore />}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <Typography variant="subtitle1" fontWeight={600}>Matches</Typography>
                      <Chip 
                        label={matches.length === 0 ? 'No matches' : `${matches.length} match${matches.length !== 1 ? 'es' : ''}`} 
                        size="small" 
                        color={matches.length > 0 ? 'success' : 'default'}
                      />
                    </Box>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Box sx={{ mb: 2 }}>
                      <Box display="flex" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                        <Typography variant="body2" color="text.secondary">
                          {matches.length === 0 
                            ? "No matches yet. Import from FTC Events above, or add manually."
                            : "Edit match details below. Start times will be updated when you set timestamps in the video."}
                        </Typography>
                        <Button startIcon={<Add />} size="small" variant="outlined" onClick={addMatch}>Add Match</Button>
                      </Box>

                      {matches.map((m, mi) => (
                        <Card key={m.id} variant="outlined" sx={{ mb: 2 }}>
                          <CardContent sx={{ pb: 2, '&:last-child': { pb: 2 } }}>
                            <Box display="flex" gap={2} alignItems="center" sx={{ mb: 2 }}>
                              <Chip label={`Match ${m.matchNumber}`} color="primary" size="small" />
                              <TextField label="Start Time" value={m.startTime} onChange={(e) => updateMatch(mi, { startTime: e.target.value })} size="small" sx={{ width: 140 }} />
                              <Box flex={1} />
                              <Button color="error" size="small" onClick={() => removeMatch(mi)} startIcon={<Delete />}>Remove</Button>
                            </Box>

                            <Box display="flex" gap={3}>
                              {/* Red Alliance */}
                              <Box flex={1} sx={{ p: 1.5, borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.16)' }}>
                                <Typography variant="caption" fontWeight={600} color="error.main" sx={{ mb: 1, display: 'block' }}>RED ALLIANCE</Typography>
                                <Box display="flex" gap={1} alignItems="center" sx={{ mb: 1 }}>
                                  <TextField label="#" value={m.participants[0]?.number || ''} 
                                    onChange={(e) => updateTeam(mi, 0, { number: Number(e.target.value), alliance: 'red' })} 
                                    size="small" sx={{ width: 70 }} />
                                  <TextField label="Name" value={m.participants[0]?.name || ''} 
                                    onChange={(e) => updateTeam(mi, 0, { name: e.target.value })} 
                                    size="small" sx={{ flex: 1 }} />
                                </Box>
                                <Box display="flex" gap={1} alignItems="center" sx={{ mb: 1 }}>
                                  <TextField label="#" value={m.participants[1]?.number || ''} 
                                    onChange={(e) => updateTeam(mi, 1, { number: Number(e.target.value), alliance: 'red' })} 
                                    size="small" sx={{ width: 70 }} />
                                  <TextField label="Name" value={m.participants[1]?.name || ''} 
                                    onChange={(e) => updateTeam(mi, 1, { name: e.target.value })} 
                                    size="small" sx={{ flex: 1 }} />
                                </Box>
                                <TextField 
                                  label="Score" 
                                  type="number" 
                                  value={m.scores?.red || 0} 
                                  onChange={(e) => updateMatch(mi, { scores: { red: Number(e.target.value), blue: m.scores?.blue || 0 }})} 
                                  size="small" 
                                  fullWidth
                                />
                              </Box>

                              {/* Blue Alliance */}
                              <Box flex={1} sx={{ p: 1.5, borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.16)' }}>
                                <Typography variant="caption" fontWeight={600} color="info.main" sx={{ mb: 1, display: 'block' }}>BLUE ALLIANCE</Typography>
                                <Box display="flex" gap={1} alignItems="center" sx={{ mb: 1 }}>
                                  <TextField label="#" value={m.participants[2]?.number || ''} 
                                    onChange={(e) => updateTeam(mi, 2, { number: Number(e.target.value), alliance: 'blue' })} 
                                    size="small" sx={{ width: 70 }} />
                                  <TextField label="Name" value={m.participants[2]?.name || ''} 
                                    onChange={(e) => updateTeam(mi, 2, { name: e.target.value })} 
                                    size="small" sx={{ flex: 1 }} />
                                </Box>
                                <Box display="flex" gap={1} alignItems="center" sx={{ mb: 1 }}>
                                  <TextField label="#" value={m.participants[3]?.number || ''} 
                                    onChange={(e) => updateTeam(mi, 3, { number: Number(e.target.value), alliance: 'blue' })} 
                                    size="small" sx={{ width: 70 }} />
                                  <TextField label="Name" value={m.participants[3]?.name || ''} 
                                    onChange={(e) => updateTeam(mi, 3, { name: e.target.value })} 
                                    size="small" sx={{ flex: 1 }} />
                                </Box>
                                <TextField 
                                  label="Score" 
                                  type="number" 
                                  value={m.scores?.blue || 0} 
                                  onChange={(e) => updateMatch(mi, { scores: { red: m.scores?.red || 0, blue: Number(e.target.value) }})} 
                                  size="small" 
                                  fullWidth
                                />
                              </Box>
                            </Box>

                            {/* Winner indicator */}
                            <Box textAlign="center" sx={{ mt: 1 }}>
                              <Chip 
                                label={m.scores?.red > m.scores?.blue ? '🏆 Red Wins' : m.scores?.blue > m.scores?.red ? '🏆 Blue Wins' : 'Tie'} 
                                size="small"
                                color={m.scores?.red > m.scores?.blue ? 'error' : m.scores?.blue > m.scores?.red ? 'info' : 'default'}
                                variant="outlined"
                              />
                            </Box>
                          </CardContent>
                        </Card>
                      ))}
                    </Box>
                  </AccordionDetails>
                </Accordion>

                {/* Navigation buttons - always visible at bottom as overlay */}
                <Card 
                  variant="outlined" 
                  sx={{ 
                    p: 2, 
                    backgroundColor: 'rgba(255, 255, 255, 0.03)',
                    backgroundImage: 'none',
                    backdropFilter: 'blur(14px)',
                    position: 'sticky', 
                    bottom: 0,
                    zIndex: 10,
                    borderTop: '2px solid',
                    borderColor: 'divider',
                    boxShadow: '0 -4px 12px rgba(0,0,0,0.3)'
                  }}
                >
                  <Box display="flex" gap={2} alignItems="center">
                    <Button variant="outlined" onClick={() => setActiveStep(0)}>Back</Button>
                    <Box flex={1}>
                      <Box display="flex" alignItems="center" gap={1}>
                        <input type="checkbox" checked={hasMetadataFlag} onChange={(e) => setHasMetadataFlag(e.target.checked)} id="hasMetadata" />
                        <label htmlFor="hasMetadata"><Typography variant="body2">Has match-level metadata</Typography></label>
                      </Box>
                    </Box>
                    <Button 
                      variant="contained" 
                      size="large"
                      onClick={() => {
                        try {
                          const md = buildMetadataFromFormLocal();
                          if (!md.title) throw new Error('Title is required');
                          if (!md.eventInfo?.date) throw new Error('Event date is required');
                          if (!md.eventInfo?.season) throw new Error('Season is required');
                          if (!md.eventInfo?.eventCode) throw new Error('Event code is required');
                          if (!md.eventInfo?.venue) throw new Error('Venue is required');
                          md.matches = Array.isArray(md.matches) ? md.matches : [];
                          md.bookmarks = Array.isArray(md.bookmarks) ? md.bookmarks : [];
                          console.log('Generated metadata:', md);
                          setValue('metadata', JSON.stringify(md, null, 2));
                          setActiveStep(2);
                        } catch (error) {
                          console.error('Metadata validation error:', error);
                        }
                      }} 
                      disabled={!eventCode || !eventDate}
                    >
                      Review & Upload →
                    </Button>
                  </Box>
                </Card>
              </Box>
          </Box>
        )}

        {/* Step 3: Review */}
        {activeStep === 2 && (
          <Box>
            <Typography variant="h6" gutterBottom>
              Review & Upload
            </Typography>

            {/* Upload button at the top for easy access */}
            <Card sx={{ mb: 3, p: 2, backgroundColor: 'rgba(255, 255, 255, 0.03)', backgroundImage: 'none' }}>
              <Box display="flex" gap={2} alignItems="center">
                <Button
                  variant="outlined"
                  onClick={() => setActiveStep(1)}
                  disabled={uploadLoading}
                >
                  ← Back to Edit
                </Button>
                <Box flex={1} />
                <Button
                  variant="contained"
                  size="large"
                  onClick={handleSubmit(onSubmit)}
                  disabled={uploadLoading}
                  startIcon={uploadLoading ? <CircularProgress size={20} /> : undefined}
                >
                  {uploadLoading ? 'Uploading...' : '🚀 Upload Stream'}
                </Button>
              </Box>

              {/* Upload Progress Bar */}
              {uploadLoading && (
                <Box sx={{ mt: 3 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="body2" color={uploadStalled ? 'error' : 'text.secondary'}>
                      {uploadStalled ? '⚠️ Upload stalled!' : 'Uploading video...'}
                    </Typography>
                    <Typography variant="body2" color="primary" fontWeight={600}>
                      {uploadProgress.toFixed(3)}%
                    </Typography>
                  </Box>
                  <LinearProgress 
                    variant="determinate" 
                    value={uploadProgress} 
                    color={uploadStalled ? 'error' : 'primary'}
                    sx={{ 
                      height: 10, 
                      borderRadius: 'var(--radius-sm)',
                      '& .MuiLinearProgress-bar': {
                        borderRadius: 'var(--radius-sm)',
                      }
                    }} 
                  />
                  {uploadStalled && (
                    <Alert severity="error" sx={{ mt: 2 }}>
                      <strong>Upload has stalled.</strong> This usually means:
                      <ul style={{ margin: '8px 0 0 0', paddingLeft: '20px' }}>
                        <li>Server has a file size limit (nginx/proxy limit)</li>
                        <li>Connection was interrupted</li>
                        <li>Server timeout occurred</li>
                      </ul>
                      Try refreshing and uploading again, or contact admin to check server configuration.
                    </Alert>
                  )}
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      {uploadProgress < 100 
                        ? `${(uploadedBytes / (1024 * 1024)).toFixed(2)} MB / ${(totalBytes / (1024 * 1024)).toFixed(2)} MB` 
                        : 'Processing on server...'}
                    </Typography>
                    {uploadProgress < 100 && uploadSpeed > 0 && !uploadStalled && (
                      <Typography variant="caption" color="primary" fontWeight={500}>
                        {uploadSpeed >= 1024 * 1024 
                          ? `${(uploadSpeed / (1024 * 1024)).toFixed(2)} MB/s`
                          : `${(uploadSpeed / 1024).toFixed(1)} KB/s`}
                        {totalBytes > 0 && uploadSpeed > 0 && (
                          <> • ETA: {(() => {
                            const remainingBytes = totalBytes - uploadedBytes;
                            const remainingSeconds = remainingBytes / uploadSpeed;
                            if (remainingSeconds < 60) return `${Math.ceil(remainingSeconds)}s`;
                            if (remainingSeconds < 3600) return `${Math.floor(remainingSeconds / 60)}m ${Math.ceil(remainingSeconds % 60)}s`;
                            return `${Math.floor(remainingSeconds / 3600)}h ${Math.floor((remainingSeconds % 3600) / 60)}m`;
                          })()}</>
                        )}
                      </Typography>
                    )}
                  </Box>
                </Box>
              )}
            </Card>

            {/* Video File Info */}
            <Card sx={{ mb: 2, backgroundColor: 'rgba(255, 255, 255, 0.03)', backgroundImage: 'none' }}>
              <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
                <Box display="flex" alignItems="center" gap={2}>
                  <VideoFile color="primary" sx={{ fontSize: 40 }} />
                  <Box flex={1}>
                    <Typography variant="subtitle1" fontWeight={600}>{selectedFile?.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {(selectedFile ? selectedFile.size / (1024 * 1024) : 0).toFixed(2)} MB
                    </Typography>
                  </Box>
                  {selectedThumbnail && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <img alt="thumb" src={URL.createObjectURL(selectedThumbnail)} style={{ maxWidth: 80, maxHeight: 45, borderRadius: '10px' }} />
                      <Typography variant="caption" color="text.secondary">Thumbnail</Typography>
                    </Box>
                  )}
                </Box>
              </CardContent>
            </Card>

            {/* Metadata Preview - Collapsible, collapsed by default */}
            <Accordion 
              expanded={metadataPreviewExpanded} 
              onChange={() => setMetadataPreviewExpanded(!metadataPreviewExpanded)}
              sx={{ mb: 3, '&:before': { display: 'none' } }}
            >
              <AccordionSummary expandIcon={<ExpandMore />}>
                <Box display="flex" alignItems="center" gap={1}>
                  <Typography variant="subtitle1" fontWeight={600}>Metadata Preview</Typography>
                  <Chip label="JSON" size="small" />
                </Box>
              </AccordionSummary>
              <AccordionDetails>
                {metadataValue && (
                  <Box sx={{ backgroundColor: 'common.black', p: 2, borderRadius: 'var(--radius-sm)', color: 'common.white', maxHeight: 400, overflow: 'auto' }}>
                    <pre style={{ fontSize: '12px', margin: 0, overflow: 'auto', color: 'white' }}>
                      {JSON.stringify(JSON.parse(metadataValue), null, 2)}
                    </pre>
                  </Box>
                )}
              </AccordionDetails>
            </Accordion>
          </Box>
        )}

        {/* Step 4: Complete */}
        {activeStep === 3 && uploadSuccess && (
          <Box textAlign="center">
            <CheckCircle sx={{ fontSize: 64, color: 'success.main', mb: 2 }} />
            <Typography variant="h5" gutterBottom>
              Upload Complete!
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 1 }}>
              Your stream has been successfully uploaded and is now available in the archive.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              {!metadataValue?.includes('"hasMetadata":true') && 
                "You can add match information and timestamps later through the admin panel."}
            </Typography>
            <Button
              variant="contained"
              onClick={handleReset}
              sx={{ mr: 2 }}
            >
              Upload Another
            </Button>
            <Button
              variant="outlined"
              onClick={() => window.location.href = '/'}
            >
              View Archive
            </Button>
          </Box>
        )}
      </SurfaceCard>
    </Container>
  );
};

export default UploadPage;
