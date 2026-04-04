import React, { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem as MuiMenuItem,
  Paper,
  Card,
  CardContent,
  Switch,
  FormControlLabel,
  IconButton,
  Alert,
  Chip,
  List,
  ListItem,
  ListItemText,
} from '@mui/material';
import { 
  Upload as UploadIcon, 
  Logout as LogoutIcon, 
  Note as NoteIcon, 
  Settings as SettingsIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Error as ErrorIcon,
  Warning as WarningIcon,
  Info as InfoIcon,
  CheckCircle as SuccessIcon,
  Campaign as BannerIcon,
  YouTube as YouTubeIcon,
  Event as EventIcon,
} from '@mui/icons-material';
import { useNavigate, Link as RouterLink, useLocation } from 'react-router-dom';
import { useAppSelector, useAppDispatch } from '../../hooks/redux';
import logoUrl from '../../assets/wwrobo.svg?url';
import { logout } from '../../store/slices/authSlice';
import { addNote, removeNote, toggleNote } from '../../store/slices/noteSlice';
import { addBanner, removeBanner, toggleBanner } from '../../store/slices/bannerSlice';

const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  const location = useLocation();
  const isStreamDetail = location.pathname.startsWith('/stream/');
  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
  const [bannerDialogOpen, setBannerDialogOpen] = useState(false);
  const [settingsDialogOpen, setSettingsDialogOpen] = useState(false);
  const [newNoteMessage, setNewNoteMessage] = useState('');
  const [newNoteColor, setNewNoteColor] = useState<'error' | 'warning' | 'info' | 'success'>('error');
  const [newNoteIcon, setNewNoteIcon] = useState<'error' | 'warning' | 'info' | 'success'>('error');
  const [newNoteDismissible, setNewNoteDismissible] = useState(true);
  const [newBannerTitle, setNewBannerTitle] = useState('');
  const [newBannerDescription, setNewBannerDescription] = useState('');
  const [newBannerYoutubeUrl, setNewBannerYoutubeUrl] = useState('');
  const [newBannerFtcEventsUrl, setNewBannerFtcEventsUrl] = useState('');
  const [newBannerEventDate, setNewBannerEventDate] = useState('');
  const [newBannerShowDaysBefore, setNewBannerShowDaysBefore] = useState(1);
  const [newBannerShowDaysAfter, setNewBannerShowDaysAfter] = useState(1);
  
  const { notes } = useAppSelector((state) => state.note) as any;
  const { banners } = useAppSelector((state) => state.banner) as any;

  const handleLogout = () => { dispatch(logout()); navigate('/'); };
  const handleUploadClick = () => navigate('/upload');
  const handleAddNote = () => setNoteDialogOpen(true);
  const handleCloseNoteDialog = () => setNoteDialogOpen(false);
  const handleAddBanner = () => setBannerDialogOpen(true);
  const handleCloseBannerDialog = () => setBannerDialogOpen(false);
  
  const handleCreateNote = () => {
    if (!newNoteMessage.trim()) return;
    dispatch(addNote({
      message: newNoteMessage,
      color: newNoteColor,
      icon: newNoteIcon,
      dismissible: newNoteDismissible,
      active: true,
    }));
    // Reset form
    setNewNoteMessage('');
    setNewNoteColor('error');
    setNewNoteIcon('error');
    setNewNoteDismissible(true);
  };
  
  const handleDeleteNote = (id: string) => {
    dispatch(removeNote(id));
  };
  
  const handleToggleNote = (id: string, currentActive: boolean) => {
    dispatch(toggleNote({ id, currentActive }));
  };
  
  const handleCreateBanner = () => {
    if (!newBannerTitle.trim()) return;
    dispatch(addBanner({
      title: newBannerTitle,
      description: newBannerDescription,
      youtubeUrl: newBannerYoutubeUrl,
      ftcEventsUrl: newBannerFtcEventsUrl,
      eventDate: newBannerEventDate,
      showDaysBefore: newBannerShowDaysBefore,
      showDaysAfter: newBannerShowDaysAfter,
      active: true,
    }));
    // Reset form
    setNewBannerTitle('');
    setNewBannerDescription('');
    setNewBannerYoutubeUrl('');
    setNewBannerFtcEventsUrl('');
    setNewBannerEventDate('');
    setNewBannerShowDaysBefore(1);
    setNewBannerShowDaysAfter(1);
  };
  
  const handleDeleteBanner = (id: string) => {
    dispatch(removeBanner(id));
  };
  
  const handleToggleBanner = (id: string, currentActive: boolean) => {
    dispatch(toggleBanner({ id, currentActive }));
  };
  
  // Settings handlers
  const handleOpenSettings = () => setSettingsDialogOpen(true);
  const handleCloseSettings = () => setSettingsDialogOpen(false);
  
  const handleClearDismissedNotes = () => {
    localStorage.removeItem('streamcache_dismissed_notes');
    window.location.reload();
  };
  
  const handleClearDismissedBanners = () => {
    // Banners dismissed state is in memory only, just reload
    window.location.reload();
  };
  
  // Extract YouTube thumbnail from URL
  const getYouTubeThumbnail = (url: string): string | null => {
    if (!url) return null;
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\s?]+)/,
    ];
    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) {
        return `https://img.youtube.com/vi/${match[1]}/mqdefault.jpg`;
      }
    }
    return null;
  };
  
  const iconMap: Record<string, React.ReactNode> = {
    error: <ErrorIcon fontSize="small" />,
    warning: <WarningIcon fontSize="small" />,
    info: <InfoIcon fontSize="small" />,
    success: <SuccessIcon fontSize="small" />,
  };
  const brandTextOffsetY = 2;

  return (
    <AppBar
      component="nav"
      role="navigation"
      position="static"
      elevation={0}
      sx={{
        backgroundColor: 'transparent',
        backgroundImage: 'none',
        borderBottom: 'none',
        border: 'none',
        backdropFilter: 'none',
        borderRadius: 0,
        boxShadow: 'none',
        overflow: 'visible',
      }}
    >
      <Toolbar sx={{ px: 0, py: 0.1, minHeight: 'unset' }}>
        <Box
          sx={{
            width: '100%',
            maxWidth: 1360,
            mx: 'auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            position: 'relative',
            minHeight: { xs: 'auto', md: 48 },
          }}
        >
          <Box
            className="glass-surface"
            sx={{
              borderRadius: 'var(--radius-md)',
              background: 'rgba(255, 255, 255, 0.03)',
              backgroundImage: 'none',
              backdropFilter: 'blur(14px)',
              px: { xs: 1, md: 1.2 },
              py: { xs: 0.52, md: 0.58 },
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              minWidth: 0,
              boxShadow: '0 8px 20px rgba(0,0,0,0.25)',
            }}
          >
            <Box component="a" href="https://westwoodrobots.org" sx={{ display: 'inline-flex', alignItems: 'center' }}>
              <Box component="img" src={logoUrl} alt="logo" sx={{ width: 30, height: 36, display: 'block' }} />
            </Box>
            <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', transform: `translateY(${brandTextOffsetY}px)` }}>
              <Typography
                component={RouterLink}
                to="/"
                sx={{
                  display: 'block',
                  textDecoration: 'none',
                  color: 'text.primary',
                  fontWeight: 700,
                  lineHeight: 1.06,
                  letterSpacing: '-0.01em',
                  fontSize: { xs: '0.9rem', sm: '0.98rem' },
                }}
              >
                Westwood Robotics
              </Typography>
              <Typography
                component={RouterLink}
                to="/"
                variant="caption"
                sx={{
                  color: 'text.secondary',
                  textDecoration: 'none',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  fontSize: '0.68rem',
                }}
              >
                Streamcache
              </Typography>
            </Box>
          </Box>

          {isAuthenticated ? (
            <Box
              sx={{
                position: { xs: 'static', md: 'absolute' },
                left: { xs: 'auto', md: '50%' },
                top: { xs: 'auto', md: '50%' },
                transform: { xs: 'none', md: 'translate(-50%, -50%)' },
                zIndex: 2,
                width: { xs: '100%', md: 'auto' },
                px: 0,
                py: { xs: 0.35, md: 0 },
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                flexWrap: 'wrap',
                justifyContent: 'center',
              }}
            >
              {(user?.role === 'uploader' || user?.role === 'admin') && (
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<UploadIcon />}
                  onClick={handleUploadClick}
                  sx={{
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
                  Upload
                </Button>
              )}
              {user?.role === 'admin' && (
                <>
                  <Button variant="outlined" size="small" startIcon={<NoteIcon />} onClick={handleAddNote}>
                    Note
                  </Button>
                  <Button variant="outlined" size="small" startIcon={<BannerIcon />} onClick={handleAddBanner}>
                    Banner
                  </Button>
                  <Button variant="outlined" size="small" startIcon={<SettingsIcon />} onClick={handleOpenSettings}>
                    Settings
                  </Button>
                </>
              )}
              <Button variant="outlined" size="small" color="error" startIcon={<LogoutIcon />} onClick={handleLogout}>
                Logout
              </Button>
            </Box>
          ) : (
            <Box
              sx={{
                position: { xs: 'static', md: 'absolute' },
                left: { xs: 'auto', md: '50%' },
                top: { xs: 'auto', md: '50%' },
                transform: { xs: 'none', md: 'translate(-50%, -50%)' },
                zIndex: 2,
                width: { xs: '100%', md: 'auto' },
                px: 0,
                py: { xs: 0.35, md: 0 },
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Button variant="outlined" size="small" onClick={() => navigate('/login')}>
                Admin Sign In
              </Button>
            </Box>
          )}

          <Box
            className="glass-surface"
            sx={{
              borderRadius: 'var(--radius-md)',
              background: 'rgba(255, 255, 255, 0.03)',
              backgroundImage: 'none',
              backdropFilter: 'blur(14px)',
              px: { xs: 0.7, md: 1.05 },
              py: { xs: 0.45, md: 0.52 },
              display: 'flex',
              alignItems: 'center',
              gap: 0.8,
              boxShadow: '0 8px 20px rgba(0,0,0,0.22)',
            }}
          >
            <Typography
              component={RouterLink}
              to="/"
              sx={{
                display: { xs: 'none', md: 'block' },
                textDecoration: 'none',
                color: 'text.primary',
                fontWeight: 700,
                letterSpacing: '0.01em',
                opacity: 0.95,
                fontSize: '0.9rem',
                whiteSpace: 'nowrap',
              }}
            >
              FTC Stream Archive
            </Typography>
          </Box>
        </Box>
      </Toolbar>
      {/* Note Management Dialog - styled like Upload page */}
      <Dialog 
        open={noteDialogOpen} 
        onClose={handleCloseNoteDialog} 
        maxWidth="md" 
        fullWidth
        PaperProps={{ sx: { minHeight: '60vh' } }}
      >
        <DialogTitle sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <NoteIcon />
            <Typography variant="h6">Manage Notes</Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          {/* Create New Note Card */}
          <Card sx={{ mb: 3, mt: 2 }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                Create New Note
              </Typography>
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  label="Note Message"
                  fullWidth
                  multiline
                  rows={2}
                  value={newNoteMessage}
                  onChange={(e) => setNewNoteMessage(e.target.value)}
                  placeholder="Enter the note message..."
                />
                
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                  <TextField
                    select
                    label="Color"
                    value={newNoteColor}
                    onChange={(e) => setNewNoteColor(e.target.value as any)}
                    sx={{ minWidth: 150 }}
                    size="small"
                  >
                    <MuiMenuItem value="error">Error (Red)</MuiMenuItem>
                    <MuiMenuItem value="warning">Warning (Yellow)</MuiMenuItem>
                    <MuiMenuItem value="info">Info (Blue)</MuiMenuItem>
                    <MuiMenuItem value="success">Success (Green)</MuiMenuItem>
                  </TextField>
                  
                  <TextField
                    select
                    label="Icon"
                    value={newNoteIcon}
                    onChange={(e) => setNewNoteIcon(e.target.value as any)}
                    sx={{ minWidth: 150 }}
                    size="small"
                  >
                    <MuiMenuItem value="error">Error</MuiMenuItem>
                    <MuiMenuItem value="warning">Warning</MuiMenuItem>
                    <MuiMenuItem value="info">Info</MuiMenuItem>
                    <MuiMenuItem value="success">Success</MuiMenuItem>
                  </TextField>
                  
                  <FormControlLabel
                    control={
                      <Switch 
                        checked={newNoteDismissible} 
                        onChange={(e) => setNewNoteDismissible(e.target.checked)} 
                      />
                    }
                    label="Dismissible"
                  />
                </Box>
                
                {/* Preview */}
                {newNoteMessage && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
                      Preview:
                    </Typography>
                    <Alert 
                      severity={newNoteColor} 
                      icon={iconMap[newNoteIcon]}
                      sx={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      {newNoteMessage}
                    </Alert>
                  </Box>
                )}
                
                <Button 
                  variant="contained" 
                  startIcon={<AddIcon />} 
                  onClick={handleCreateNote}
                  disabled={!newNoteMessage.trim()}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Add Note
                </Button>
              </Box>
            </CardContent>
          </Card>
          
          {/* Existing Notes */}
          <Card>
            <CardContent>
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                Existing Notes ({notes.length})
              </Typography>
              
              {notes.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No notes created yet. Create one above to get started.
                </Typography>
              ) : (
                <List sx={{ p: 0 }}>
                  {notes.map((note: any) => (
                    <Paper 
                      key={note.id} 
                      sx={{ 
                        mb: 1.5, 
                        p: 2, 
                        opacity: note.active ? 1 : 0.6,
                        border: 1,
                        borderColor: note.active ? `${note.color}.main` : 'divider',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
                        <Box sx={{ flex: 1 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            {iconMap[note.icon]}
                            <Chip 
                              label={note.color} 
                              size="small" 
                              color={note.color}
                              sx={{ textTransform: 'capitalize' }}
                            />
                            <Chip 
                              label={note.active ? 'Active' : 'Inactive'} 
                              size="small" 
                              variant={note.active ? 'filled' : 'outlined'}
                              color={note.active ? 'success' : 'default'}
                            />
                            {note.dismissible && (
                              <Chip label="Dismissible" size="small" variant="outlined" />
                            )}
                          </Box>
                          <Typography variant="body2">
                            {note.message}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <FormControlLabel
                            control={
                              <Switch 
                                checked={note.active} 
                                onChange={() => handleToggleNote(note.id, note.active)}
                                size="small"
                              />
                            }
                            label=""
                          />
                          <IconButton 
                            size="small" 
                            color="error"
                            onClick={() => handleDeleteNote(note.id)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      </Box>
                    </Paper>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </DialogContent>
        <DialogActions sx={{ borderTop: 1, borderColor: 'divider', p: 2 }}>
          <Button onClick={handleCloseNoteDialog} variant="outlined">Close</Button>
        </DialogActions>
      </Dialog>
      
      {/* Banner Management Dialog */}
      <Dialog 
        open={bannerDialogOpen} 
        onClose={handleCloseBannerDialog} 
        maxWidth="md" 
        fullWidth
        PaperProps={{ sx: { minHeight: '60vh' } }}
      >
        <DialogTitle sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <BannerIcon />
            <Typography variant="h6">Manage Livestream Banners</Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          {/* Create New Banner Card */}
          <Card sx={{ mb: 3, mt: 2 }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                Create New Banner
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Banners are full-page popups shown before/during/after livestream events.
              </Typography>
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  label="Banner Title"
                  fullWidth
                  value={newBannerTitle}
                  onChange={(e) => setNewBannerTitle(e.target.value)}
                  placeholder="e.g., UIL State Championship Livestream"
                />
                
                <TextField
                  label="Description (optional)"
                  fullWidth
                  multiline
                  rows={2}
                  value={newBannerDescription}
                  onChange={(e) => setNewBannerDescription(e.target.value)}
                  placeholder="e.g., Watch Team 12345 compete live!"
                />
                
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                  <TextField
                    label="YouTube Video/Livestream URL"
                    value={newBannerYoutubeUrl}
                    onChange={(e) => setNewBannerYoutubeUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=..."
                    sx={{ flex: 1, minWidth: 250 }}
                    InputProps={{
                      startAdornment: <YouTubeIcon sx={{ mr: 1, color: 'text.secondary' }} />
                    }}
                  />
                  
                  <TextField
                    label="FTC Events Link (optional)"
                    value={newBannerFtcEventsUrl}
                    onChange={(e) => setNewBannerFtcEventsUrl(e.target.value)}
                    placeholder="https://ftc-events.firstinspires.org/..."
                    sx={{ flex: 1, minWidth: 250 }}
                    InputProps={{
                      startAdornment: <EventIcon sx={{ mr: 1, color: 'text.secondary' }} />
                    }}
                  />
                </Box>
                
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                  <TextField
                    label="Event Date"
                    type="date"
                    value={newBannerEventDate}
                    onChange={(e) => setNewBannerEventDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    sx={{ minWidth: 180 }}
                  />
                  
                  <TextField
                    label="Show Days Before"
                    type="number"
                    value={newBannerShowDaysBefore}
                    onChange={(e) => setNewBannerShowDaysBefore(parseInt(e.target.value) || 0)}
                    sx={{ width: 140 }}
                    inputProps={{ min: 0, max: 7 }}
                    size="small"
                  />
                  
                  <TextField
                    label="Show Days After"
                    type="number"
                    value={newBannerShowDaysAfter}
                    onChange={(e) => setNewBannerShowDaysAfter(parseInt(e.target.value) || 0)}
                    sx={{ width: 140 }}
                    inputProps={{ min: 0, max: 7 }}
                    size="small"
                  />
                </Box>
                
                {/* Preview */}
                {newBannerYoutubeUrl && getYouTubeThumbnail(newBannerYoutubeUrl) && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
                      YouTube Thumbnail Preview:
                    </Typography>
                    <Box 
                      component="img" 
                      src={getYouTubeThumbnail(newBannerYoutubeUrl) || ''} 
                      alt="YouTube thumbnail"
                      sx={{ 
                        maxWidth: 320, 
                        borderRadius: 'var(--radius-sm)',
                        border: 1,
                        borderColor: 'divider'
                      }}
                    />
                  </Box>
                )}
                
                <Button 
                  variant="contained" 
                  startIcon={<AddIcon />} 
                  onClick={handleCreateBanner}
                  disabled={!newBannerTitle.trim() || !newBannerEventDate}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Add Banner
                </Button>
              </Box>
            </CardContent>
          </Card>
          
          {/* Existing Banners */}
          <Card>
            <CardContent>
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                Existing Banners ({banners.length})
              </Typography>
              
              {banners.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No banners created yet. Create one above to get started.
                </Typography>
              ) : (
                <List sx={{ p: 0 }}>
                  {banners.map((banner: any) => (
                    <Paper 
                      key={banner.id} 
                      sx={{ 
                        mb: 1.5, 
                        p: 2, 
                        opacity: banner.active ? 1 : 0.6,
                        border: 1,
                        borderColor: banner.active ? 'primary.main' : 'divider',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
                        <Box sx={{ flex: 1 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <BannerIcon fontSize="small" color="primary" />
                            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                              {banner.title}
                            </Typography>
                            <Chip 
                              label={banner.active ? 'Active' : 'Inactive'} 
                              size="small" 
                              variant={banner.active ? 'filled' : 'outlined'}
                              color={banner.active ? 'success' : 'default'}
                            />
                          </Box>
                          {banner.description && (
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                              {banner.description}
                            </Typography>
                          )}
                          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                            <Chip 
                              icon={<EventIcon />}
                              label={`Event: ${new Date(banner.eventDate).toLocaleDateString()}`}
                              size="small" 
                              variant="outlined"
                            />
                            <Chip 
                              label={`Show: ${banner.showDaysBefore}d before - ${banner.showDaysAfter}d after`}
                              size="small" 
                              variant="outlined"
                            />
                            {banner.youtubeUrl && (
                              <Chip 
                                icon={<YouTubeIcon />}
                                label="YouTube"
                                size="small" 
                                variant="outlined"
                                color="error"
                              />
                            )}
                          </Box>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <FormControlLabel
                            control={
                              <Switch 
                                checked={banner.active} 
                                onChange={() => handleToggleBanner(banner.id, banner.active)}
                                size="small"
                              />
                            }
                            label=""
                          />
                          <IconButton 
                            size="small" 
                            color="error"
                            onClick={() => handleDeleteBanner(banner.id)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      </Box>
                    </Paper>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </DialogContent>
        <DialogActions sx={{ borderTop: 1, borderColor: 'divider', p: 2 }}>
          <Button onClick={handleCloseBannerDialog} variant="outlined">Close</Button>
        </DialogActions>
      </Dialog>

      {/* Settings Dialog */}
      <Dialog 
        open={settingsDialogOpen} 
        onClose={handleCloseSettings} 
        maxWidth="sm" 
        fullWidth
      >
        <DialogTitle sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <SettingsIcon />
            <Typography variant="h6">Settings</Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          {/* User Info */}
          <Card sx={{ mb: 3, mt: 2 }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                Account Information
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">User ID</Typography>
                  <Typography variant="body2">{user?.email || user?.id || 'N/A'}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Role</Typography>
                  <Chip 
                    label={user?.role || 'N/A'} 
                    size="small" 
                    color={user?.role === 'admin' ? 'error' : user?.role === 'uploader' ? 'warning' : 'default'}
                    sx={{ textTransform: 'capitalize' }}
                  />
                </Box>
              </Box>
            </CardContent>
          </Card>

          {/* Data Management */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                Data Management
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Notes and banners are stored on the server and shared across all devices. Use these options to reset your local dismissed state.
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Box>
                    <Typography variant="body2">Reset Dismissed Notes</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Show all notes again (including ones you dismissed)
                    </Typography>
                  </Box>
                  <Button 
                    variant="outlined" 
                    size="small" 
                    color="warning"
                    onClick={handleClearDismissedNotes}
                  >
                    Reset
                  </Button>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Box>
                    <Typography variant="body2">Reset Dismissed Banners</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Show all banners again (including ones you dismissed)
                    </Typography>
                  </Box>
                  <Button 
                    variant="outlined" 
                    size="small" 
                    color="warning"
                    onClick={handleClearDismissedBanners}
                  >
                    Reset
                  </Button>
                </Box>
              </Box>
            </CardContent>
          </Card>

          {/* App Info */}
          <Card>
            <CardContent>
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                About
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">App</Typography>
                  <Typography variant="body2">Westwood Robotics Streamcache</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Version</Typography>
                  <Typography variant="body2">Release 1.1.3</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Source</Typography>
                  <Typography 
                    variant="body2" 
                    component="a" 
                    href="https://github.com/WestwoodRobotics/stream.westwoodrobots.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                  >
                    GitHub
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </DialogContent>
        <DialogActions sx={{ borderTop: 1, borderColor: 'divider', p: 2 }}>
          <Button onClick={handleCloseSettings} variant="outlined">Close</Button>
        </DialogActions>
      </Dialog>
    </AppBar>
  );
};

export default Navbar;