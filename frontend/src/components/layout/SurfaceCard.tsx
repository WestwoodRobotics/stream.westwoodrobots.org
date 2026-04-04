import React from 'react';
import { Paper, PaperProps } from '@mui/material';

const SurfaceCard: React.FC<PaperProps> = ({ sx, children, ...props }) => {
  return (
    <Paper
      elevation={0}
      sx={{
        borderRadius: 'var(--radius-md)',
        border: '1px solid rgba(255,255,255,0.12)',
        background:
          'linear-gradient(180deg, rgba(25,31,49,0.78) 0%, rgba(16,20,35,0.72) 100%)',
        backdropFilter: 'blur(14px)',
        boxShadow: '0 18px 40px rgba(0,0,0,0.34)',
        ...sx,
      }}
      {...props}
    >
      {children}
    </Paper>
  );
};

export default SurfaceCard;