/**
 * Cloudflare R2 Storage Utility
 * R2 uses S3-compatible API so we use the AWS SDK
 */

import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import fs from 'fs';
import path from 'path';

// R2 configuration - read fresh from environment each time to support dynamic config
const getR2Config = () => ({
  accountId: process.env.R2_ACCOUNT_ID,
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  bucketName: process.env.R2_BUCKET_NAME,
  publicUrl: process.env.R2_PUBLIC_URL,
});

// Check if R2 is configured
export function r2IsConfigured(): boolean {
  const config = getR2Config();
  const configured = !!(config.accountId && config.accessKeyId && config.secretAccessKey && config.bucketName);
  
  // Log configuration status on first check
  if (!configured) {
    console.warn('[R2] R2 is NOT configured. Missing env vars:', {
      R2_ACCOUNT_ID: config.accountId ? '✓ set' : '✗ missing',
      R2_ACCESS_KEY_ID: config.accessKeyId ? '✓ set' : '✗ missing',
      R2_SECRET_ACCESS_KEY: config.secretAccessKey ? '✓ set' : '✗ missing',
      R2_BUCKET_NAME: config.bucketName ? '✓ set' : '✗ missing',
      R2_PUBLIC_URL: config.publicUrl ? '✓ set' : '(optional, missing)',
    });
  } else {
    console.log('[R2] R2 is configured:', {
      accountId: config.accountId?.slice(0, 8) + '...',
      bucket: config.bucketName,
      publicUrl: config.publicUrl || '(not set)',
    });
  }
  
  return configured;
}

// Create S3 client for R2
const createR2Client = (): S3Client | null => {
  const config = getR2Config();
  if (!config.accountId || !config.accessKeyId || !config.secretAccessKey) {
    return null;
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
};

let r2Client: S3Client | null = null;

const getR2Client = (): S3Client | null => {
  const config = getR2Config();
  // Recreate client if config changed
  if (!r2Client && config.accountId && config.accessKeyId && config.secretAccessKey) {
    r2Client = createR2Client();
  }
  return r2Client;
};

/**
 * Build the public URL for an R2 object
 */
const buildPublicUrl = (key: string): string => {
  const config = getR2Config();
  if (config.publicUrl) {
    return `${config.publicUrl.replace(/\/$/, '')}/${key}`;
  }
  // Fallback - this won't work unless bucket has public access
  return `https://${config.bucketName}.${config.accountId}.r2.cloudflarestorage.com/${key}`;
};

/**
 * Upload a file to R2 from local disk
 * Uses multipart upload for files > 100MB for reliability
 * @param localFilePath - Local file path to upload
 * @param key - R2 object key (path in bucket)
 * @param contentType - MIME type of the file
 * @returns Public URL of the uploaded file
 */
export async function uploadToR2(
  localFilePath: string,
  key: string,
  contentType?: string
): Promise<string> {
  const config = getR2Config();
  const client = getR2Client();
  if (!client || !config.bucketName) {
    throw new Error('R2 not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME.');
  }

  const fileStream = fs.createReadStream(localFilePath);
  const fileStats = fs.statSync(localFilePath);
  const fileSizeMB = fileStats.size / (1024 * 1024);

  console.log(`[R2] Uploading ${key} (${fileSizeMB.toFixed(2)} MB)...`);

  // Use multipart upload for large files (> 100MB)
  if (fileStats.size > 100 * 1024 * 1024) {
    const upload = new Upload({
      client,
      params: {
        Bucket: config.bucketName,
        Key: key,
        Body: fileStream,
        ContentType: contentType,
      },
      // 100MB parts for large files
      partSize: 100 * 1024 * 1024,
      // Upload up to 4 parts concurrently
      queueSize: 4,
    });

    upload.on('httpUploadProgress', (progress) => {
      const percent = progress.loaded && progress.total 
        ? ((progress.loaded / progress.total) * 100).toFixed(1)
        : '?';
      console.log(`[R2] Upload progress: ${percent}%`);
    });

    await upload.done();
  } else {
    // Simple upload for smaller files
    const command = new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: fileStream,
      ContentType: contentType,
    });

    await client.send(command);
  }

  const publicUrl = buildPublicUrl(key);
  console.log(`[R2] Upload complete: ${publicUrl}`);
  return publicUrl;
}

/**
 * Upload a buffer directly to R2 (for smaller files like thumbnails)
 */
export async function uploadBufferToR2(
  buffer: Buffer,
  key: string,
  contentType?: string
): Promise<string> {
  const config = getR2Config();
  const client = getR2Client();
  if (!client || !config.bucketName) {
    throw new Error('R2 not configured');
  }

  console.log(`[R2] Uploading buffer ${key} (${(buffer.length / 1024).toFixed(2)} KB)...`);

  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  });

  await client.send(command);

  const publicUrl = buildPublicUrl(key);
  console.log(`[R2] Buffer upload complete: ${publicUrl}`);
  return publicUrl;
}

/**
 * Delete a file from R2
 */
export async function deleteFromR2(key: string): Promise<void> {
  const config = getR2Config();
  const client = getR2Client();
  if (!client || !config.bucketName) {
    throw new Error('R2 not configured');
  }

  console.log(`[R2] Deleting ${key}...`);

  const command = new DeleteObjectCommand({
    Bucket: config.bucketName,
    Key: key,
  });

  await client.send(command);
  console.log(`[R2] Deleted ${key}`);
}

/**
 * Extract R2 key from a public URL
 */
export function getKeyFromR2Url(url: string): string | null {
  if (!url) return null;
  
  const config = getR2Config();
  
  // Handle configured R2 public URL format
  if (config.publicUrl && url.startsWith(config.publicUrl)) {
    return url.replace(config.publicUrl.replace(/\/$/, '') + '/', '');
  }
  
  // Handle direct R2 URL format
  const r2UrlPattern = /r2\.cloudflarestorage\.com\/(.+)$/;
  const match = url.match(r2UrlPattern);
  if (match) {
    return match[1];
  }

  // Handle r2.dev public URLs
  const r2DevPattern = /\.r2\.dev\/(.+)$/;
  const devMatch = url.match(r2DevPattern);
  if (devMatch) {
    return devMatch[1];
  }

  return null;
}

/**
 * Generate a unique key for an upload
 * Structure: videos/videoname/videoname.mp4 or thumbnails/videoname/videoname.jpg
 */
export function generateR2Key(
  type: 'videos' | 'thumbnails',
  filename: string,
  _eventCode?: string // kept for backwards compatibility but not used in new structure
): string {
  // Extract the base name without extension
  const parts = filename.split('.');
  const ext = parts.pop() || 'mp4';
  const baseName = parts.join('.').replace(/[^a-zA-Z0-9-]/g, '_');
  
  // Structure: videos/videoname/videoname.mp4
  return `${type}/${baseName}/${baseName}.${ext}`;
}
