import React from 'react';
import { Box, Container } from '@mui/material';

interface AppShellProps {
  topbar?: React.ReactNode;
  notifications?: React.ReactNode;
  children: React.ReactNode;
}

const AppShell: React.FC<AppShellProps> = ({ topbar, notifications, children }) => {
  return (
    <Box className="app-shell" sx={{ minHeight: '100vh', position: 'relative' }}>
      {notifications}
      <Box
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 1200,
          py: 0.3,
          background: 'transparent',
          borderBottom: 'none',
        }}
      >
        <Box sx={{ px: { xs: 0.55, sm: 0.75, md: 1.05 } }}>
          {topbar}
        </Box>
      </Box>

      <Container maxWidth="xl" sx={{ py: { xs: 1, md: 1.5 }, px: { xs: 1.5, md: 3 } }}>
        {children}
      </Container>
    </Box>
  );
};

export default AppShell;