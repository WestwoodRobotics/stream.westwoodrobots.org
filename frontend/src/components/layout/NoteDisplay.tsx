import React from 'react';
import { Alert, Box, IconButton, Collapse } from '@mui/material';
import { Close as CloseIcon, Error as ErrorIcon, Warning as WarningIcon, Info as InfoIcon, CheckCircle as SuccessIcon } from '@mui/icons-material';
import { useAppSelector, useAppDispatch } from '../../hooks/redux';
import { dismissNote } from '../../store/slices/noteSlice';

const iconMap: Record<string, React.ReactNode> = {
  error: <ErrorIcon />,
  warning: <WarningIcon />,
  info: <InfoIcon />,
  success: <SuccessIcon />,
};

const NoteDisplay: React.FC = () => {
  const dispatch = useAppDispatch();
  const { notes, dismissedIds } = useAppSelector((state) => state.note) as any;

  // Filter to only show active notes that haven't been dismissed
  const visibleNotes = (notes || []).filter(
    (n: any) => n.active && !dismissedIds.includes(n.id)
  );

  if (visibleNotes.length === 0) return null;

  return (
    <Box sx={{ position: 'relative', zIndex: 1300, px: { xs: 1, md: 3 }, pt: 1 }}>
      {visibleNotes.map((note: any) => (
        <Collapse key={note.id} in={true}>
          <Alert
            severity={note.color}
            icon={iconMap[note.icon]}
            action={
              note.dismissible ? (
                <IconButton
                  aria-label="close"
                  color="inherit"
                  size="small"
                  onClick={() => dispatch(dismissNote(note.id))}
                >
                  <CloseIcon fontSize="inherit" />
                </IconButton>
              ) : undefined
            }
            sx={{
              borderRadius: 'var(--radius-sm)',
              mb: 1,
              border: '1px solid rgba(255,255,255,0.1)',
              backdropFilter: 'blur(8px)',
              '& .MuiAlert-message': {
                width: '100%',
              },
            }}
          >
            {note.message}
          </Alert>
        </Collapse>
      ))}
    </Box>
  );
};

export default NoteDisplay;
