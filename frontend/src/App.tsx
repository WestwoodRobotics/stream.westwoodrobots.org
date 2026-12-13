import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Provider } from 'react-redux';
import { store } from './store';
import { useAppDispatch } from './hooks/redux';
import { initializeAuth } from './store/slices/authSlice';
import { fetchNotes } from './store/slices/noteSlice';
import { fetchBanners } from './store/slices/bannerSlice';
import SiteHeader from './components/SiteHeader';
import SiteFooter from './components/SiteFooter';
import Announcements from './components/Announcements';
import EventBanner from './components/EventBanner';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import ArchivePage from './pages/ArchivePage';
import StreamPage from './pages/StreamPage';
import LoginPage from './pages/LoginPage';
import UploadPage from './pages/UploadPage';
import ManagePage from './pages/ManagePage';
import AboutPage from './pages/AboutPage';
import NotFoundPage from './pages/NotFoundPage';

const titles: Array<[RegExp, string]> = [
  [/^\/$/, 'Livestream archive'],
  [/^\/about/, 'About'],
  [/^\/login/, 'Admin sign in'],
  [/^\/upload/, 'Upload'],
  [/^\/manage/, 'Manage'],
];

const ScrollAndTitle: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
    const match = titles.find(([pattern]) => pattern.test(pathname));
    if (match) document.title = `${match[1]} | Streamcache | Westwood Robotics`;
  }, [pathname]);
  return null;
};

const Shell: React.FC = () => {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(initializeAuth());
    dispatch(fetchNotes());
    dispatch(fetchBanners());
  }, [dispatch]);

  return (
    <>
      <ScrollAndTitle />
      <SiteHeader />
      <Announcements />
      <main id="main">
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<ArchivePage />} />
            <Route path="/stream/:slug" element={<StreamPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/upload"
              element={
                <ProtectedRoute>
                  <UploadPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/manage"
              element={
                <ProtectedRoute>
                  <ManagePage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ErrorBoundary>
      </main>
      <SiteFooter />
      <EventBanner />
    </>
  );
};

const App: React.FC = () => (
  <Provider store={store}>
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  </Provider>
);

export default App;
