import React, { useEffect, useMemo } from 'react';
import { GlobalStyles } from '@mui/material';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { CssBaseline, Box } from '@mui/material';
import { Provider } from 'react-redux';
import { store } from './store';
import { initializeAuth } from './store/slices/authSlice';
import { fetchNotes } from './store/slices/noteSlice';
import { fetchBanners } from './store/slices/bannerSlice';
import { useAppDispatch } from './hooks/redux';
import AppShell from './components/layout/AppShell';

// Components
import Navbar from './components/layout/Navbar';
import NoteDisplay from './components/layout/NoteDisplay';
import BannerPopup from './components/layout/BannerPopup';
import HomePage from './pages/HomePageNew';
import LoginPage from './pages/LoginPage';
import UploadPage from './pages/UploadPage';
import StreamDetailPage from './pages/StreamDetailPage';
import ProtectedRoute from './components/auth/ProtectedRoute';

// Theme builder with light/dark toggle (we don't use light mode anymore)
const buildTheme = (mode: 'light' | 'dark') =>
  createTheme({
    palette: {
      mode,
      primary: {
        main: '#cb5627',
        light: '#e27a4f',
        dark: '#a4431b',
        contrastText: '#fff5ef',
      },
      secondary: {
        main: '#ff8a50',
        light: '#ffb086',
        dark: '#cc6e40',
      },
      background: {
        default: '#05070f',
        paper: 'rgba(17, 21, 34, 0.72)',
      },
      text: {
        primary: '#f3f6ff',
        secondary: '#9da8c6',
      },
      divider: 'rgba(255,255,255,0.1)',
      error: { main: '#ff5f70' },
      warning: { main: '#f6a24d' },
      info: { main: '#5e90ff' },
      success: { main: '#2dbf84' },
    },
    typography: {
      fontFamily: 'Inter, sans-serif',
      h1: {
        fontSize: '2.7rem',
        fontWeight: 700,
        letterSpacing: '-0.02em',
      },
      h2: {
        fontSize: '2.2rem',
        fontWeight: 700,
        letterSpacing: '-0.02em',
      },
      h3: {
        fontSize: '1.8rem',
        fontWeight: 600,
        letterSpacing: '-0.01em',
      },
    },
    shape: {
      borderRadius: 14,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            background:
              'radial-gradient(circle at 12% -20%, rgba(0, 102, 179, 0.34), transparent 42%), radial-gradient(circle at 95% -10%, rgba(237, 28, 36, 0.24), transparent 45%), linear-gradient(180deg, #000000 0%, #000000 100%)',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            borderRadius: 10,
            fontWeight: 600,
            boxShadow: 'none',
            backdropFilter: 'blur(8px)',
          },
          contained: {
            background: 'linear-gradient(135deg, #cb5627 0%, #e27a4f 100%)',
            '&:hover': {
              background: 'linear-gradient(135deg, #a4431b 0%, #cb5627 100%)',
              boxShadow: '0 10px 22px rgba(203, 86, 39, 0.32)',
            },
          },
          outlined: {
            borderColor: 'rgba(255,255,255,0.2)',
            backgroundColor: 'rgba(255,255,255,0.02)',
            '&:hover': {
              borderColor: 'rgba(203,86,39,0.6)',
              backgroundColor: 'rgba(203,86,39,0.08)',
            },
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.1)',
            background: 'linear-gradient(180deg, rgba(22,27,43,0.72) 0%, rgba(14,18,32,0.7) 100%)',
            backdropFilter: 'blur(12px)',
            boxShadow: '0 14px 34px rgba(0,0,0,0.34)',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.08)',
            backgroundImage: 'none',
            backgroundColor: 'rgba(17,21,34,0.72)',
            backdropFilter: 'blur(12px)',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 18,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'linear-gradient(180deg, rgba(18,22,37,0.9) 0%, rgba(10,13,24,0.88) 100%)',
            backdropFilter: 'blur(16px)',
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: 'transparent',
            boxShadow: 'none',
          },
        },
      },
      MuiAccordion: {
        styleOverrides: {
          root: {
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'linear-gradient(180deg, rgba(20,25,41,0.72) 0%, rgba(14,18,33,0.72) 100%)',
            overflow: 'hidden',
            '&:before': { display: 'none' },
          },
        },
      },
      MuiTextField: {
        styleOverrides: {
          root: {
            '& .MuiOutlinedInput-root': {
              borderRadius: 10,
              backgroundColor: 'rgba(255,255,255,0.03)',
            },
            '& .MuiInputLabel-root': {
              '&.Mui-focused': {
                transform: 'translate(14px, -9px) scale(0.75)',
                left: 0,
              },
              '&.MuiInputLabel-shrink': {
                transform: 'translate(14px, -9px) scale(0.75)',
                left: 0,
              },
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: 'rgba(255,255,255,0.3)',
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: '#cb5627',
            },
          },
          notchedOutline: {
            borderRadius: 10,
            borderColor: 'rgba(255,255,255,0.16)',
          },
        },
      },
      MuiSelect: {
        styleOverrides: {
          root: {
            borderRadius: 10,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.04)',
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            border: '1px solid rgba(255,255,255,0.16)',
            backdropFilter: 'blur(10px)',
          },
        },
      },
      MuiListItem: {
        styleOverrides: {
          root: {
            '&.MuiListItem-root': {

            },
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            '&:hover': {
              backgroundColor: 'rgba(203,86,39,0.1)',
            },
          },
        },
      },
    },
  });

const AppContent: React.FC = () => {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(initializeAuth());
    // Fetch notes and banners from API on app load
    dispatch(fetchNotes());
    dispatch(fetchBanners());
  }, [dispatch]);

  return (
    <AppShell notifications={<><NoteDisplay /><BannerPopup /></>} topbar={<Navbar />}>
      <Box component="main" sx={{ flexGrow: 1, pt: 0 }}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/upload"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <UploadPage />
              </ProtectedRoute>
            }
          />
          <Route path="/stream/:slug" element={<StreamDetailPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Box>
    </AppShell>
  );
};

const App: React.FC = () => {
  const theme = useMemo(() => buildTheme('dark'), []);

  return (
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <GlobalStyles styles={{
          '*, *::before, *::after': { fontFeatureSettings: `"liga" 1, "calt" 1` },
          'body.mui-fixed': {
            paddingRight: '0 !important',
          },
        }} />
        <CssBaseline />
        <Router>
          <ErrorBoundary>
            <AppContent />
          </ErrorBoundary>
        </Router>
      </ThemeProvider>
    </Provider>
  );
};

export default App;
