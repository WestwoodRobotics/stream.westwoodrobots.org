import express from 'express';
import jwt from 'jsonwebtoken';
import Joi from 'joi';
import crypto from 'crypto';
import { AuthRequest, authenticateToken, requireRole } from '../middleware/auth';
import { AuthResponse, ApiResponse } from '../types';

const router = express.Router();

// Validation schema for PIN login
const loginSchema = Joi.object({
  pin: Joi.string().min(4).required(),
});

// Helper function to hash a PIN using SHA-256
const hashPin = (pin: string): string => {
  return crypto.createHash('sha256').update(pin).digest('hex');
};

// Login endpoint (PIN-based). ADMIN_PIN_HASHES should be provided as a comma-separated
// list of SHA-256 hashed PINs in the environment (e.g. ADMIN_PIN_HASHES=abc123...,def456...).
// All PINs are stored and compared as SHA-256 hashes for security.
// Default admin PIN is 7890 (hash: 6a95bbab63d587b596398c4bd7e91a132f24032d2007d107e5ea71967724b092)
router.post('/login', async (req, res) => {
  try {
    console.log('Login attempt received:', { body: req.body });
    
    const { error, value } = loginSchema.validate(req.body);
    if (error) {
      console.log('Validation error:', error.details[0].message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        error: error.details[0].message,
      });
    }

    const { pin } = value;
    console.log('Validating PIN...');

    // Get hashed PINs from environment variable
    // Default to hash of 7890 if not configured
    const defaultHash = '6a95bbab63d587b596398c4bd7e91a132f24032d2007d107e5ea71967724b092'; // SHA-256 of "7890"
    const rawHashes = (process.env.ADMIN_PIN_HASHES || defaultHash)
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    
    console.log('Configured admin PIN entries count:', rawHashes.length);

    if (rawHashes.length === 0) {
      console.log('No admin PINs configured!');
      return res.status(500).json({
        success: false,
        message: 'No admin pins configured on the server',
      });
    }

    // Hash the provided PIN and compare against stored hashes
    const providedPinHash = hashPin(pin);
    let matchIndex = -1;
    
    for (let i = 0; i < rawHashes.length; i++) {
      const storedHash = rawHashes[i];
      // Compare SHA-256 hashes (case-insensitive for hex comparison)
      if (storedHash.toLowerCase() === providedPinHash.toLowerCase()) {
        matchIndex = i;
        break;
      }
    }

    if (matchIndex === -1) {
      console.log('PIN validation failed - hash mismatch');
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // Successful PIN login; issue token with admin role. Use a deterministic id per-pin.
    const id = `admin-${matchIndex}`;
    const role = 'admin';

  const secret = process.env.JWT_SECRET || 'fallback-secret-key';
  const token = jwt.sign({ id, email: '', role }, secret, { expiresIn: '7d' });

    const response: AuthResponse = {
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id,
          email: '',
          role,
        },
      },
    };

    res.json(response);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed',
    });
  }
});

// Get current user profile
router.get('/profile', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const response: ApiResponse = {
      success: true,
      message: 'Profile retrieved successfully',
      data: {
        id: req.user!.id,
        email: req.user!.email,
        role: req.user!.role
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile'
    });
  }
});

// (users list endpoint removed — registration/users are managed outside this app)

export default router;
