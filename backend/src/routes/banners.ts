import { Router, Request, Response } from 'express';
import { BannerModel } from '../models';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// GET /api/banners - Get all banners (public)
router.get('/', async (req: Request, res: Response) => {
  try {
    const banners = await BannerModel.find().sort({ createdAt: -1 });
    res.json({
      success: true,
      data: banners.map(banner => ({
        id: banner._id.toString(),
        title: banner.title,
        description: banner.description,
        youtubeUrl: banner.youtubeUrl,
        ftcEventsUrl: banner.ftcEventsUrl,
        eventDate: banner.eventDate.toISOString(),
        showDaysBefore: banner.showDaysBefore,
        showDaysAfter: banner.showDaysAfter,
        active: banner.active,
        createdAt: banner.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Error fetching banners:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch banners' });
  }
});

// POST /api/banners - Create a banner (admin only)
router.post('/', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const { title, description, youtubeUrl, ftcEventsUrl, eventDate, showDaysBefore, showDaysAfter, active } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }

    if (!eventDate) {
      return res.status(400).json({ success: false, message: 'Event date is required' });
    }

    const banner = new BannerModel({
      title,
      description: description || '',
      youtubeUrl: youtubeUrl || '',
      ftcEventsUrl: ftcEventsUrl || '',
      eventDate: new Date(eventDate),
      showDaysBefore: showDaysBefore ?? 1,
      showDaysAfter: showDaysAfter ?? 1,
      active: active !== false,
    });

    await banner.save();

    res.status(201).json({
      success: true,
      data: {
        id: banner._id.toString(),
        title: banner.title,
        description: banner.description,
        youtubeUrl: banner.youtubeUrl,
        ftcEventsUrl: banner.ftcEventsUrl,
        eventDate: banner.eventDate.toISOString(),
        showDaysBefore: banner.showDaysBefore,
        showDaysAfter: banner.showDaysAfter,
        active: banner.active,
        createdAt: banner.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Error creating banner:', error);
    res.status(500).json({ success: false, message: 'Failed to create banner' });
  }
});

// PUT /api/banners/:id - Update a banner (admin only)
router.put('/:id', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const { id } = req.params;
    const updates = { ...req.body };
    
    // Convert eventDate string to Date if present
    if (updates.eventDate) {
      updates.eventDate = new Date(updates.eventDate);
    }

    const banner = await BannerModel.findByIdAndUpdate(id, updates, { new: true });

    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    res.json({
      success: true,
      data: {
        id: banner._id.toString(),
        title: banner.title,
        description: banner.description,
        youtubeUrl: banner.youtubeUrl,
        ftcEventsUrl: banner.ftcEventsUrl,
        eventDate: banner.eventDate.toISOString(),
        showDaysBefore: banner.showDaysBefore,
        showDaysAfter: banner.showDaysAfter,
        active: banner.active,
        createdAt: banner.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Error updating banner:', error);
    res.status(500).json({ success: false, message: 'Failed to update banner' });
  }
});

// DELETE /api/banners/:id - Delete a banner (admin only)
router.delete('/:id', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const { id } = req.params;
    const banner = await BannerModel.findByIdAndDelete(id);

    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    res.json({ success: true, message: 'Banner deleted' });
  } catch (error) {
    console.error('Error deleting banner:', error);
    res.status(500).json({ success: false, message: 'Failed to delete banner' });
  }
});

export default router;
