const PRODUCTION_HOSTS = ['stream.westwoodrobots.org', 'www.stream.westwoodrobots.org'];

const resolveBackendOrigin = (): string => {
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl) return envUrl.replace(/\/+$/, '').replace(/\/api$/, '');
  if (typeof window === 'undefined') return 'http://localhost:3001';
  const { hostname } = window.location;
  if (PRODUCTION_HOSTS.includes(hostname)) return 'https://api-stream.westwoodrobots.org';
  if (hostname === 'localhost' || hostname === '127.0.0.1') return 'http://localhost:3001';
  if (hostname.includes('stream')) return `https://${hostname.replace('stream', 'api-stream')}`;
  return `https://api-${hostname}`;
};

export const BACKEND_ORIGIN = resolveBackendOrigin();
export const API_BASE = `${BACKEND_ORIGIN}/api`;
export const R2_PUBLIC_URL = 'https://pub-f437ea8a81e146ad984d5e469fb35c40.r2.dev';
export const MAIN_SITE_URL = 'https://westwoodrobots.org';
export const HOURS_SITE_URL = 'https://hours.westwoodrobots.org';

export const assetUrl = (url?: string): string | undefined => {
  if (!url) return undefined;
  const path = url.replace(/^http:\/\/localhost:\d+/, '');
  if (/^https?:\/\//.test(path)) return path;
  return `${BACKEND_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
};

export const CONTACT_EMAIL = 'westwood_robotics@roundrockisd.org';
export const INSTAGRAM_URL = 'https://www.instagram.com/frc2583/';
export const YOUTUBE_URL = 'https://www.youtube.com/@westwoodrobotics2583';
export const GITHUB_URL = 'https://github.com/WestwoodRobotics';
