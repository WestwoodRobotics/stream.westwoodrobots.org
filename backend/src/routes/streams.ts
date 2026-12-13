import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import Joi from 'joi';
import { StreamModel } from '../models';
import { AuthRequest, authenticateToken, requireRole } from '../middleware/auth';
import { StreamMetadata, ApiResponse, StreamQueryParams } from '../types';
import fs from 'fs';
import path from 'path';
import { canonicalSeasonName, seasonQueryValues } from '../utils/seasons';
import { r2IsConfigured, uploadToR2, uploadBufferToR2, deleteFromR2, generateR2Key, getKeyFromR2Url } from '../utils/r2';

// Resolve an absolute upload path from the process working directory so
// the same folder is used across modules (avoids src/uploads vs uploads mismatch).
const UPLOAD_PATH = path.resolve(process.cwd(), process.env.UPLOAD_PATH || './uploads');
// Ensure the uploads directory exists at startup
try {
  fs.mkdirSync(UPLOAD_PATH, { recursive: true });
  console.info('[Streams] Ensured upload path exists at', UPLOAD_PATH);
} catch (err) {
  console.warn('[Streams] Could not create upload path:', UPLOAD_PATH, (err as any)?.message ?? err);
}

const router = express.Router();

// Basic in-memory rate limiter for public uploads to reduce abuse.
// Not perfect for horizontal scaling; good enough for low-traffic testing.
const _publicUploadHits: Record<string, { count: number; resetAt: number }> = {};
const PUBLIC_UPLOAD_LIMIT = parseInt(process.env.PUBLIC_UPLOAD_RATE || '10', 10); // uploads per window
const PUBLIC_UPLOAD_WINDOW_MS = parseInt(process.env.PUBLIC_UPLOAD_WINDOW_MS || '60000', 10); // default 1 minute

function publicUploadRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = (req.ip || req.headers['x-forwarded-for'] || (req.connection && (req.connection as any).remoteAddress) || 'unknown').toString();
  const now = Date.now();
  const state = _publicUploadHits[ip] || { count: 0, resetAt: now + PUBLIC_UPLOAD_WINDOW_MS };
  if (now > state.resetAt) {
    state.count = 0;
    state.resetAt = now + PUBLIC_UPLOAD_WINDOW_MS;
  }
  state.count += 1;
  _publicUploadHits[ip] = state;
  if (state.count > PUBLIC_UPLOAD_LIMIT) {
    return res.status(429).json({ success: false, message: 'Rate limit exceeded for public uploads' });
  }
  next();
}

// Debug middleware to log file access
router.use('/uploads', (req, res, next) => {
  console.log('Accessing upload:', {
    url: req.url,
    method: req.method,
    headers: req.headers
  });
  next();
});

// Configure multer for file uploads (disk storage)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_PATH),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    let ext = '';

    if (file.fieldname === 'thumbnail') {
      // Map mime types to proper extensions for thumbnails
      const mimeToExt: { [key: string]: string } = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/gif': 'gif',
        'image/webp': 'webp'
      };
      ext = mimeToExt[file.mimetype] || 'jpg';
    } else {
      // For videos, use original extension or default to mp4
      ext = file.originalname.split('.').pop() || 'mp4';
    }

    // Clean the extension and ensure it starts with a dot
    ext = '.' + ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    cb(null, `${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024 * 1024, // 5GB max file size (for large video uploads)
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'video') {
      if (file.mimetype && file.mimetype.startsWith('video/')) {
        return cb(null, true);
      }
      return cb(new Error('Invalid file type for video. Only video files are allowed.'));
    }

    if (file.fieldname === 'thumbnail') {
      if (file.mimetype && file.mimetype.startsWith('image/')) {
        return cb(null, true);
      }
      return cb(new Error('Invalid file type for thumbnail. Only image files are allowed.'));
    }

    cb(new Error('Unexpected file field'));
  }
});

// NOTE: static serving of uploads is handled at the application level (in src/index.ts)

// Validation schema for stream metadata
const matchSchema = Joi.object({
  id: Joi.string().required(),
  startTime: Joi.string().pattern(/^\d{2}:\d{2}:\d{2}$/).required(),
  endTime: Joi.string().pattern(/^\d{2}:\d{2}:\d{2}$/).required(),
  matchNumber: Joi.number().integer().positive().required(),
  // matchType removed
  participants: Joi.array().items(
    Joi.object({
      number: Joi.number().integer().positive().required(),
      name: Joi.string().required(),
      alliance: Joi.string().valid('red', 'blue').required()
    })
  ).required(),
  scores: Joi.object({
    red: Joi.number().integer().min(0).required(),
    blue: Joi.number().integer().min(0).required()
  }).required(),
  events: Joi.array().items(
    Joi.object({
      description: Joi.string().required(),
      time: Joi.string().pattern(/^\d{2}:\d{2}:\d{2}$/).required(),
      type: Joi.string().valid(
        'match_start',
        'autonomous_start',
        'autonomous_end',
        'teleop_start',
        'endgame_start',
        'match_end',
        'score_update',
        'other'
      ).required()
    })
  ),
  winner: Joi.string().valid('red', 'blue', 'tie').optional()
});

const streamMetadataSchema = Joi.object({
  title: Joi.string().required(),
  description: Joi.string().optional(),
  eventInfo: Joi.object({
    date: Joi.date().iso().required(),
    season: Joi.string().required(),
    eventCode: Joi.string().required(),
    venue: Joi.string().required(),
    // Optional link to FTC Scout event page
    ftcScoutLink: Joi.string().uri().optional().allow('')
  }).required(),
  matches: Joi.array().items(matchSchema).default([]),
  bookmarks: Joi.array().items(
    Joi.object({
      id: Joi.string().required(),
      time: Joi.string().pattern(/^\d{2}:\d{2}:\d{2}$/).required(),
      title: Joi.string().required(),
      description: Joi.string().optional(),
      teams: Joi.array().items(
        Joi.object({
          number: Joi.number().integer().positive().required(),
          name: Joi.string().required()
        })
      ).optional(),
      type: Joi.string().optional()
    })
  ).default([]),
  hasMetadata: Joi.boolean().default(false)
});

// Wrapper to catch multer errors and return meaningful responses
const handleMulterError = (err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err) {
    console.error('[Multer Error]', err.message, err.code, err.stack);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'File too large' });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ success: false, message: 'Unexpected file field' });
    }
    // Catch filesystem errors (ENOENT, EROFS, EACCES, etc.)
    if (err.code === 'ENOENT' || err.code === 'EROFS' || err.code === 'EACCES') {
      return res.status(500).json({ 
        success: false, 
        message: 'Server storage error - cannot write files',
        error: err.message 
      });
    }
    return res.status(500).json({ 
      success: false, 
      message: 'File upload error', 
      error: err.message 
    });
  }
  next();
};

// Upload stream endpoint (accepts optional thumbnail)
router.post('/upload', authenticateToken, requireRole(['uploader', 'admin']), (req, res, next) => {
  upload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 }
  ])(req, res, (err) => handleMulterError(err, req, res, next));
}, async (req: AuthRequest, res) => {
  try {
    // multer stores files under req.files when using .fields()
    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    if (!files || !files.video || files.video.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Video file is required'
      });
    }

    if (!req.body.metadata) {
      return res.status(400).json({
        success: false,
        message: 'Metadata is required'
      });
    }

    // Parse and validate metadata
    let metadata;
    try {
      metadata = JSON.parse(req.body.metadata);
      console.log('Received metadata:', JSON.stringify(metadata, null, 2));
    } catch (error) {
      console.error('Failed to parse metadata:', error);
      return res.status(400).json({
        success: false,
        message: 'Invalid JSON metadata',
        error: error instanceof Error ? error.message : 'Failed to parse JSON'
      });
    }

    const { error, value } = streamMetadataSchema.validate(metadata, {
      abortEarly: false,
      debug: true
    });
    if (!error) {
      value.eventInfo.season = canonicalSeasonName(value.eventInfo.season, value.eventInfo.date);
    }
    if (error) {
      console.error('Validation error details:', error.details);
      return res.status(400).json({
        success: false,
        message: 'Metadata validation error',
        errors: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))
      });
    }

    // Generate unique ID and create URLs from saved files
    const streamId = uuidv4();
    const videoFile = files!.video[0];

    // Compute a URL-safe slug from title (fallback to eventCode + id)
    const slugify = (s: string) => {
      return s.toString().toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 150);
    };

    const baseTitle = (value.title || `${value.eventInfo.eventCode || 'stream'}-${streamId}`).toString();
    let desiredSlug = slugify(baseTitle);

    // Ensure slug uniqueness in DB
    let slugCollision = await StreamModel.findOne({ slug: desiredSlug }).lean();
    if (slugCollision) {
      desiredSlug = `${desiredSlug}-${Date.now()}`;
    }

    const fsPromises = require('fs').promises;
    const pathModule = require('path');

    // Compute file basename for the video
    const videoExt = (videoFile.originalname || videoFile.filename || 'video').split('.').pop() || 'mp4';
    let finalVideoBasename = `${desiredSlug}.${videoExt}`;
    let videoUrl: string;
    let thumbnailUrl: string | undefined;

    // Check if R2 is configured - use it for large video storage
    if (r2IsConfigured()) {
      console.log('[Upload] R2 is configured, uploading video to R2...');
      
      // Upload video to R2
      const videoKey = generateR2Key('videos', `${desiredSlug}.${videoExt}`, value.eventInfo.eventCode);
      const localVideoPath = pathModule.join(UPLOAD_PATH, videoFile.filename);
      
      try {
        videoUrl = await uploadToR2(localVideoPath, videoKey, videoFile.mimetype);
        console.log(`[Upload] Video uploaded to R2: ${videoUrl}`);
        
        // Clean up local video file after successful R2 upload
        try {
          await fsPromises.unlink(localVideoPath);
          console.log('[Upload] Local video file cleaned up');
        } catch (cleanupErr) {
          console.warn('[Upload] Could not delete local video file:', cleanupErr);
        }
      } catch (r2Err) {
        console.error('[Upload] R2 upload failed, falling back to local storage:', r2Err);
        // Fallback to local storage
        let finalVideoPath = pathModule.join(UPLOAD_PATH, finalVideoBasename);
        try {
          try {
            await fsPromises.access(finalVideoPath);
            finalVideoBasename = `${desiredSlug}-${Date.now()}.${videoExt}`;
            finalVideoPath = pathModule.join(UPLOAD_PATH, finalVideoBasename);
          } catch (e) {
            // doesn't exist, ok
          }
          await fsPromises.rename(localVideoPath, finalVideoPath);
        } catch (err) {
          console.warn('Could not rename video file, keeping original filename', err);
          finalVideoBasename = videoFile.filename;
        }
        videoUrl = `/uploads/${finalVideoBasename}`;
      }

      // Upload thumbnail to R2 if provided
      if (files!.thumbnail && files!.thumbnail.length > 0) {
        const thumbFile = files!.thumbnail[0];
        const mimeToExt: { [key: string]: string } = {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/gif': 'gif',
          'image/webp': 'webp'
        };
        const thumbExt = mimeToExt[thumbFile.mimetype] || 'jpg';
        const thumbKey = generateR2Key('thumbnails', `${desiredSlug}.thumb.${thumbExt}`, value.eventInfo.eventCode);
        const localThumbPath = pathModule.join(UPLOAD_PATH, thumbFile.filename);
        
        try {
          thumbnailUrl = await uploadToR2(localThumbPath, thumbKey, thumbFile.mimetype);
          console.log(`[Upload] Thumbnail uploaded to R2: ${thumbnailUrl}`);
          
          // Clean up local thumbnail file
          try {
            await fsPromises.unlink(localThumbPath);
          } catch (cleanupErr) {
            console.warn('[Upload] Could not delete local thumbnail file:', cleanupErr);
          }
        } catch (r2ThumbErr) {
          console.warn('[Upload] R2 thumbnail upload failed, using local:', r2ThumbErr);
          // Fallback to local
          let finalThumbBasename = `${desiredSlug}.thumb.${thumbExt}`;
          let finalThumbPath = pathModule.join(UPLOAD_PATH, finalThumbBasename);
          try {
            try {
              await fsPromises.access(finalThumbPath);
              finalThumbBasename = `${desiredSlug}.thumb-${Date.now()}.${thumbExt}`;
              finalThumbPath = pathModule.join(UPLOAD_PATH, finalThumbBasename);
            } catch (e) {}
            await fsPromises.rename(localThumbPath, finalThumbPath);
          } catch (err) {
            finalThumbBasename = thumbFile.filename;
          }
          thumbnailUrl = `/uploads/${finalThumbBasename}`;
        }
      }
    } else {
      // Local storage fallback (original behavior)
      console.log('[Upload] R2 not configured, using local storage...');
      let finalVideoPath = pathModule.join(UPLOAD_PATH, finalVideoBasename);

      // Rename the uploaded video file to use slug-based name
      try {
        // If target exists, append timestamp
        try {
          await fsPromises.access(finalVideoPath);
          finalVideoBasename = `${desiredSlug}-${Date.now()}.${videoExt}`;
          finalVideoPath = pathModule.join(UPLOAD_PATH, finalVideoBasename);
        } catch (e) {
          // doesn't exist, ok
        }
        await fsPromises.rename(pathModule.join(UPLOAD_PATH, videoFile.filename), finalVideoPath);
      } catch (err) {
        console.warn('Could not rename video file to slug-based name, keeping original filename', err);
        finalVideoBasename = videoFile.filename;
      }

      videoUrl = `/uploads/${finalVideoBasename}`;

      if (files!.thumbnail && files!.thumbnail.length > 0) {
        const thumbFile = files!.thumbnail[0];
        const mimeToExt: { [key: string]: string } = {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/gif': 'gif',
          'image/webp': 'webp'
        };
        const thumbExt = mimeToExt[thumbFile.mimetype] || 'jpg';
        
        let finalThumbBasename = `${desiredSlug}.thumb.${thumbExt}`;
        let finalThumbPath = pathModule.join(UPLOAD_PATH, finalThumbBasename);

        try {
          try {
            await fsPromises.access(finalThumbPath);
            finalThumbBasename = `${desiredSlug}.thumb-${Date.now()}.${thumbExt}`;
            finalThumbPath = pathModule.join(UPLOAD_PATH, finalThumbBasename);
          } catch (e) {}
          await fsPromises.rename(pathModule.join(UPLOAD_PATH, thumbFile.filename), finalThumbPath);
          console.log('Thumbnail saved:', finalThumbPath);
        } catch (err) {
          console.warn('Could not rename thumbnail file to slug-based name, keeping original filename', err);
          finalThumbBasename = thumbFile.filename;
        }
        thumbnailUrl = `/uploads/${finalThumbBasename}`;
      }
    }

    // Create stream document
    const streamData: Partial<StreamMetadata> = {
      id: streamId,
      slug: desiredSlug,
      videoUrl,
      thumbnailUrl,
      title: value.title || 'Untitled Stream',
      description: value.description,
      uploadDate: new Date(),
      uploaderId: req.user!.id,
      eventInfo: value.eventInfo,
      matches: value.matches || [],
      bookmarks: value.bookmarks || [],
      hasMetadata: value.matches?.length > 0
    };

    const stream = new StreamModel(streamData);
    await stream.save();

    const response: ApiResponse = {
      success: true,
      message: 'Stream uploaded successfully',
      data: {
        id: stream.id,
        slug: stream.slug,
        videoUrl: stream.videoUrl,
        thumbnailUrl: stream.thumbnailUrl,
        eventCode: stream.eventInfo.eventCode,
        date: stream.eventInfo.date
      }
    };

    res.status(201).json(response);
  } catch (error: any) {
    console.error('Upload error:', error);
    console.error('Upload error stack:', error?.stack);
    res.status(500).json({
      success: false,
      message: 'Upload failed',
      error: error?.message || 'Unknown error',
      details: process.env.NODE_ENV !== 'production' ? error?.stack : undefined
    });
  }
});

// Public upload endpoint (disabled by default). Enable with ENABLE_PUBLIC_UPLOADS=true.
// Optionally require a secret header 'x-public-upload-secret' matching PUBLIC_UPLOAD_SECRET.
router.post('/upload-public', publicUploadRateLimit, (req, res, next) => {
  upload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 }
  ])(req, res, (err) => handleMulterError(err, req, res, next));
}, async (req, res) => {
  try {
    if (process.env.ENABLE_PUBLIC_UPLOADS !== 'true') {
      return res.status(403).json({ success: false, message: 'Public uploads are disabled' });
    }

    const publicSecret = process.env.PUBLIC_UPLOAD_SECRET;
    if (publicSecret && (req.headers['x-public-upload-secret'] || req.query.secret) !== publicSecret) {
      return res.status(403).json({ success: false, message: 'Invalid public upload secret' });
    }

    // multer stores files under req.files when using .fields()
    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    if (!files || !files.video || files.video.length === 0) {
      return res.status(400).json({ success: false, message: 'Video file is required' });
    }

    if (!req.body.metadata) {
      return res.status(400).json({ success: false, message: 'Metadata is required' });
    }

    // Reuse the same metadata parsing/validation as authenticated upload
    let metadata;
    try {
      metadata = JSON.parse(req.body.metadata);
      console.log('Received public upload metadata:', JSON.stringify(metadata, null, 2));
    } catch (error) {
      console.error('Failed to parse public upload metadata:', error);
      return res.status(400).json({ success: false, message: 'Invalid JSON metadata', error: error instanceof Error ? error.message : 'Failed to parse JSON' });
    }

    const { error, value } = streamMetadataSchema.validate(metadata, { abortEarly: false, debug: true });
    if (error) {
      console.error('Public upload metadata validation error:', error.details);
      return res.status(400).json({ success: false, message: 'Metadata validation error', errors: error.details.map((d: any) => ({ field: d.path.join('.'), message: d.message })) });
    }
    value.eventInfo.season = canonicalSeasonName(value.eventInfo.season, value.eventInfo.date);

    // We'll largely replicate the logic from the authenticated upload handler but mark uploader as 'public'
    const streamId = uuidv4();
    const videoFile = files!.video[0];
    const slugify = (s: string) => s.toString().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 150);
    const baseTitle = (value.title || `${value.eventInfo.eventCode || 'stream'}-${streamId}`).toString();
    let desiredSlug = slugify(baseTitle);

    let slugCollision = await StreamModel.findOne({ slug: desiredSlug }).lean();
    if (slugCollision) {
      desiredSlug = `${desiredSlug}-${Date.now()}`;
    }

    const fsPromises = require('fs').promises;
    const pathLib = require('path');

    // Compute file basename for the video
    const videoExt = (videoFile.originalname || videoFile.filename || 'video').split('.').pop() || 'mp4';
    let finalVideoBasename = `${desiredSlug}.${videoExt}`;
    let videoUrl: string;
    let thumbnailUrl: string | undefined;

    // Check if R2 is configured - use it for large video storage
    if (r2IsConfigured()) {
      console.log('[Public Upload] R2 is configured, uploading video to R2...');
      
      // Upload video to R2
      const videoKey = generateR2Key('videos', `${desiredSlug}.${videoExt}`, value.eventInfo.eventCode);
      const localVideoPath = pathLib.join(UPLOAD_PATH, videoFile.filename);
      
      try {
        videoUrl = await uploadToR2(localVideoPath, videoKey, videoFile.mimetype);
        console.log(`[Public Upload] Video uploaded to R2: ${videoUrl}`);
        
        // Clean up local video file
        try {
          await fsPromises.unlink(localVideoPath);
        } catch (cleanupErr) {
          console.warn('[Public Upload] Could not delete local video file:', cleanupErr);
        }
      } catch (r2Err) {
        console.error('[Public Upload] R2 upload failed, falling back to local:', r2Err);
        let finalVideoPath = pathLib.join(UPLOAD_PATH, finalVideoBasename);
        try {
          try { await fsPromises.access(finalVideoPath); finalVideoBasename = `${desiredSlug}-${Date.now()}.${videoExt}`; finalVideoPath = pathLib.join(UPLOAD_PATH, finalVideoBasename); } catch (e) {}
          await fsPromises.rename(localVideoPath, finalVideoPath);
        } catch (err) {
          finalVideoBasename = videoFile.filename;
        }
        videoUrl = `/uploads/${finalVideoBasename}`;
      }

      // Upload thumbnail to R2 if provided
      if (files!.thumbnail && files!.thumbnail.length > 0) {
        const thumbFile = files!.thumbnail[0];
        const mimeToExt: { [key: string]: string } = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };
        const thumbExt = mimeToExt[thumbFile.mimetype] || 'jpg';
        const thumbKey = generateR2Key('thumbnails', `${desiredSlug}.thumb.${thumbExt}`, value.eventInfo.eventCode);
        const localThumbPath = pathLib.join(UPLOAD_PATH, thumbFile.filename);
        
        try {
          thumbnailUrl = await uploadToR2(localThumbPath, thumbKey, thumbFile.mimetype);
          try { await fsPromises.unlink(localThumbPath); } catch (cleanupErr) {}
        } catch (r2ThumbErr) {
          console.warn('[Public Upload] R2 thumbnail upload failed, using local:', r2ThumbErr);
          let finalThumbBasename = `${desiredSlug}.thumb.${thumbExt}`;
          let finalThumbPath = pathLib.join(UPLOAD_PATH, finalThumbBasename);
          try {
            try { await fsPromises.access(finalThumbPath); finalThumbBasename = `${desiredSlug}.thumb-${Date.now()}.${thumbExt}`; finalThumbPath = pathLib.join(UPLOAD_PATH, finalThumbBasename); } catch (e) {}
            await fsPromises.rename(localThumbPath, finalThumbPath);
          } catch (err) {
            finalThumbBasename = thumbFile.filename;
          }
          thumbnailUrl = `/uploads/${finalThumbBasename}`;
        }
      }
    } else {
      // Local storage fallback
      console.log('[Public Upload] R2 not configured, using local storage...');
      let finalVideoPath = pathLib.join(UPLOAD_PATH, finalVideoBasename);

      try {
        try { await fsPromises.access(finalVideoPath); finalVideoBasename = `${desiredSlug}-${Date.now()}.${videoExt}`; finalVideoPath = pathLib.join(UPLOAD_PATH, finalVideoBasename); } catch (e) {}
        await fsPromises.rename(pathLib.join(UPLOAD_PATH, videoFile.filename), finalVideoPath);
      } catch (err) {
        console.warn('Could not rename public-upload video file to slug-based name, keeping original filename', err);
        finalVideoBasename = videoFile.filename;
      }

      videoUrl = `/uploads/${finalVideoBasename}`;

      if (files!.thumbnail && files!.thumbnail.length > 0) {
        const thumbFile = files!.thumbnail[0];
        const mimeToExt: { [key: string]: string } = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };
        const thumbExt = mimeToExt[thumbFile.mimetype] || 'jpg';
        let finalThumbBasename = `${desiredSlug}.thumb.${thumbExt}`;
        let finalThumbPath = pathLib.join(UPLOAD_PATH, finalThumbBasename);

        try {
          try { await fsPromises.access(finalThumbPath); finalThumbBasename = `${desiredSlug}.thumb-${Date.now()}.${thumbExt}`; finalThumbPath = pathLib.join(UPLOAD_PATH, finalThumbBasename); } catch (e) {}
          await fsPromises.rename(pathLib.join(UPLOAD_PATH, thumbFile.filename), finalThumbPath);
        } catch (err) {
          console.warn('Could not rename public thumbnail file to slug-based name, keeping original filename', err);
          finalThumbBasename = thumbFile.filename;
        }
        thumbnailUrl = `/uploads/${finalThumbBasename}`;
      }
    }

    const streamData: Partial<any> = {
      id: streamId,
      slug: desiredSlug,
      videoUrl,
      thumbnailUrl,
      title: value.title || 'Untitled Stream',
      description: value.description,
      uploadDate: new Date(),
      uploaderId: 'public',
      eventInfo: value.eventInfo,
      matches: value.matches || [],
      bookmarks: value.bookmarks || [],
      hasMetadata: value.matches?.length > 0
    };

    const stream = new StreamModel(streamData);
    await stream.save();

    const response: ApiResponse = {
      success: true,
      message: 'Public stream uploaded successfully',
      data: {
        id: stream.id,
        slug: stream.slug,
        videoUrl: stream.videoUrl,
        thumbnailUrl: stream.thumbnailUrl,
        eventCode: stream.eventInfo.eventCode,
        date: stream.eventInfo.date
      }
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Public upload error:', error);
    res.status(500).json({ success: false, message: 'Public upload failed' });
  }
});

// Get streams with filtering and pagination
router.get('/', async (req, res) => {
  try {
    const {
      season,
      team,
      alliance,
      matchType,
      eventCode,
      venue,
      description,
      sortBy = 'date',
      sortDir = 'desc',
      page = 1,
      limit = 20,
      search
    } = req.query as StreamQueryParams;

    // Build query
    const query: any = {};

    if (season) query['eventInfo.season'] = { $in: seasonQueryValues(season) };
    if (eventCode) query['eventInfo.eventCode'] = new RegExp(eventCode, 'i');
    if (venue) query['eventInfo.venue'] = new RegExp(venue, 'i');
    if (description) query['description'] = new RegExp(description, 'i');

    // Match type query removed

    if (team) {
      const teamNumber = parseInt(team);
      if (!isNaN(teamNumber)) {
        query.$or = [
          { 'matches.participants.number': teamNumber },
          { 'bookmarks.teams.number': teamNumber }
        ];
      }
    }

    if (alliance) {
      const allianceTeams = alliance.split(',')
        .map(t => parseInt(t.trim()))
        .filter(t => !isNaN(t));
      if (allianceTeams.length > 0) {
        // Look for matches where all these teams appear with the same alliance color
        query['matches'] = {
          $elemMatch: {
            'participants': {
              $all: allianceTeams.map(number => ({
                $elemMatch: {
                  number,
                  alliance: { $in: ['red', 'blue'] }
                }
              }))
            }
          }
        };
      }
    }

    if (search) {
      query.$text = { $search: search };
    }

    // Build sort object
    const sort: any = {};
    if (sortBy === 'date') {
      sort['eventInfo.date'] = sortDir === 'asc' ? 1 : -1;
    } else if (sortBy === 'points') {
      // For points, we'll sort by the highest match score in the stream
      sort['matches.alliances.score'] = sortDir === 'asc' ? 1 : -1;
    }

    // Calculate pagination
    const skip = (parseInt(page.toString()) - 1) * parseInt(limit.toString());

    // Execute query
    const streams = await StreamModel.find(query)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit.toString()))
      .select('-__v');

    const total = await StreamModel.countDocuments(query);

    const response: ApiResponse = {
      success: true,
      message: 'Streams retrieved successfully',
      data: {
        streams,
        pagination: {
          page: parseInt(page.toString()),
          limit: parseInt(limit.toString()),
          total,
          pages: Math.ceil(total / parseInt(limit.toString()))
        }
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get streams error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve streams'
    });
  }
});

// Get single stream by ID
router.get('/:id', async (req, res) => {
  try {
    // Allow lookup by id or slug for friendly URLs
    const lookup = req.params.id;
    const stream = await StreamModel.findOne({ $or: [{ id: lookup }, { slug: lookup }] });
    
    if (!stream) {
      return res.status(404).json({
        success: false,
        message: 'Stream not found'
      });
    }

    const response: ApiResponse = {
      success: true,
      message: 'Stream retrieved successfully',
      data: stream
    };

    res.json(response);
  } catch (error) {
    console.error('Get stream error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve stream'
    });
  }
});

// Delete stream (admin only)
router.delete('/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
  // Allow delete by id or slug
  const stream = await StreamModel.findOne({ $or: [{ id: req.params.id }, { slug: req.params.id }] });
    
    if (!stream) {
      return res.status(404).json({
        success: false,
        message: 'Stream not found'
      });
    }

    // Prepare to delete video and metadata files
    const fsPromises = require('fs').promises;
    const pathModule = require('path');
    const uploadPath = process.env.UPLOAD_PATH || './uploads';

    // Helper to get basename from possible absolute URL or root-relative path
    const getBasenameFromUrl = (u: string | undefined) => {
      if (!u) return '';
      try {
        if (u.startsWith('http://') || u.startsWith('https://')) {
          const parsed = new URL(u);
          return pathModule.basename(parsed.pathname);
        }
      } catch (err) {
        // ignore and fallback to manual handling
      }
      // handle root-relative (/uploads/...) or relative paths
      return pathModule.basename(u);
    };

    // Check if video is stored in R2 and delete from R2 if so
    const videoUrl = stream.videoUrl as string | undefined;
    const thumbnailUrl = stream.thumbnailUrl as string | undefined;
    
    if (videoUrl && r2IsConfigured()) {
      const videoR2Key = getKeyFromR2Url(videoUrl);
      if (videoR2Key) {
        try {
          await deleteFromR2(videoR2Key);
          console.log(`[Delete] Deleted video from R2: ${videoR2Key}`);
        } catch (r2Err) {
          console.warn(`[Delete] Could not delete video from R2:`, r2Err);
        }
      }
    }
    
    if (thumbnailUrl && r2IsConfigured()) {
      const thumbR2Key = getKeyFromR2Url(thumbnailUrl);
      if (thumbR2Key) {
        try {
          await deleteFromR2(thumbR2Key);
          console.log(`[Delete] Deleted thumbnail from R2: ${thumbR2Key}`);
        } catch (r2Err) {
          console.warn(`[Delete] Could not delete thumbnail from R2:`, r2Err);
        }
      }
    }

    // Also try to delete local files (for backwards compatibility or fallback storage)
    const videoBasename = getBasenameFromUrl(videoUrl);
    const videoPath = videoBasename ? pathModule.join(uploadPath, videoBasename) : null;
    const metadataPath = videoBasename ? pathModule.join(uploadPath, `${videoBasename}.json`) : null;

    // Determine thumbnail basename: prefer explicit thumbnailUrl, else legacy video.thumb.jpg
    let thumbnailBasename = '';
    if (thumbnailUrl) {
      thumbnailBasename = getBasenameFromUrl(thumbnailUrl);
    } else if (videoBasename) {
      thumbnailBasename = `${videoBasename}.thumb.jpg`;
    }
    const thumbnailPath = thumbnailBasename ? pathModule.join(uploadPath, thumbnailBasename) : null;

    const filesToDelete = [videoPath, metadataPath, thumbnailPath].filter(Boolean) as string[];

    for (const filePath of filesToDelete) {
      try {
        await fsPromises.unlink(filePath);
        console.info(`Deleted local file: ${filePath}`);
      } catch (err: any) {
        // If file doesn't exist, ignore. Otherwise warn.
        if (err && err.code === 'ENOENT') {
          // file already missing; ignore
        } else {
          console.warn(`Warning: Could not delete file ${filePath}:`, err && err.message ? err.message : err);
        }
      }
    }

    // Delete the database record (by id or slug)
    await StreamModel.findOneAndDelete({ $or: [{ id: req.params.id }, { slug: req.params.id }] });

    const response: ApiResponse = {
      success: true,
      message: 'Stream and associated files deleted successfully'
    };

    res.json(response);
  } catch (error) {
    console.error('Delete stream error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete stream'
    });
  }
});

// Update stream metadata (admin only)
router.patch('/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    // Allow update by id or slug
    const stream = await StreamModel.findOne({ $or: [{ id: req.params.id }, { slug: req.params.id }] });
    if (!stream) {
      return res.status(404).json({ success: false, message: 'Stream not found' });
    }

    if (!req.body.metadata) {
      return res.status(400).json({ success: false, message: 'Metadata is required' });
    }

    let metadata;
    try {
      metadata = typeof req.body.metadata === 'string' ? JSON.parse(req.body.metadata) : req.body.metadata;
      console.log('Received metadata:', JSON.stringify(metadata, null, 2));
    } catch (error) {
      console.error('Failed to parse metadata:', error);
      return res.status(400).json({ success: false, message: 'Invalid JSON metadata' });
    }

    // Get existing stream first
      const existingStream = await StreamModel.findOne({ $or: [{ id: req.params.id }, { slug: req.params.id }] }).lean();
    if (!existingStream) {
      return res.status(404).json({ success: false, message: 'Stream not found' });
    }

    // Start with existing data and merge with new metadata
    // Validate the incoming metadata against our schema first
    const { error: validationError } = streamMetadataSchema.validate(metadata);
    if (validationError) {
      console.error('Metadata validation error:', validationError);
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid metadata format', 
        error: validationError.details[0].message 
      });
    }

    if (metadata.eventInfo) {
      metadata.eventInfo.season = canonicalSeasonName(metadata.eventInfo.season, metadata.eventInfo.date);
    }

    const sanitized = {
      ...existingStream,
      ...metadata,
      // Preserve critical fields from existing stream
      id: existingStream.id,
      videoUrl: existingStream.videoUrl,
      uploadDate: existingStream.uploadDate,
      uploaderId: existingStream.uploaderId,
    };
    
    // Remove MongoDB specific fields
    delete sanitized._id;
    delete sanitized.__v;

    // If matches array provided, derive hasMetadata flag unless explicitly set
    if (sanitized.hasMetadata === undefined && Array.isArray(sanitized.matches)) {
      sanitized.hasMetadata = sanitized.matches.length > 0;
    }

  // Apply update
  console.info(`Applying metadata update for stream ${req.params.id}:`, JSON.stringify(sanitized));
  const updated = await StreamModel.findOneAndUpdate(
    { id: existingStream.id }, 
    { $set: sanitized }, 
    { new: true, runValidators: true }
  ).lean();
  
  if (!updated) {
    console.error(`No document found for stream ${req.params.id} after update`);
    return res.status(404).json({ success: false, message: 'Stream not found after update' });
  }

  console.info(`Successfully updated stream ${req.params.id}`);
  res.json({ success: true, message: 'Stream metadata updated', data: updated });
  } catch (error) {
    console.error('Update stream error:', error);
    res.status(500).json({ success: false, message: 'Failed to update stream' });
  }
});

export default router;
