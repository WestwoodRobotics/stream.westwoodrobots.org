import { Router, Request, Response } from 'express';
import { NoteModel } from '../models';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// GET /api/notes - Get all notes (public)
router.get('/', async (req: Request, res: Response) => {
  try {
    const notes = await NoteModel.find().sort({ createdAt: -1 });
    res.json({
      success: true,
      data: notes.map(note => ({
        id: note._id.toString(),
        message: note.message,
        color: note.color,
        icon: note.icon,
        dismissible: note.dismissible,
        active: note.active,
        createdAt: note.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Error fetching notes:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch notes' });
  }
});

// POST /api/notes - Create a note (admin only)
router.post('/', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const { message, color, icon, dismissible, active } = req.body;

    if (!message) {
      return res.status(400).json({ success: false, message: 'Message is required' });
    }

    const note = new NoteModel({
      message,
      color: color || 'info',
      icon: icon || 'info',
      dismissible: dismissible !== false,
      active: active !== false,
    });

    await note.save();

    res.status(201).json({
      success: true,
      data: {
        id: note._id.toString(),
        message: note.message,
        color: note.color,
        icon: note.icon,
        dismissible: note.dismissible,
        active: note.active,
        createdAt: note.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Error creating note:', error);
    res.status(500).json({ success: false, message: 'Failed to create note' });
  }
});

// PUT /api/notes/:id - Update a note (admin only)
router.put('/:id', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const { id } = req.params;
    const updates = req.body;

    const note = await NoteModel.findByIdAndUpdate(id, updates, { new: true });

    if (!note) {
      return res.status(404).json({ success: false, message: 'Note not found' });
    }

    res.json({
      success: true,
      data: {
        id: note._id.toString(),
        message: note.message,
        color: note.color,
        icon: note.icon,
        dismissible: note.dismissible,
        active: note.active,
        createdAt: note.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Error updating note:', error);
    res.status(500).json({ success: false, message: 'Failed to update note' });
  }
});

// DELETE /api/notes/:id - Delete a note (admin only)
router.delete('/:id', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const { id } = req.params;
    const note = await NoteModel.findByIdAndDelete(id);

    if (!note) {
      return res.status(404).json({ success: false, message: 'Note not found' });
    }

    res.json({ success: true, message: 'Note deleted' });
  } catch (error) {
    console.error('Error deleting note:', error);
    res.status(500).json({ success: false, message: 'Failed to delete note' });
  }
});

export default router;
