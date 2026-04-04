import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import winston from 'winston';

import authRoutes from './routes/auth';
import streamRoutes from './routes/streams';
import filterRoutes from './routes/filters';
import ftcEventsRoutes from './routes/ftcevents';
import debugRoutes from './routes/debug';
import notesRoutes from './routes/notes';
import bannersRoutes from './routes/banners';
// import ftcScoutRoutes from './routes/ftcscout';
import { errorHandler } from './middleware/errorHandler';
import { authenticateToken } from './middleware/auth';
import { ipWhitelist } from './middleware/ipWhitelist';

// Load environment variables
import path from 'path';
import fs from 'fs';
const envPath = path.resolve(__dirname, '..', '.env');
dotenv.config({ path: envPath });
console.log('[Backend] Loading .env from:', envPath);

// Ensure upload path exists (helps avoid ENOENT during uploads). Resolve the
// upload path relative to the process cwd unless an absolute path is provided.
try {
  const resolvedUploadPath = path.resolve(process.cwd(), process.env.UPLOAD_PATH || './uploads');
  if (!fs.existsSync(resolvedUploadPath)) {
    fs.mkdirSync(resolvedUploadPath, { recursive: true });
    console.info('[Backend] Created upload directory at', resolvedUploadPath);
  }
  console.info('[Backend] Using upload path:', resolvedUploadPath);
} catch (err) {
  console.warn('[Backend] Could not ensure upload path exists:', err);
}

// Resolve absolute upload path from process.cwd() so static serving and
// file operations use the same directory across modules (avoids src/uploads mismatch).
const UPLOAD_PATH = path.resolve(process.cwd(), process.env.UPLOAD_PATH || './uploads');

// Ensure important directories exist (uploads and logs). This helps avoid
// runtime failures on fresh Ubuntu deployments where these directories
// may not be created or writable by the process user.
const ensureDirectories = async () => {
  try {
    const uploadPath = UPLOAD_PATH;
    const logsPath = path.resolve(__dirname, '..', 'logs');
    // Use fs.promises to create directories if they don't exist
    await fs.promises.mkdir(uploadPath, { recursive: true });
    await fs.promises.mkdir(logsPath, { recursive: true });
    // Try writing a tiny file to logs to verify write permissions
    const testFile = path.join(logsPath, '.writable_test');
    try {
      await fs.promises.writeFile(testFile, 'ok');
      await fs.promises.unlink(testFile).catch(() => {});
    } catch (err) {
      console.warn('[Backend] Warning: could not write to logs directory:', logsPath, (err as any)?.message ?? err);
    }
    console.log('[Backend] Ensured directories exist:', { uploadPath, logsPath });
  } catch (err) {
    console.warn('[Backend] Failed to ensure directories exist:', (err as any)?.message ?? err);
  }
};

const app = express();
const PORT = process.env.PORT || 3001;

// Configure Winston logger
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'ftc-stream-archive-backend' },
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Determine allowed origins for CORS
const getAllowedOrigins = (): string[] => {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const allowedOrigins = [frontendUrl];
  
  // Add specific production domains
  if (process.env.NODE_ENV === 'production') {
    allowedOrigins.push('https://stream.westwoodrobots.org');
    allowedOrigins.push('https://stream.westwoodrobots.org');
  }
  
  // Add localhost variants for development
  allowedOrigins.push('http://localhost:3000');
  allowedOrigins.push('http://localhost:5173');
  allowedOrigins.push('http://127.0.0.1:3000');
  allowedOrigins.push('http://127.0.0.1:5173');
  
  return [...new Set(allowedOrigins)]; // Remove duplicates
};

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginEmbedderPolicy: false
}));
app.use(cors({
  origin: (origin, callback) => {
    const allowed = getAllowedOrigins();
    if (!origin || allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('CORS not allowed'));
    }
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded files at the application root so URLs like /uploads/xxx work
// Add CORS headers explicitly for static files
app.use('/uploads', (req, res, next) => {
  const allowed = getAllowedOrigins();
  const origin = req.get('origin');
  if (allowed.includes(origin || '')) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  res.header('Access-Control-Allow-Credentials', 'true');
  next();
}, express.static(UPLOAD_PATH, {
  setHeaders: (res, path) => {
    // Set proper content type for images
    if (path.endsWith('.jpg') || path.endsWith('.jpeg')) {
      res.setHeader('Content-Type', 'image/jpeg');
    } else if (path.endsWith('.png')) {
      res.setHeader('Content-Type', 'image/png');
    } else if (path.endsWith('.gif')) {
      res.setHeader('Content-Type', 'image/gif');
    } else if (path.endsWith('.webp')) {
      res.setHeader('Content-Type', 'image/webp');
    }
  }
}));

// Request logging middleware
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  next();
});

// IP whitelist middleware - reads process.env.IP_WHITELIST (comma-separated).
// If IP_WHITELIST is empty, no restriction is applied. Configure like:
// IP_WHITELIST=1.2.3.4,192.168.0.0/16
app.use(ipWhitelist);

// URL normalization middleware
// Some reverse proxies or hosting platforms rewrite or prefix paths (for example
// mapping a subdomain to a path). To be tolerant to those setups, detect common
// API path segments that may appear anywhere in the incoming URL and rewrite
// `req.url` to start from the segment so Express route matching still works.
app.use((req, res, next) => {
  try {
    const originalUrl = req.url || req.originalUrl || '';
    const segmentsToFind = ['/api', '/auth', '/streams', '/filters', '/ftc-events', '/health'];
    // If the url already starts with a known segment, nothing to do
    for (const seg of segmentsToFind) {
      if (originalUrl === seg || originalUrl.startsWith(seg + '/') || originalUrl.startsWith(`/api${seg}`)) {
        return next();
      }
    }

    // Find first occurrence of any known segment
    let foundIndex = -1;
    let foundSeg = '';
    for (const seg of segmentsToFind) {
      const idx = originalUrl.indexOf(seg);
      if (idx >= 0 && (foundIndex === -1 || idx < foundIndex)) {
        foundIndex = idx;
        foundSeg = seg;
      }
    }

    if (foundIndex > 0) {
      // Rewrite req.url to start from the found segment so route matching works
      const newUrl = originalUrl.substring(foundIndex);
      console.info(`[Backend] Rewriting incoming URL from "${originalUrl}" to "${newUrl}" to match mounted routes`);
      // mutate both url and originalUrl for downstream middleware
      (req as any).url = newUrl;
      (req as any).originalUrl = newUrl;
    }
  } catch (err) {
    console.warn('[Backend] URL normalization middleware failed:', err);
  }
  return next();
});

// Connect to MongoDB
const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ftc-stream-archive';
    await mongoose.connect(mongoURI);
    logger.info('Connected to MongoDB');
  } catch (error) {
    logger.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/streams', streamRoutes);
app.use('/api/filters', filterRoutes);
app.use('/api/ftc-events', ftcEventsRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/banners', bannersRoutes);
// Also provide a shorter alias to reduce the chance of client-side blockers (adblock)
// matching on the literal "ftc-events" string in URLs or querystrings.
app.use('/api/ftc', ftcEventsRoutes);
// Even more innocuous alias that won't trigger ad blockers
app.use('/api/import', ftcEventsRoutes);

// Mount debug routes (dev-only). These are harmless but should not be exposed in production.
if (process.env.NODE_ENV !== 'production') {
  app.use('/api/_debug', debugRoutes);
}

// Also mount the same routers at root paths as a fallback in case a reverse proxy
// or hosting configuration strips the `/api` prefix (some deploys map the subdomain
// directly to the backend without the `/api` path). Having these duplicate mounts
// makes the server tolerant to either setup and avoids returning a JSON 404 from
// client requests sent to `/auth`, `/streams`, etc.
app.use('/auth', authRoutes);
app.use('/streams', streamRoutes);
app.use('/filters', filterRoutes);
app.use('/ftc-events', ftcEventsRoutes);
app.use('/ftc', ftcEventsRoutes);
app.use('/import', ftcEventsRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Diagnostic endpoint to check file system writability (useful for debugging production issues)
app.get('/api/health/storage', async (req, res) => {
  const uploadPath = path.resolve(process.cwd(), process.env.UPLOAD_PATH || './uploads');
  const testFile = path.join(uploadPath, `.write-test-${Date.now()}`);
  
  try {
    // Check if directory exists
    const dirExists = fs.existsSync(uploadPath);
    
    // Try to write a test file
    let writable = false;
    let writeError: string | null = null;
    try {
      fs.writeFileSync(testFile, 'test');
      fs.unlinkSync(testFile);
      writable = true;
    } catch (err: any) {
      writeError = err.message;
    }
    
    // List files in directory (if it exists)
    let fileCount = 0;
    try {
      const files = fs.readdirSync(uploadPath);
      fileCount = files.length;
    } catch (err) {
      // ignore
    }
    
    res.json({
      success: true,
      uploadPath,
      dirExists,
      writable,
      writeError,
      fileCount,
      cwd: process.cwd(),
      nodeEnv: process.env.NODE_ENV,
      platform: process.platform
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err.message,
      uploadPath
    });
  }
});

// Error handling middleware
app.use(errorHandler);

// Optionally serve a built frontend (if you want the backend to host the static site)
// The build may live in different places depending on deployment. Try multiple candidates.
const candidateFrontendPaths = [
  path.resolve(__dirname, '..', 'frontend', 'dist'), // monorepo layout during development
  path.resolve(__dirname, '..', 'dist'), // sometimes the built assets are copied alongside backend
  path.resolve(__dirname, '..', '..', 'frontend', 'dist'), // alternative layout
];

let selectedFrontendDist: string | null = null;
// Prefer candidate paths that actually contain an index.html to avoid selecting the
// backend dist directory itself which always exists but doesn't contain the SPA.
for (const p of candidateFrontendPaths) {
  try {
    const indexPath = path.join(p, 'index.html');
    if (fs.existsSync(indexPath)) {
      selectedFrontendDist = p;
      break;
    }
  } catch (err) {
    // ignore and try next
  }
}

const shouldServeFrontend = process.env.SERVE_FRONTEND === 'true' || (process.env.NODE_ENV === 'production' && !!selectedFrontendDist);
if (shouldServeFrontend) {
  if (!selectedFrontendDist) {
    logger.warn('SERVE_FRONTEND enabled or running in production but no frontend dist found. Checked paths:', candidateFrontendPaths);
  } else {
    logger.info('Serving frontend static files from:', selectedFrontendDist);
    app.use(express.static(selectedFrontendDist));

    // Serve index.html for non-API/non-upload GET routes so client-side routing works
    app.get('*', (req, res, next) => {
      if (req.method !== 'GET') return next();
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.sendFile(path.join(selectedFrontendDist as string, 'index.html'), (err) => {
        if (err) next(err);
      });
    });
  }
}

// 404 handler for API and other not-found requests
app.use('*', (req, res) => {
  res.status(404).json({ 
    success: false, 
    message: 'Route not found' 
  });
});

// Start server
const startServer = async () => {
  // Ensure uploads/logs directories exist before starting
  await ensureDirectories();
  await connectDB();
  app.listen(PORT, () => {
    logger.info(`Server running on port ${PORT}`);
    console.log(`🚀 FTC Stream Archive Backend running on http://localhost:${PORT}`);
  });
};


const shouldAutoStartServer = !process.env.VERCEL && require.main === module;

if (shouldAutoStartServer) {
  startServer().catch((error) => {
    logger.error('Failed to start server:', error);
    process.exit(1);
  });
}

export default app;
