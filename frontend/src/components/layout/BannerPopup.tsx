import React, { useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  Box,
  Typography,
  Button,
  IconButton,
  Chip,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Close as CloseIcon,
  PlayArrow as PlayIcon,
  Launch as LaunchIcon,
  EmojiEvents as RankingsIcon,
  Event as EventIcon,
  Code as CodeIcon,
  LiveTv as LiveIcon,
} from '@mui/icons-material';
import { useLocation } from 'react-router-dom';
import { useAppSelector, useAppDispatch } from '../../hooks/redux';
import { dismissBanner, clearDismissed, isBannerVisible, extractYouTubeId, getYouTubeThumbnail } from '../../store/slices/bannerSlice';

const BannerPopup: React.FC = () => {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const { banners, dismissedIds } = useAppSelector((state) => state.banner) as any;

  // Clear dismissed banners when navigating to homepage (so popup shows again)
  useEffect(() => {
    if (location.pathname === '/') {
      dispatch(clearDismissed());
    }
  }, [location.pathname, dispatch]);

  // Find the first visible banner that hasn't been dismissed
  const visibleBanner = banners.find(
    (b: any) => isBannerVisible(b) && !dismissedIds.includes(b.id)
  );

  if (!visibleBanner) return null;

  const youtubeId = extractYouTubeId(visibleBanner.youtubeUrl);
  const thumbnailUrl = youtubeId ? getYouTubeThumbnail(youtubeId) : null;
  const youtubeWatchUrl = youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : visibleBanner.youtubeUrl;
  
  // Build FTC Events rankings URL if we have the events link
  const rankingsUrl = visibleBanner.ftcEventsUrl 
    ? visibleBanner.ftcEventsUrl.replace(/\/?$/, '/rankings')
    : null;

  // Extract event code from FTC Events URL (e.g., /2025/USTXHOU2 -> USTXHOU2)
  const extractEventCode = (url: string): string | null => {
    if (!url) return null;
    const match = url.match(/\/(\d{4})\/([A-Z0-9]+)/i);
    return match ? match[2] : null;
  };
  
  const eventCode = extractEventCode(visibleBanner.ftcEventsUrl);

  const handleClose = () => {
    dispatch(dismissBanner(visibleBanner.id));
  };

  const formatEventDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  // Check if event is today
  const isToday = () => {
    const today = new Date();
    const eventDate = new Date(visibleBanner.eventDate);
    return today.toDateString() === eventDate.toDateString();
  };

  return (
    <Dialog
      open={true}
      onClose={handleClose}
      fullScreen
      PaperProps={{
        sx: {
          bgcolor: '#080b16',
          backgroundImage: 'none',
          overflow: 'auto',
          m: 0,
          maxHeight: '100%',
          borderRadius: 0,
        },
      }}
    >
      {/* Header with close button */}
      <Box 
        sx={{ 
          position: 'sticky',
          top: 0,
          zIndex: 10,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          p: 2,
          bgcolor: 'rgba(8,11,22,0.82)',
          backdropFilter: 'blur(8px)',
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <LiveIcon color="error" />
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            {isToday() ? 'Live Now!' : 'Upcoming Event'}
          </Typography>
          {isToday() && (
            <Chip 
              label="TODAY" 
              color="error" 
              size="small" 
              sx={{ fontWeight: 700, animation: 'pulse 2s infinite' }}
            />
          )}
        </Box>
        <IconButton onClick={handleClose} size="large">
          <CloseIcon />
        </IconButton>
      </Box>

      <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column' }}>
        {/* YouTube Thumbnail */}
        {thumbnailUrl && (
          <Box
            component="a"
            href={youtubeWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            sx={{
              display: 'block',
              position: 'relative',
              width: '100%',
              paddingTop: isMobile ? '56.25%' : '45%',
              bgcolor: 'rgba(4, 5, 10, 0.95)',
              cursor: 'pointer',
              flexShrink: 0,
              '&:hover .play-overlay': {
                bgcolor: 'rgba(0,0,0,0.3)',
              },
            }}
          >
            <Box
              component="img"
              src={thumbnailUrl}
              alt={visibleBanner.title}
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
              onError={(e: any) => {
                e.target.src = `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
              }}
            />
            <Box
              className="play-overlay"
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'rgba(0,0,0,0.2)',
                transition: 'background-color 0.2s',
              }}
            >
              <Box
                sx={{
                  width: { xs: 60, sm: 80 },
                  height: { xs: 60, sm: 80 },
                  borderRadius: '50%',
                  bgcolor: 'rgba(203,86,39,0.9)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 20px rgba(203,86,39,0.45)',
                }}
              >
                <PlayIcon sx={{ fontSize: { xs: 36, sm: 48 }, color: 'white', ml: 0.5 }} />
              </Box>
            </Box>
          </Box>
        )}

        {/* Content */}
        <Box sx={{ p: { xs: 2, sm: 3 }, flexGrow: 1 }}>
          {/* Title */}
          <Typography 
            variant={isMobile ? 'h5' : 'h4'} 
            component="h2" 
            sx={{ mb: 1.5, fontWeight: 700, lineHeight: 1.2 }}
          >
            {visibleBanner.title}
          </Typography>

          {/* Event Info Row */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            <Chip
              icon={<EventIcon />}
              label={formatEventDate(visibleBanner.eventDate)}
              color={isToday() ? 'error' : 'default'}
              variant={isToday() ? 'filled' : 'outlined'}
            />
            {eventCode && (
              <Chip
                icon={<CodeIcon />}
                label={eventCode}
                variant="outlined"
                color="primary"
              />
            )}
          </Box>

          {/* Description */}
          {visibleBanner.description && (
            <Typography 
              variant="body1" 
              color="text.secondary" 
              sx={{ mb: 3, lineHeight: 1.7, maxWidth: '80ch' }}
            >
              {visibleBanner.description}
            </Typography>
          )}
        </Box>

        {/* Action Buttons - Fixed at bottom on mobile */}
        <Box 
          sx={{ 
            p: { xs: 2, sm: 3 },
            pt: 0,
            display: 'flex', 
            flexDirection: 'column',
            gap: 1.5,
            ...(isMobile && {
              position: 'sticky',
              bottom: 0,
              bgcolor: 'background.paper',
              borderTop: 1,
              borderColor: 'divider',
              pt: 2,
              pb: 3,
            }),
          }}
        >
          {/* Primary Watch Button */}
          {youtubeWatchUrl && (
            <Button
              variant="contained"
              color="primary"
              size="large"
              fullWidth
              startIcon={<PlayIcon />}
              component="a"
              href={youtubeWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ 
                py: 1.5, 
                fontSize: '1.1rem',
                fontWeight: 600,
              }}
            >
              {isToday() ? 'Watch Live Stream' : 'Watch on YouTube'}
            </Button>
          )}

          {/* Secondary buttons row */}
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            {visibleBanner.ftcEventsUrl && (
              <Button
                variant="outlined"
                size="large"
                fullWidth
                startIcon={<LaunchIcon />}
                component="a"
                href={visibleBanner.ftcEventsUrl}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ py: 1.25 }}
              >
                FTC Events
              </Button>
            )}

            {rankingsUrl && (
              <Button
                variant="outlined"
                size="large"
                fullWidth
                startIcon={<RankingsIcon />}
                component="a"
                href={rankingsUrl}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ py: 1.25 }}
              >
                Rankings
              </Button>
            )}
          </Box>

          {/* Dismiss hint on mobile */}
          {isMobile && (
            <Typography 
              variant="caption" 
              color="text.secondary" 
              sx={{ textAlign: 'center', mt: 1 }}
            >
              Tap X or outside to dismiss
            </Typography>
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
};

export default BannerPopup;
