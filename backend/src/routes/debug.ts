import { Router } from 'express';
const router = Router();

// Dev-only debug endpoint to inspect key environment variables at runtime.
// Returns whether FTC_API_TOKEN is set (redacted) and the resolved UPLOAD_PATH.
// NOTE: This endpoint should NOT be enabled in production. It is intended for
// local development troubleshooting only.
router.get('/env', (req, res) => {
  try {
    const token = process.env.FTC_API_TOKEN || process.env.FTC_API_KEY || null;
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const nodeEnv = process.env.NODE_ENV || 'development';

    // Redact token for safety
    const tokenPreview = token ? `${token.toString().substring(0, 8)}... (len=${token.toString().length})` : null;

    res.json({
      success: true,
      data: {
        nodeEnv,
        ftcApiTokenPresent: !!token,
        ftcApiTokenPreview: tokenPreview,
        uploadPath
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to read env', error: (err as any)?.message || String(err) });
  }
});

export default router;
