export interface StreamMetadata {
  id: string;
  videoUrl: string;
  date: string;
  season: string;
  teams: Array<{ 
    number: number; 
    name: string; 
    timestamp: string; 
  }>;
  alliances: Array<{ 
    name: string; 
    teams: number[]; 
    timestamp: string; 
  }>;
  totalPoints: number;
  // matchType removed
  eventCode: string;
  // Optional title (event name) and description from server
  title?: string;
  description?: string;
  venue: string;
  timestamps: Array<{ 
    description: string; 
    time: string; 
  }>;
  uploadDate: string;
  uploaderId: string;
  matches?: any[];
  thumbnailUrl?: string;
  slug?: string;
}

export interface User {
  id: string;
  email?: string;
  role: 'guest' | 'uploader' | 'admin';
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data?: {
    token: string;
    user: User;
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
  // matchType removed
  eventCode?: string;
  venue?: string;
  description?: string;
  sortBy?: 'date' | 'points';
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface StreamsResponse {
  streams: StreamMetadata[];
  pagination: PaginationInfo;
}

export interface FilterOptions {
  seasons: string[];
  // matchTypes removed
  venues: string[];
  eventCodes: string[];
}

export interface Team {
  number: number;
  name: string;
}
