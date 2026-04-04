#!/usr/bin/env node
const { spawn } = require('child_process');
const path = require('path');

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const shellCmd = process.platform === 'win32' ? 'cmd.exe' : null;

// Start frontend dev server (uses Vite). Force PORT=3001 for frontend so
// the frontend is reachable at http://localhost:3001.
const frontendPath = path.join(__dirname, '..', '..', 'frontend');
let frontend;
// Launch frontend by running npm in the frontend directory. Setting cwd is
// more reliable than --prefix across platforms.
const frontendRoot = frontendPath;
frontend = spawn(npmCmd, ['run', 'dev'], {
  cwd: frontendRoot,
  env: Object.assign({}, process.env, { PORT: '3001' }),
  stdio: 'inherit'
});

// Start backend dev server (nodemon) on a different port (3002) so it doesn't
// conflict with the frontend. The backend will still read other env vars from
// the current environment.
let backend;
// Launch backend dev server from the backend root directory.
const backendRoot = path.join(__dirname, '..');
backend = spawn(npmCmd, ['run', 'dev:server'], {
  cwd: backendRoot,
  env: Object.assign({}, process.env, { PORT: '3002' }),
  stdio: 'inherit'
});

function shutdown(code) {
  try { frontend.kill(); } catch (e) {}
  try { backend.kill(); } catch (e) {}
  process.exit(code === undefined ? 0 : code);
}

frontend.on('exit', (code) => {
  console.log('Frontend process exited with code', code);
  shutdown(code);
});

backend.on('exit', (code) => {
  console.log('Backend process exited with code', code);
  shutdown(code);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

// In case a child fails to spawn
frontend.on('error', (err) => {
  console.error('Failed to start frontend:', err);
  shutdown(1);
});
backend.on('error', (err) => {
  console.error('Failed to start backend dev server:', err);
  shutdown(1);
});
