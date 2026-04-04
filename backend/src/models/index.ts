import mongoose, { Document, Schema } from 'mongoose';
import { StreamMetadata } from '../types';

// Stream Schema
type IStream = Document & Omit<StreamMetadata, 'id'>;

const matchSchema = new Schema({
  id: {
    type: String,
    required: true
  },
  startTime: {
    type: String,
    required: true,
    match: /^\d{2}:\d{2}:\d{2}$/
  },
  endTime: {
    type: String,
    required: true,
    match: /^\d{2}:\d{2}:\d{2}$/
  },
  matchNumber: {
    type: Number,
    required: true
  },
  // matchType removed
  participants: [{
    number: {
      type: Number,
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    alliance: {
      type: String,
      enum: ['red', 'blue'],
      required: true
    }
  }],
  scores: {
    red: {
      type: Number,
      required: true,
      min: 0
    },
    blue: {
      type: Number,
      required: true,
      min: 0
    }
  },
  events: [{
    description: {
      type: String,
      required: true,
      trim: true
    },
    time: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}:\d{2}$/
    },
    type: {
      type: String,
      enum: ['match_start', 'autonomous_start', 'autonomous_end', 'teleop_start', 'endgame_start', 'match_end', 'score_update', 'other'],
      required: true
    }
  }],
  winner: {
    type: String,
    enum: ['red', 'blue', 'tie']
  }
});

const streamSchema = new Schema<IStream>({
  id: {
    type: String,
    required: true,
    unique: true
  },
  videoUrl: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  uploadDate: {
    type: Date,
    default: Date.now
  },
  uploaderId: {
    type: String,
    required: true
  },
  eventInfo: {
    date: {
      type: Date,
      required: true
    },
    season: {
      type: String,
      required: true,
      trim: true
    },
    eventCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    venue: {
      type: String,
      required: true,
      trim: true
    }
    ,
    // optional link to FTC Scout event page
    ftcScoutLink: {
      type: String,
      trim: true
    }
  },
  slug: {
    type: String,
    trim: true,
    lowercase: true,
    index: { unique: true, sparse: true }
  },
  matches: [matchSchema],
  bookmarks: [{
    id: {
      type: String,
      required: true
    },
    time: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}:\d{2}$/
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      trim: true
    },
    teams: [{
      number: {
        type: Number,
        required: true
      },
      name: {
        type: String,
        required: true,
        trim: true
      }
    }],
    type: {
      type: String,
      trim: true
    }
  }],
  hasMetadata: {
    type: Boolean,
    default: false
  }
  ,
  thumbnailUrl: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Create indexes for better query performance
streamSchema.index({ date: -1 });
streamSchema.index({ totalPoints: -1 });
streamSchema.index({ season: 1 });
// matchType index removed
streamSchema.index({ eventCode: 1 });
streamSchema.index({ venue: 1 });
streamSchema.index({ 'teams.number': 1 });
streamSchema.index({ uploaderId: 1 });

// Text search index
streamSchema.index({
  season: 'text',
  eventCode: 'text',
  venue: 'text',
  'teams.name': 'text'
});

export const StreamModel = mongoose.model<IStream>('Stream', streamSchema);

// Note Schema (for small alert-style notifications)
interface INote extends Document {
  message: string;
  color: 'error' | 'warning' | 'info' | 'success';
  icon: 'error' | 'warning' | 'info' | 'success';
  dismissible: boolean;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const noteSchema = new Schema<INote>({
  message: {
    type: String,
    required: true,
    trim: true
  },
  color: {
    type: String,
    enum: ['error', 'warning', 'info', 'success'],
    default: 'info'
  },
  icon: {
    type: String,
    enum: ['error', 'warning', 'info', 'success'],
    default: 'info'
  },
  dismissible: {
    type: Boolean,
    default: true
  },
  active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

export const NoteModel = mongoose.model<INote>('Note', noteSchema);

// Banner Schema (for large livestream announcement popups)
interface IBanner extends Document {
  title: string;
  description: string;
  youtubeUrl: string;
  ftcEventsUrl: string;
  eventDate: Date;
  showDaysBefore: number;
  showDaysAfter: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const bannerSchema = new Schema<IBanner>({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  youtubeUrl: {
    type: String,
    trim: true
  },
  ftcEventsUrl: {
    type: String,
    trim: true
  },
  eventDate: {
    type: Date,
    required: true
  },
  showDaysBefore: {
    type: Number,
    default: 1,
    min: 0
  },
  showDaysAfter: {
    type: Number,
    default: 1,
    min: 0
  },
  active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

export const BannerModel = mongoose.model<IBanner>('Banner', bannerSchema);
