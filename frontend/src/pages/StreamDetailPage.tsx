import React, { useEffect, useState } from 'react';
import {
  Container,
  Paper,
  Typography,
  Box,
  Chip,
  Button,
  CircularProgress,
  Alert,
  Card,
  CardContent,
  Grid,
  List,
  ListItem,
  ListItemText,
  ListItemButton,
  TextField,
  Collapse,
  Snackbar,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  useTheme,
  useMediaQuery,
  IconButton,
} from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowBack, PlayArrow, Schedule, Delete } from '@mui/icons-material';
import LaunchIcon from '@mui/icons-material/Launch';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DownloadIcon from '@mui/icons-material/Download';
import { useAppSelector, useAppDispatch } from '../hooks/redux';
import { fetchStream, clearError, deleteStream } from '../store/slices/streamsSlice';
import SurfaceCard from '../components/layout/SurfaceCard';

const StreamDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { currentStream, loading, error } = useAppSelector((state) => state.streams);
  const { user } = useAppSelector((state) => state.auth);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoHeight, setVideoHeight] = useState<number | null>(null);
  const videoContainerRef = React.useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const ALLIANCE_RED_BG = 'rgba(237, 28, 36, 0.82)';
  const ALLIANCE_BLUE_BG = 'rgba(0, 102, 179, 0.82)';

  useEffect(() => {
    if (slug) {
      dispatch(fetchStream(slug));
    }
    return () => {
      dispatch(clearError());
    };
  }, [dispatch, slug]);

  // Measure video container height to match sidebar
  useEffect(() => {
    const updateHeight = () => {
      if (videoContainerRef.current) {
        const height = videoContainerRef.current.offsetHeight;
        setVideoHeight(height);
      }
    };
    
    updateHeight();
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, [currentStream]);

  const parseTimestamp = (timestamp: string): number => {
    const parts = (timestamp || '00:00:00').split(':').map(Number);
    return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  };

  const formatSeconds = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
  };

  const timeline = React.useMemo(() => {
    const list: Array<any> = [];
    if (!currentStream) return list;

    const addEvent = (desc: string, timeStr: string, matchNumber?: number, participants?: any[]) => {
      const seconds = parseTimestamp(timeStr || '00:00:00');
      list.push({ description: desc, time: timeStr, seconds, matchNumber, participants });
    };

    if (Array.isArray(currentStream.matches)) {
      currentStream.matches.forEach((m: any) => {
        // Use events from match data if available, otherwise generate from startTime
        if (Array.isArray(m.events) && m.events.length > 0) {
          // Use the events from the match data
          m.events.forEach((event: any) => {
            addEvent(event.description || 'Event', event.time || '00:00:00', m.matchNumber, m.participants || []);
          });
        } else {
          // Fallback: generate events from startTime if events array is not available
          const start = m.startTime || '00:00:00';
          const startSec = parseTimestamp(start);
          addEvent('Autonomous Start', start, m.matchNumber, m.participants || []);
          addEvent('Autonomous End', formatSeconds(startSec + 30), m.matchNumber, m.participants || []);
          addEvent('TeleOp Start', formatSeconds(startSec + 38), m.matchNumber, m.participants || []);
          addEvent('Round End', formatSeconds(startSec + 158), m.matchNumber, m.participants || []);
        }
      });
    }

    (currentStream.timestamps || []).forEach((t: any) => addEvent(t.description || t.title || 'Timestamp', t.time, undefined, t.teams || []));

    list.sort((a, b) => a.seconds - b.seconds);
    return list;
  }, [currentStream]);

  const rounds = React.useMemo(() => {
    if (!currentStream || !Array.isArray(currentStream.matches)) return [] as number[];
    const s = new Set<number>();
    currentStream.matches.forEach((m: any) => { if (m.matchNumber !== undefined) s.add(Number(m.matchNumber)); });
    return Array.from(s).sort((a, b) => a - b);
  }, [currentStream]);

  const [selectedRound, setSelectedRound] = React.useState<number | 'all'>('all');
  const [teamFilter, setTeamFilter] = React.useState<string>('');
  const [showMetadataJson, setShowMetadataJson] = React.useState(false);
  const [copySnackbarOpen, setCopySnackbarOpen] = React.useState(false);

  const teamRounds = React.useMemo(() => {
    if (!teamFilter.trim() || !currentStream || !Array.isArray(currentStream.matches)) return [];
    const teamNum = teamFilter.trim();
    return currentStream.matches
      .filter((m: any) => {
        const participants = m.participants || [];
        return participants.some((p: any) => String(p.number) === teamNum);
      })
      .map((m: any) => Number(m.matchNumber))
      .sort((a: number, b: number) => a - b);
  }, [currentStream, teamFilter]);

  const handleEventClick = (ev: any) => {
    if (videoRef.current) {
      videoRef.current.currentTime = ev.seconds;
    }
  };

  const selectedMatch = React.useMemo(() => {
    if (selectedRound === 'all') return null;
    if (!currentStream || !Array.isArray(currentStream.matches)) return null;
    return (currentStream.matches || []).find((m: any) => Number(m.matchNumber) === Number(selectedRound));
  }, [currentStream, selectedRound]);

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMMM dd, yyyy');
    } catch {
      return 'Invalid Date';
    }
  };

  // R2 public URL for video storage (bucket: streamcache)
  const R2_PUBLIC_URL = 'https://pub-f437ea8a81e146ad984d5e469fb35c40.r2.dev';
  
  // Backend URL for legacy local uploads
  const BACKEND_URL = (typeof window !== 'undefined' && 
    (window.location.hostname === 'stream.westwoodrobots.org' || 
     window.location.hostname === 'www.stream.westwoodrobots.org'))
    ? 'https://api-stream.westwoodrobots.org'
    : 'http://localhost:3001';

  /**
   * Get the video URL for the player.
   * 
  * R2 structure: videos/{slug}/{slug}.mp4
  * Example: https://pub-xxx.r2.dev/videos/code-name/code-name.mp4
   * 
   * Priority:
   * 1. If videoUrl is a full https:// URL (R2 or other), use it directly
   * 2. If we have a slug, construct R2 URL from slug
   * 3. If videoUrl is a local path (/uploads/...), use backend URL
   */
  const getVideoUrl = (): string | null => {
    const videoUrl = currentStream?.videoUrl;
    const streamSlug = currentStream?.slug;
    // Use uploadDate as cache buster - when you re-upload/update, the URL will change
    const uploadDate = currentStream?.uploadDate;
    const cacheBuster = uploadDate ? `?v=${new Date(uploadDate).getTime()}` : `?v=${Date.now()}`;
    
    console.log('[Video] Computing URL from:', { videoUrl, streamSlug });
    
    // Case 1: videoUrl is already a full URL (R2 uploaded or external)
    if (videoUrl && (videoUrl.startsWith('https://') || videoUrl.startsWith('http://'))) {
      // Fix localhost URLs to use current backend
      if (videoUrl.startsWith('http://localhost')) {
        const path = videoUrl.replace(/^http:\/\/localhost:\d+/, '');
        const url = `${BACKEND_URL}${path}${cacheBuster}`;
        console.log('[Video] Fixed localhost URL:', url);
        return url;
      }
      console.log('[Video] Using full URL:', videoUrl + cacheBuster);
      return videoUrl + cacheBuster;
    }
    
    // Case 2: We have a slug - construct R2 URL
    // R2 structure: videos/{slug}/{slug}.mp4
    if (streamSlug) {
      // Determine extension from videoUrl if available, default to .mp4
      let ext = 'mp4';
      if (videoUrl) {
        const cleanVideoUrl = videoUrl.split(/[?#]/)[0];
        const match = cleanVideoUrl.match(/\.([a-zA-Z0-9]+)$/);
        if (match) ext = match[1];
      }
      const url = `${R2_PUBLIC_URL}/videos/${streamSlug}/${streamSlug}.${ext}${cacheBuster}`;
      console.log('[Video] Constructed R2 URL from slug:', url);
      return url;
    }
    
    // Case 3: videoUrl is a relative path (legacy local upload)
    if (videoUrl) {
      if (videoUrl.startsWith('/')) {
        const url = `${BACKEND_URL}${videoUrl}${cacheBuster}`;
        console.log('[Video] Using backend URL:', url);
        return url;
      }
      // Just a filename
      const url = `${BACKEND_URL}/uploads/${videoUrl}${cacheBuster}`;
      console.log('[Video] Using backend uploads URL:', url);
      return url;
    }
    
    console.log('[Video] No video URL available');
    return null;
  };

  // Compute the video URL once
  const videoPlayerUrl = currentStream ? getVideoUrl() : null;

  // compute explicit ftcscout link from metadata fields (explicit only)
  const ftcLink: string | null = ((currentStream as any)?.eventInfo?.ftcScoutLink)
    || ((currentStream as any)?.ftcScoutLink)
    || ((currentStream as any)?.ftcscout)
    || ((currentStream as any)?.ftcscoutLink)
    || null;

  useEffect(() => {
    if (currentStream) {
      console.debug('[StreamDetail] Stream data:', {
        id: (currentStream as any).id,
        slug: (currentStream as any).slug,
        videoUrl: (currentStream as any).videoUrl,
        eventCode: (currentStream as any).eventCode,
        eventInfo: (currentStream as any).eventInfo,
        ftcLink
      });
      // Log the resolved URL that will be used
      console.debug('[StreamDetail] Video player URL:', videoPlayerUrl);
    }
  }, [currentStream, ftcLink, videoPlayerUrl]);

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ py: 2 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (error || !currentStream) {
    return (
      <Container maxWidth="xl" sx={{ py: 2 }}>
        <Alert severity="error" sx={{ mb: 3 }}>
          {error || 'Stream not found'}
        </Alert>
        <Button
          variant="contained"
          startIcon={<ArrowBack />}
          onClick={() => navigate('/')}
        >
          Back to Archive
        </Button>
      </Container>
    );
  }


  return (
  <Container maxWidth="xl" sx={{ py: 2 }}>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        {/* Container for buttons and title */}
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2, position: 'relative', minHeight: isMobile ? 'auto' : 56 }}>
          <Box sx={{ width: '100%', maxWidth: '1200px', position: 'relative' }}>
            {/* Buttons row - separate from title */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, width: '100%' }}>
              {/* Left column: Back button */}
              <Box sx={{ minWidth: { xs: 'auto', md: 180 }, display: 'flex', justifyContent: 'flex-start', flex: isMobile ? 1 : 'none' }}>
                <Button
                  variant="outlined"
                  startIcon={<ArrowBack />}
                  onClick={() => navigate('/')}
                  size={isMobile ? 'small' : 'medium'}
                >
                  {isMobile ? 'Back' : 'Back to Archive'}
                </Button>
              </Box>

              {/* Right column: FTC Scout button - aligned with sidebar right edge */}
              {ftcLink && (
                <Box sx={{ 
                  position: { xs: 'static', md: 'absolute' },
                  right: { xs: 'auto', md: 0 },
                  top: { xs: 'auto', md: 0 },
                  display: 'flex',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  flex: isMobile ? 1 : 'none',
                  minWidth: { xs: 'auto', md: 180 }
                }}>
                  <Button
                    size={isMobile ? 'small' : 'medium'}
                    variant="contained"
                    component="a"
                    href={ftcLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    startIcon={<LaunchIcon />}
                  >
                    {isMobile ? 'FTC Scout' : 'View on ftcscout.org'}
                  </Button>
                </Box>
              )}
            </Box>

            {/* Title - separate component, absolutely centered on larger screens, normal flow on mobile */}
            <Box sx={{ 
              position: isMobile ? 'static' : 'absolute',
              left: isMobile ? 'auto' : '50%',
              top: isMobile ? 'auto' : '50%',
              transform: isMobile ? 'none' : 'translate(-50%, -50%)',
              width: isMobile ? '100%' : 'auto',
              maxWidth: isMobile ? '100%' : 'calc(100% - 360px)',
              display: 'flex', 
              justifyContent: 'center', 
              alignItems: 'center', 
              textAlign: 'center', 
              px: 2,
              mt: isMobile ? 2 : 0,
              zIndex: 1,
              pointerEvents: 'none' // Allow clicks to pass through to buttons
            }}>
              <Typography 
                variant={isMobile ? 'h5' : 'h4'} 
                component="h1" 
                sx={{ 
                  overflow: 'hidden', 
                  textOverflow: 'ellipsis', 
                  whiteSpace: 'normal',
                  wordBreak: 'break-word',
                  pointerEvents: 'auto' // Re-enable pointer events for the text itself
                }}
              >
                {currentStream.description || currentStream.eventCode}
              </Typography>
            </Box>
          </Box>
        </Box>
        
        
        {/* Season - Venue - Date directly under title */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, justifyContent: 'center' }}>
          <Chip label={currentStream.season} variant="filled" />
          <Typography variant="body2" color="text.secondary">
            {`${currentStream.eventCode} • ${currentStream.venue} • ${formatDate(currentStream.date)}`}
          </Typography>
        </Box>

      </Box>

      {user?.role === 'admin' && (
        <Box sx={{ mb: 2.2, display: 'flex', justifyContent: 'center' }}>
          <SurfaceCard sx={{ px: 1.2, py: 1, borderRadius: 'var(--radius-sm)', width: '100%', maxWidth: '780px' }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Button variant="outlined" size="small" onClick={() => setShowMetadataJson((p) => !p)}>
                {showMetadataJson ? 'Hide Metadata JSON' : 'Show Metadata JSON'}
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<ContentCopyIcon />}
                onClick={async () => {
                  try {
                    const json = JSON.stringify(currentStream, null, 2);
                    await navigator.clipboard.writeText(json);
                    setCopySnackbarOpen(true);
                  } catch (err) {
                    window.prompt('Copy the metadata JSON below (Ctrl+C/Cmd+C)', JSON.stringify(currentStream, null, 2));
                  }
                }}
              >
                Copy JSON
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<DownloadIcon />}
                onClick={() => {
                  const blob = new Blob([JSON.stringify(currentStream, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentStream.eventCode || currentStream.id || 'stream'}.metadata.json`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                }}
              >
                Download JSON
              </Button>
              <Button
                variant="contained"
                color="error"
                size="small"
                startIcon={<Delete />}
                onClick={async () => {
                  if (window.confirm('Are you sure you want to delete this stream? This action cannot be undone.')) {
                    const result = await dispatch(deleteStream(slug!));
                    if (deleteStream.fulfilled.match(result)) {
                      navigate('/');
                    }
                  }
                }}
              >
                Delete Stream
              </Button>
            </Box>

            <Collapse in={showMetadataJson} sx={{ mt: 1.2 }}>
              <Paper sx={{ p: 2, backgroundColor: 'common.black', color: 'common.white', whiteSpace: 'pre-wrap', fontFamily: 'monospace', borderRadius: 'var(--radius-sm)' }}>
                <code>{JSON.stringify(currentStream, null, 2)}</code>
              </Paper>
            </Collapse>
          </SurfaceCard>
          <Snackbar open={copySnackbarOpen} autoHideDuration={2500} onClose={() => setCopySnackbarOpen(false)} message="Metadata copied to clipboard" />
        </Box>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'center' }}>
        <Grid container spacing={3} sx={{ maxWidth: '1200px' }}>
          {/* Video and sidebar row */}
          <Grid item xs={12} md={8}>
          <SurfaceCard sx={{ overflow: 'hidden' }} ref={videoContainerRef}>
            <Box sx={{ position: 'relative', paddingTop: '56.25%' }}>
              {videoPlayerUrl ? (
                <video
                  ref={videoRef}
                  src={videoPlayerUrl}
                  style={{ 
                    position: 'absolute', 
                    top: 0, 
                    left: 0, 
                    width: '100%', 
                    height: '100%',
                    backgroundColor: 'rgba(3, 4, 9, 0.95)'
                  }}
                  controls
                  onTimeUpdate={(e) => setCurrentTime((e.target as HTMLVideoElement).currentTime)}
                  onError={(e) => console.error('[Video] Playback error:', e, 'URL:', videoPlayerUrl)}
                />
              ) : (
                <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography variant="body1" color="text.secondary">Video not available</Typography>
                </Box>
              )}
            </Box>
          </SurfaceCard>
        </Grid>

        <Grid item xs={12} md={4}>
          <SurfaceCard sx={{ 
            display: 'flex', 
            flexDirection: 'column', 
            height: videoHeight ? `${videoHeight}px` : { xs: 'auto', md: 'auto' }, 
            overflow: 'hidden',
            borderRadius: 'var(--radius-sm)',
          }}>
            <CardContent sx={{ 
              flex: 1, 
              display: 'flex', 
              flexDirection: 'column', 
              minHeight: 0,
              overflow: 'auto',
              pb: 3,
              '&::-webkit-scrollbar': {
                width: '6px',
              },
              '&::-webkit-scrollbar-track': {
                background: 'transparent',
              },
              '&::-webkit-scrollbar-thumb': {
                background: 'rgba(255, 255, 255, 0.15)',
                borderRadius: 'var(--radius-sm)',
              },
              '&::-webkit-scrollbar-thumb:hover': {
                background: 'rgba(255, 255, 255, 0.25)',
              },
              '&::-webkit-scrollbar-button': {
                display: 'none',
              },
            }}>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 2, justifyContent: 'space-between' }}>
                <Typography variant="h6" sx={{ flex: 1 }}>
                        Round Alliances
                      </Typography>
                <FormControl size="small" sx={{ minWidth: 140 }}>
                  <InputLabel id="round-select-label">Round</InputLabel>
                  <Select
                    labelId="round-select-label"
                    label="Round"
                    value={selectedRound as any}
                    onChange={(e) => {
                      const v = (e.target as any).value;
                      setSelectedRound(v === 'all' ? 'all' : Number(v));
                    }}
                    MenuProps={{ PaperProps: { sx: { borderRadius: 'var(--radius-sm)' } } }}
                  >
                    <MenuItem value="all">All</MenuItem>
                    {rounds.map((r) => (
                      <MenuItem key={r} value={r}>{`Round ${r}`}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>

              <Box sx={{ mb: 2 }}>
                <TextField
                  size="small"
                  fullWidth
                  label="Find Team's Rounds"
                  placeholder="Enter team #"
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                />
                {teamFilter.trim() && (
                  <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {teamRounds.length > 0 ? (
                      teamRounds.map((r) => (
                        <Chip
                          key={r}
                          label={`R${r}`}
                          size="small"
                          onClick={() => setSelectedRound(r)}
                          sx={{
                            cursor: 'pointer',
                            bgcolor: selectedRound === r ? 'primary.main' : 'rgba(255,255,255,0.1)',
                            '&:hover': { bgcolor: selectedRound === r ? 'primary.dark' : 'rgba(255,255,255,0.2)' }
                          }}
                        />
                      ))
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        Team not found in any round
                      </Typography>
                    )}
                  </Box>
                )}
              </Box>

              {!currentStream || !Array.isArray(currentStream.matches) || currentStream.matches.length === 0 ? (
                <Typography variant="body2" color="text.secondary">No round timelines available</Typography>
              ) : selectedRound === 'all' ? (
                <Typography variant="body2" color="text.secondary">Select a round to view teams on the right, input a team number to view all of their respective rounds, or leave "All" to see timestamps for all rounds.</Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                  {selectedMatch ? (
                    <>
                      {(() => {
                        const match = selectedMatch as any;
                        const participants = (match.participants || []) as any[];

                        const teamsByAlliance: Record<string, any[]> = { red: [], blue: [] };
                        participants.forEach((p) => {
                          if (p.alliance === 'red') teamsByAlliance.red.push(p);
                          if (p.alliance === 'blue') teamsByAlliance.blue.push(p);
                        });

                        // Determine winner from match.winner or by comparing scores
                        const redScore = Number(match.scores?.red || 0);
                        const blueScore = Number(match.scores?.blue || 0);
                        let winnerText = '';
                        let winnerColor = 'rgba(255,255,255,0.12)';
                        if (match.winner) {
                          if (match.winner === 'red') {
                            winnerText = 'Red Wins';
                            winnerColor = ALLIANCE_RED_BG;
                          } else if (match.winner === 'blue') {
                            winnerText = 'Blue Wins';
                            winnerColor = ALLIANCE_BLUE_BG;
                          } else if (match.winner === 'tie') {
                            winnerText = 'Tie';
                            winnerColor = 'rgba(255,255,255,0.2)';
                          }
                        } else if (redScore > blueScore) {
                          winnerText = 'Red Wins';
                          winnerColor = ALLIANCE_RED_BG;
                        } else if (blueScore > redScore) {
                          winnerText = 'Blue Wins';
                          winnerColor = ALLIANCE_BLUE_BG;
                        } else if (redScore === blueScore && redScore > 0) {
                          winnerText = 'Tie';
                          winnerColor = 'rgba(255,255,255,0.2)';
                        }

                        return (
                          <>
                            <Typography variant="subtitle2" sx={{ mb: 1, color: '#ED1C24' }}>
                              Red Alliance {typeof selectedMatch?.scores?.red === 'number' ? `(${selectedMatch.scores.red})` : ''}
                            </Typography>
                            <List dense>
                              {teamsByAlliance.red.map((p: any) => {
                                const ftcScoutUrl = `https://ftcscout.org/teams/${p.number}`;
                                return (
                                  <ListItem 
                                    key={`r-${p.number}`} 
                                    sx={{ 
                                      mb: 1, 
                                      borderRadius: 'var(--radius-sm)', 
                                      backgroundColor: ALLIANCE_RED_BG,
                                      color: '#fff',
                                      position: 'relative',
                                      '&:hover .ftcscout-link': {
                                        opacity: 1
                                      }
                                    }}
                                  >
                                    <ListItemText 
                                      primary={`${p.number}${p.name ? ' • ' + p.name : ''}`}
                                      primaryTypographyProps={{
                                        sx: {
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                          pr: 5
                                        }
                                      }}
                                    />
                                    <IconButton
                                      className="ftcscout-link"
                                      component="a"
                                      href={ftcScoutUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      size="small"
                                      sx={{
                                        position: 'absolute',
                                        right: 4,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        opacity: { xs: 1, sm: 0 }, // Always visible on mobile, hidden on desktop until hover
                                        transition: 'opacity 0.2s',
                                        color: '#fff',
                                        '&:hover': {
                                          backgroundColor: 'rgba(255, 255, 255, 0.2)'
                                        }
                                      }}
                                    >
                                      <OpenInNewIcon fontSize="small" />
                                    </IconButton>
                                  </ListItem>
                                );
                              })}
                            </List>

                            <Typography variant="subtitle2" sx={{ mb: 1, mt: 2, color: '#0066B3' }}>
                              Blue Alliance {typeof selectedMatch?.scores?.blue === 'number' ? `(${selectedMatch.scores.blue})` : ''}
                            </Typography>
                            <List dense>
                              {teamsByAlliance.blue.map((p: any) => {
                                const ftcScoutUrl = `https://ftcscout.org/teams/${p.number}`;
                                return (
                                  <ListItem 
                                    key={`b-${p.number}`} 
                                    sx={{ 
                                      mb: 1, 
                                      borderRadius: 'var(--radius-sm)', 
                                      backgroundColor: ALLIANCE_BLUE_BG,
                                      color: '#fff',
                                      position: 'relative',
                                      '&:hover .ftcscout-link': {
                                        opacity: 1
                                      }
                                    }}
                                  >
                                    <ListItemText 
                                      primary={`${p.number}${p.name ? ' • ' + p.name : ''}`}
                                      primaryTypographyProps={{
                                        sx: {
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                          pr: 5
                                        }
                                      }}
                                    />
                                    <IconButton
                                      className="ftcscout-link"
                                      component="a"
                                      href={ftcScoutUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      size="small"
                                      sx={{
                                        position: 'absolute',
                                        right: 4,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        opacity: { xs: 1, sm: 0 }, // Always visible on mobile, hidden on desktop until hover
                                        transition: 'opacity 0.2s',
                                        color: '#fff',
                                        '&:hover': {
                                          backgroundColor: 'rgba(255, 255, 255, 0.2)'
                                        }
                                      }}
                                    >
                                      <OpenInNewIcon fontSize="small" />
                                    </IconButton>
                                  </ListItem>
                                );
                              })}
                            </List>

                            {winnerText && (
                              <Box sx={{ pt: 2, p: 1.5, mb: -1, borderRadius: 'var(--radius-sm)', backgroundColor: winnerColor, textAlign: 'center' }}>
                                <Typography variant="h6" sx={{ fontWeight: 600, color: '#fff' }}>
                                  {winnerText}
                                </Typography>
                              </Box>
                            )}
                            <Box sx={{ minHeight: '0px' }} />
                          </>
                        );
                      })()}
                    </>
                  ) : (
                    <Typography variant="body2">No teams found for selected round</Typography>
                  )}
                </Box>
              )}
            </CardContent>
          </SurfaceCard>
          </Grid>
        </Grid>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
        <SurfaceCard sx={{ p: 3, width: '100%', maxWidth: '1200px' }}>
          <Typography variant="h6" gutterBottom align="center">
            <Schedule sx={{ mr: 1, verticalAlign: 'middle' }} />
            {selectedRound === 'all' ? 'Event Timeline' : 'Round Timeline'}
          </Typography>
          <List dense>
            {timeline
              .filter((timestamp) => selectedRound === 'all' || timestamp.matchNumber === selectedRound)
              .map((timestamp, index) => (
                <ListItem key={index} disablePadding>
                  <ListItemButton
                    onClick={() => handleEventClick(timestamp)}
                    sx={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <ListItemText
                      primary={timestamp.description + (timestamp.matchNumber ? ` (Round ${timestamp.matchNumber})` : '')}
                      secondary={timestamp.time}
                    />
                    <PlayArrow color="primary" />
                  </ListItemButton>
                </ListItem>
              ))}
          </List>
        </SurfaceCard>
      </Box>
    </Container>
  );
};

export default StreamDetailPage;
