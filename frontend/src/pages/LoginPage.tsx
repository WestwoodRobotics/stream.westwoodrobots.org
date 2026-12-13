import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import logoUrl from '../assets/wwrobo.svg?url';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { clearError, loginUser } from '../store/slices/authSlice';
import Spinner from '../components/Spinner';

const LoginPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, isAuthenticated } = useAppSelector((state) => state.auth);
  const [pin, setPin] = useState('');
  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

  useEffect(() => () => {
    dispatch(clearError());
  }, [dispatch]);

  if (isAuthenticated) return <Navigate to={redirectTo} replace />;

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pin.length < 4) return;
    const result = await dispatch(loginUser({ pin }));
    if (loginUser.fulfilled.match(result)) navigate(redirectTo, { replace: true });
  };

  return (
    <section className="login-section">
      <div className="login-inner">
        <div id="header" className="login-lockup">
          <img src={logoUrl} alt="Westwood Robotics Logo" />
          <span className="lockup-divider" aria-hidden="true" />
          <div>
            <h1>Westwood Robotics</h1>
            <h3>FTC Archive Admin</h3>
          </div>
        </div>

        <form className="login-form" onSubmit={onSubmit}>
          <label htmlFor="pin" className="sr-only">
            Access PIN
          </label>
          <input
            id="pin"
            className="input"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            placeholder="Access PIN"
            minLength={4}
            required
            autoFocus
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              if (error) dispatch(clearError());
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'pin-error' : undefined}
          />
          <button type="submit" disabled={loading || pin.length < 4} aria-label="Sign in">
            {loading ? <Spinner label="Signing in" /> : '→'}
          </button>
        </form>

        <p id="pin-error" className={error ? 'login-message is-error' : 'login-message'} role={error ? 'alert' : undefined}>
          {error || 'For the stream crew. Ask a lead for the PIN.'}
        </p>
      </div>
    </section>
  );
};

export default LoginPage;
