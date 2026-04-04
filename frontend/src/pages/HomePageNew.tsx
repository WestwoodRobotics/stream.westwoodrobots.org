import React, { useEffect, useState } from 'react';
import {
  Container,
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  Button,
  Pagination,
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Collapse,
  IconButton,
  useTheme,
  useMediaQuery,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  PlayArrow as PlayIcon,
  FilterList as FilterIcon,
  Search as SearchIcon,
  Sort as SortIcon,
  Info as InfoIcon,
  Close as CloseIcon,
  Favorite as FavoriteIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { useAppSelector, useAppDispatch } from '../hooks/redux';
import { fetchStreams } from '../store/slices/streamsSlice';
import { fetchFilterOptions, setFilters, clearFilters } from '../store/slices/filtersSlice';
import ReactMarkdown from 'react-markdown';
import creditsMarkdown from '../credits.md?raw';
import SurfaceCard from '../components/layout/SurfaceCard';



const HomePageNew: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { streams, pagination, loading, error } = useAppSelector((state) => state.streams as any);
  const { options, currentFilters } = useAppSelector((state) => state.filters as any);
  const [showFilters, setShowFilters] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const hasActiveFilters = Boolean(currentFilters?.season || currentFilters?.team || currentFilters?.eventCode || currentFilters?.description);

  const [localFilters, setLocalFilters] = useState({
    season: currentFilters?.season || '',
    team: currentFilters?.team || '',
    eventCode: currentFilters?.eventCode || '',
    description: currentFilters?.description || '',
  });

  useEffect(() => {
    dispatch(fetchStreams(currentFilters));
    if (!options) dispatch(fetchFilterOptions());
    setLocalFilters({
      season: currentFilters?.season || '',
      team: currentFilters?.team || '',
      eventCode: currentFilters?.eventCode || '',
      description: currentFilters?.description || '',
    });
  }, [dispatch, currentFilters, options]);

  const handleStreamClick = (stream: any) => navigate(`/stream/${stream.slug || stream.id}`);

  const handlePageChange = (_: unknown, page: number) => {
    dispatch(setFilters({ page }));
    dispatch(fetchStreams({ ...currentFilters, page }));
  };

  const handleLocalChange = (key: string, value: string) => setLocalFilters((s) => ({ ...s, [key]: value }));

  const applyFilters = () => {
    const payload = { ...localFilters, page: 1 } as any;
    dispatch(setFilters(payload));
    dispatch(fetchStreams(payload));
  };

  const handleSortChange = (sortBy: 'date' | 'points') => {
    const sortDir = currentFilters?.sortBy === sortBy && currentFilters?.sortDir === 'desc' ? 'asc' : 'desc';
    dispatch(setFilters({ sortBy, sortDir, page: 1 }));
    dispatch(fetchStreams({ ...currentFilters, sortBy, sortDir, page: 1 }));
  };

  const handleClearFilters = () => {
    dispatch(clearFilters());
    dispatch(fetchStreams({ sortBy: 'date', sortDir: 'desc', page: 1, limit: 20 }));
  };

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMM dd, yyyy');
    } catch {
      return 'Invalid Date';
    }
  };

  const backendBase = ((import.meta as any).env?.VITE_API_URL as string) || 
    (typeof window !== 'undefined' && (window.location.hostname === 'stream.westwoodrobots.org' || window.location.hostname === 'www.stream.westwoodrobots.org')
      ? 'https://api-stream.westwoodrobots.org'
      : 'http://localhost:3001');
  const resolveAssetUrl = (url?: string) => {
    if (!url) return url;
    // Fix localhost URLs - convert to relative path first
    if (url.startsWith('http://localhost')) {
      url = url.replace(/^http:\/\/localhost:\d+/, '');
    }
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('/')) return `${backendBase}${url}`;
    return `${backendBase}/${url}`;
  };

  // Process markdown to replace heart emoji with icon and handle copyright markers
  const processedMarkdown = React.useMemo(() => {
    let processed = creditsMarkdown;
    // Replace heart emoji with placeholder
    processed = processed.replace(/❤️/g, '{{HEART_ICON}}');
    // Replace <br> tags with placeholder
    processed = processed.replace(/<br\s*\/?>/gi, '{{LINE_BREAK}}');
    return processed;
  }, [creditsMarkdown]);

  if (loading && (streams?.length ?? 0) === 0) {
    return (
      <Container maxWidth="xl" sx={{ pt: 0, pb: 4, px: { xs: 1, sm: 1.5, md: 2 } }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ pt: 0, pb: 3.2, px: { xs: 1, sm: 1.5, md: 2 } }}>
      <SurfaceCard
        sx={{
          mb: 2,
          p: { xs: 1.15, md: 1.25 },
          borderRadius: 'var(--radius-lg)',
          background: 'rgba(255, 255, 255, 0.03)',
          backgroundImage: 'none',
          backdropFilter: 'blur(14px)',
        }}
      >
        {(!isDesktop || hasActiveFilters) && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.85, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {!isDesktop && (
              <Button variant="outlined" startIcon={<FilterIcon />} onClick={() => setShowFilters(!showFilters)}>
                Filters
              </Button>
            )}
            {hasActiveFilters && (
              <Button variant="text" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            )}
          </Box>
        )}

        <Collapse in={isDesktop || showFilters}>
          <Box sx={{
            display: 'flex',
            gap: 1,
            alignItems: 'center',
            width: '100%',
            flexWrap: { xs: 'wrap', md: 'nowrap' },
          }}>
                <FormControl size="small" sx={{ flex: { xs: '1 1 100%', md: '0 0 210px' }, width: { xs: '100%', md: 'auto' } }}>
                  <InputLabel>Season</InputLabel>
                  <Select value={localFilters.season || ''} onChange={(e: any) => handleLocalChange('season', e.target.value)} label="Season" MenuProps={{ PaperProps: { sx: { borderRadius: 'var(--radius-sm)' } } }}>
                    <MenuItem value="">All Seasons</MenuItem>
                    {options?.seasons?.map((season: string) => (
                      <MenuItem key={season} value={season}>
                        {season}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <TextField fullWidth size="small" label="Team Number" value={localFilters.team || ''} onChange={(e) => handleLocalChange('team', e.target.value)} placeholder="e.g., 1234" sx={{ flex: { xs: '1 1 100%', md: 1 }, width: { xs: '100%', md: 'auto' } }} />

                <TextField fullWidth size="small" label="Event Code" value={localFilters.eventCode || ''} onChange={(e) => handleLocalChange('eventCode', e.target.value)} placeholder="e.g., USTXCREM1" sx={{ flex: { xs: '1 1 100%', md: 1 }, width: { xs: '100%', md: 'auto' } }} />

                <TextField fullWidth size="small" label="Event Name" value={localFilters.description || ''} onChange={(e) => handleLocalChange('description', e.target.value)} placeholder="e.g., State Championship" sx={{ flex: { xs: '1 1 100%', md: 1.2 }, width: { xs: '100%', md: 'auto' } }} />

                <Button
                  title={`Sort by ${currentFilters?.sortBy === 'points' ? 'Points' : 'Date'} (${currentFilters?.sortDir === 'desc' ? 'desc' : 'asc'})`}
                  onClick={() => handleSortChange(currentFilters?.sortBy || 'date')}
                  variant="outlined"
                  startIcon={isMobile ? <SortIcon /> : undefined}
                  sx={{
                    width: { xs: '100%', sm: 42 },
                    height: { xs: 40, sm: 40 },
                    minWidth: { xs: '100%', sm: 42 },
                    flexShrink: 0,
                  }}
                >
                  {isMobile ? `Sort: ${currentFilters?.sortBy === 'points' ? 'Points' : 'Date'} ${currentFilters?.sortDir === 'desc' ? '↓' : '↑'}` : <SortIcon />}
                </Button>

                <Button
                  onClick={applyFilters}
                  variant="contained"
                  startIcon={isMobile ? <SearchIcon /> : undefined}
                  sx={{ 
                    width: { xs: '100%', sm: 40 },
                    height: { xs: 40, sm: 40 },
                    minWidth: { xs: '100%', sm: 40 },
                    padding: { xs: '6px 16px', sm: 0 },
                    flexShrink: 0,
                    background: 'linear-gradient(135deg, #0066B3 0%, #1A86D9 100%)',
                    boxShadow: '0 8px 18px rgba(0, 102, 179, 0.28)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #00579a 0%, #1478ca 100%)',
                      boxShadow: '0 10px 22px rgba(0, 102, 179, 0.36)',
                    },
                    '&:focus-visible': {
                      boxShadow: '0 0 0 3px rgba(0, 102, 179, 0.32)',
                    },
                  }}
                >
                  {isMobile ? 'Search' : <SearchIcon />}
                </Button>
          </Box>
        </Collapse>
      </SurfaceCard>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {streams?.length === 0 && !loading ? ( // gonna change the body text once i finish ts 
        <Box textAlign="center" py={8}>
          <Typography variant="h6" color="text.secondary">
            No streams found
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Try changing your filters
          </Typography>
        </Box>
      ) : (
        <>
          <Box sx={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
            <Grid container spacing={2} sx={{ maxWidth: '1600px', justifyContent: 'center' }}>
              {streams?.map((stream: any) => (
                <Grid item xs={12} sm={6} md={4} lg={3} xl={2.4} key={stream.id}>
                  <Card
                    sx={{
                      cursor: 'pointer',
                      transition: 'transform 0.2s, box-shadow 0.2s',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      background: 'linear-gradient(180deg, rgba(13,17,30,0.98) 0%, rgba(8,11,20,0.98) 100%)',
                      overflow: 'hidden',
                      '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 16px 30px rgba(0,0,0,0.35)' }
                    }}
                    onClick={() => handleStreamClick(stream)}
                  >
                    <Box sx={{ position: 'relative', width: '100%', '&::before': { content: '""', display: 'block', paddingTop: '56.25%' } }}>
                      {stream.thumbnailUrl ? (
                        <Box component="img" src={resolveAssetUrl(stream.thumbnailUrl)} alt={stream.description || 'Stream thumbnail'} sx={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', backgroundColor: 'grey.100', display: 'block' }} onError={(e) => { const target = e.target as HTMLElement; if (target) target.style.display = 'none'; }} />
                      ) : (
                        <Box sx={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'grey.100' }}>
                          <PlayIcon sx={{ fontSize: 48, color: 'primary.main' }} />
                        </Box>
                      )}
                    </Box>

                    <CardContent sx={{ p: 2, borderTop: '1px solid rgba(255,255,255,0.08)', background: 'rgba(6,9,16,0.95)' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.15, flexWrap: 'wrap' }}>
                        <Typography variant="subtitle2" sx={{ color: 'primary.main', fontWeight: 700, letterSpacing: '0.01em' }}>
                          {stream.eventCode}
                        </Typography>
                        <Typography variant="subtitle2" color="text.secondary">
                          {formatDate(stream.date)}
                        </Typography>
                      </Box>

                      <Typography
                        variant="h5"
                        component="h2"
                        sx={{
                          mb: 0.7,
                          fontWeight: 600,
                          lineHeight: 1.2,
                          whiteSpace: 'normal',
                          overflowWrap: 'break-word',
                          wordBreak: 'break-word',
                        }}
                      >
                        {stream.description}
                      </Typography>

                      <Typography variant="body1" color="text.secondary" sx={{ mb: 0.15 }}>
                        {stream.venue}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ opacity: 0.8 }}>
                        {stream.season}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>

            {pagination && pagination.pages > 1 && (
              <Box display="flex" justifyContent="center" mt={3}>
                <Pagination count={pagination.pages} page={pagination.page} onChange={handlePageChange} color="primary" size="large" />
              </Box>
            )}

            {loading && (streams?.length ?? 0) > 0 && (
              <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)'), zIndex: 10 }}>
                <CircularProgress />
              </Box>
            )}
          </Box>
        </>
      )}

      
      <Box
        sx={{
          position: 'fixed',
          bottom: 16,
          right: 16,
          zIndex: 1000,
          display: { xs: 'none', sm: 'flex' },
          alignItems: 'center',
          justifyContent: 'center',
          width: 44,
          height: 44,
        }}
      >
        <IconButton
          onClick={() => setCreditsOpen(true)}
          sx={{
            bgcolor: 'rgba(0, 0, 0, 0.5)',
            color: 'white',
            '&:hover': {
              bgcolor: 'rgba(0, 0, 0, 0.7)',
            },
          }}
          size="small"
        >
          <InfoIcon />
        </IconButton>
      </Box>

      {/* Credits Dialog */}
      <Dialog
        open={creditsOpen}
        onClose={() => setCreditsOpen(false)}
        maxWidth="lg"
        fullWidth
        PaperProps={{
          sx: {
            backgroundColor: 'rgba(9, 12, 22, 0.9)',
            backdropFilter: 'blur(14px)',
            width: { xs: '95%', md: '80%', lg: '70%' },
            maxWidth: { lg: '900px' },
          },
        }}
      >
        
        <DialogContent>
          <Box
            sx={{
              py: 0,
              pt: -3,
              '& a': {
                color: 'primary.light',
                textDecoration: 'none',
                '&:hover': {
                  textDecoration: 'underline',
                },
              },
              '& h1, & h2, & h3': {
                mt: 2,
                mb: 1,
              },
              '& p': {
                mb: 1,
              },
              '& ul': {
                pl: 2,
              },
              '& small': {
                display: 'block',
                fontSize: '0.75rem',
                color: 'rgba(255, 255, 255, 0.6)',
                mt: 2,
                lineHeight: 1.5,
              },
            }}
          >
            <ReactMarkdown
              components={{
                // Replace heart placeholder with Favorite icon and handle copyright text
                p: ({ children, ...props }: any) => {
                  // Check if this paragraph contains copyright markers
                  const childrenStr = React.Children.toArray(children).join('');
                  const isCopyright = childrenStr.includes('{{COPYRIGHT_START}}') || childrenStr.includes('{{COPYRIGHT_END}}');
                  
                  const processNode = (node: any): any => {
                    if (typeof node === 'string') {
                      // Remove copyright markers from displayed text
                      let text = node.replace(/\{\{COPYRIGHT_START\}\}/g, '').replace(/\{\{COPYRIGHT_END\}\}/g, '');
                      
                      // Handle both line breaks and heart icons
                      const hasLineBreak = text.includes('{{LINE_BREAK}}');
                      const hasHeartIcon = text.includes('{{HEART_ICON}}');
                      
                      if (hasLineBreak || hasHeartIcon) {
                        // Split by line break first, then process each part for heart icons
                        const lineBreakParts = text.split('{{LINE_BREAK}}');
                        return lineBreakParts.map((linePart, lineIdx) => {
                          const heartParts = linePart.split('{{HEART_ICON}}');
                          const processedHeartParts = heartParts.map((part, heartIdx) => (
                            <React.Fragment key={`heart-${heartIdx}`}>
                              {part}
                              {heartIdx < heartParts.length - 1 && (
                                <FavoriteIcon
                                  sx={{
                                    fontSize: '0.9em',
                                    color: 'primary.light',
                                    verticalAlign: 'middle',
                                    mx: 0,
                                    display: 'inline-block',
                                  }}
                                />
                              )}
                            </React.Fragment>
                          ));
                          
                          return (
                            <React.Fragment key={`line-${lineIdx}`}>
                              {processedHeartParts}
                              {lineIdx < lineBreakParts.length - 1 && <br />}
                            </React.Fragment>
                          );
                        });
                      }
                      return text;
                    }
                    if (Array.isArray(node)) {
                      return node.map((child, i) => (
                        <React.Fragment key={i}>{processNode(child)}</React.Fragment>
                      ));
                    }
                    if (React.isValidElement(node) && (node as any).props?.children) {
                      return React.cloneElement(node as React.ReactElement<any>, {
                        ...(node as any).props,
                        children: processNode((node as any).props.children),
                      } as any);
                    }
                    return node;
                  };
                  
                  if (isCopyright) {
                    return (
                      <p 
                        {...props} 
                        style={{ 
                          fontSize: '0.75rem', 
                          color: 'rgba(255, 255, 255, 0.5)',
                          lineHeight: 1.5,
                          marginTop: '1rem',
                          textAlign: 'center'
                        }}
                      >
                        {processNode(children)}
                      </p>
                    );
                  }
                  
                  return <p {...props}>{processNode(children)}</p>;
                },
                li: ({ children, ...props }: any) => {
                  const processNode = (node: any): any => {
                    if (typeof node === 'string') {
                      if (node.includes('{{HEART_ICON}}')) {
                        const parts = node.split('{{HEART_ICON}}');
                        return parts.map((part, i) => (
                          <React.Fragment key={i}>
                            {part}
                            {i < parts.length - 1 && (
                              <FavoriteIcon
                                sx={{
                                  fontSize: '0.9em',
                                  color: 'primary.main',
                                  verticalAlign: 'middle',
                                  mx: 0.5,
                                  display: 'inline-block',
                                }}
                              />
                            )}
                          </React.Fragment>
                        ));
                      }
                      return node;
                    }
                    if (Array.isArray(node)) {
                      return node.map((child, i) => (
                        <React.Fragment key={i}>{processNode(child)}</React.Fragment>
                      ));
                    }
                    if (React.isValidElement(node) && (node as any).props?.children) {
                      return React.cloneElement(node as React.ReactElement<any>, {
                        ...(node as any).props,
                        children: processNode((node as any).props.children),
                      } as any);
                    }
                    return node;
                  };
                  return <li {...props}>{processNode(children)}</li>;
                },
              }}
            >
              {processedMarkdown}
            </ReactMarkdown>
          </Box>
        </DialogContent>
      </Dialog>
    </Container>
  );
};

export default HomePageNew;
