import React from 'react';
import { Navigate } from 'react-router-dom';
import { Box } from '@mui/material';
import { useAppSelector } from '../../hooks/redux';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  // Only admins (and equivalent uploader role) should be allowed by default
  allowedRoles = ['admin'],
}) => {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Treat 'uploader' role as equivalent to 'admin'
  const effectiveRole = user?.role === 'uploader' ? 'admin' : user?.role;

  if (effectiveRole && !allowedRoles.includes(effectiveRole)) {
    return <Navigate to="/" replace />;
  }

  return <Box sx={{ width: '100%' }}>{children}</Box>;
};

export default ProtectedRoute;
