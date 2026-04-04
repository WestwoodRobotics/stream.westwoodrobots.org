import React from 'react';
import { Box, Button, Typography, Paper, Stack } from '@mui/material';
import SurfaceCard from './layout/SurfaceCard';

interface State {
  hasError: boolean;
  error?: Error | null;
}

class ErrorBoundary extends React.Component<React.PropsWithChildren<{}>, State> {
  constructor(props: {}) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(_error: Error, _info: any) {
    // You can log the error to an external service here
    // console.error('ErrorBoundary caught', _error, _info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box sx={{ p: { xs: 2, md: 4 }, display: 'flex', justifyContent: 'center' }}>
          <SurfaceCard sx={{ p: { xs: 2.5, md: 4 }, width: '100%', maxWidth: 860, textAlign: 'center' }}>
            <Typography variant="h2" gutterBottom>
              Uh Oh!
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
              An unexpected error occurred while rendering this page. You can reload and continue, or return home.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center" sx={{ mb: 2 }}>
              <Button variant="contained" onClick={() => window.location.reload()}>
                Reload
              </Button>
              <Button variant="outlined" onClick={() => window.location.href = '/'}>
                Back to Home
              </Button>
            </Stack>
          {/* Show the error details (message + stack) to help debugging during development */}
          {this.state.error && (
            <Box sx={{ mt: 3, textAlign: 'left', maxWidth: '900px', margin: '0 auto' }}>
              <Typography variant="subtitle1" sx={{ mb: 1 }}>Error:</Typography>
              <Paper sx={{ p: 2, backgroundColor: 'rgba(255,255,255,0.02)' }} elevation={0}>
                <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {this.state.error.message}
                  {this.state.error.stack ? `\n\n${this.state.error.stack}` : ''}
                </pre>
              </Paper>
            </Box>
          )}
          </SurfaceCard>
        </Box>
      );
    }

    return this.props.children as React.ReactNode;
  }
}

export default ErrorBoundary;
