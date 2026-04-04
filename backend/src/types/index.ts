export interface Match {
  id: string;
  startTime: string;
  endTime: string;
  matchNumber: number;
  alliances: Array<{
    name: string;
    color: 'red' | 'blue';
    teams: Array<{
      number: number;
      name: string;
    }>;
    score?: number;
  }>;
  events: Array<{
    description: string;
    time: string;
    type: 'match_start' | 'autonomous_start' | 'autonomous_end' | 'teleop_start' | 'endgame_start' | 'match_end' | 'score_update' | 'other';
  }>;
  winner?: 'red' | 'blue' | 'tie';
}

export interface StreamMetadata {
  id: string;
  videoUrl: string;
  title: string;
  description?: string;
  uploadDate: Date;
  uploaderId: string;
  eventInfo: {
    date: Date;
    season: string;
    eventCode: string;
    venue: string;
  };
  matches: Match[];
  // For streams without full match metadata, or additional bookmarks
  bookmarks: Array<{
    id: string;
    time: string;
    title: string;
    description?: string;
    teams?: Array<{
      number: number;
      name: string;
    }>;
    type?: string;
  }>;
  hasMetadata: boolean; // Indicates if the stream was uploaded with structured metadata
  // Optional thumbnail URL for the stream (relative path, e.g. /uploads/abc.jpg)
  thumbnailUrl?: string;
  // URL-safe slug for friendly URLs
  slug?: string;
}

export interface User {
  id: string;
  email: string;
  password: string;
  role: 'guest' | 'uploader' | 'admin';
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data?: {
    token: string;
    user: {
      id: string;
      email: string;
      role: string;
    };
  };
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
}

export interface StreamQueryParams {
  season?: string;
  team?: string;
  alliance?: string;
  matchType?: string;
  eventCode?: string;
  venue?: string;
  description?: string;
  sortBy?: 'date' | 'points';
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
  search?: string;
}
