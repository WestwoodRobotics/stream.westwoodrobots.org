import React from 'react';
import {
  Container,
  TextField,
  Button,
  Typography,
  Box,
  Alert,
  CircularProgress,
  Stack,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAppSelector, useAppDispatch } from '../hooks/redux';
import { loginUser, clearError } from '../store/slices/authSlice';
import SurfaceCard from '../components/layout/SurfaceCard';

interface LoginFormData {
  pin: string;
}

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { loading, error } = useAppSelector((state) => state.auth);
  const { register, handleSubmit, formState: { errors } } = useForm<LoginFormData>();

  const onSubmit = async (data: LoginFormData) => {
    const result = await dispatch(loginUser({ pin: data.pin }));
    if (loginUser.fulfilled.match(result)) {
      navigate('/');
    }
  };

  React.useEffect(() => {
    return () => {
      dispatch(clearError());
    };
  }, [dispatch]);

  return (
    <Container component="main" maxWidth="sm" sx={{ py: { xs: 2, md: 6 } }}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          minHeight: { xs: 'auto', md: '70vh' },
          justifyContent: 'center',
        }}
      >
        <SurfaceCard sx={{ p: { xs: 2.5, sm: 4 }, width: '100%' }}>
          <Typography component="h1" variant="h4" align="center" gutterBottom sx={{ fontWeight: 700 }}>
            Admin Panel
          </Typography>
          <Typography variant="body2" color="text.secondary" align="center" sx={{ mb: 3.5 }}>
            Upload, Modify, Delete
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <Stack spacing={2}>
              <TextField
                required
                fullWidth
                id="pin"
                label="Access PIN"
                autoFocus
                type="password"
                {...register('pin', {
                  required: 'PIN is required',
                  minLength: { value: 4, message: 'PIN must be at least 4 digits' },
                })}
                error={!!errors.pin}
                helperText={errors.pin?.message}
              />
              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                sx={{ mt: 1 }}
                disabled={loading}
              >
                {loading ? <CircularProgress size={24} /> : 'Sign In'}
              </Button>
            </Stack>
            {/* Registration disabled; contact an admin to get a PIN */}
          </Box>
        </SurfaceCard>
      </Box>
    </Container>
  );
};

export default LoginPage;
