import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { 
  AuthResponse, 
  ApiResponse, 
  StreamQueryParams, 
  StreamsResponse, 
  StreamMetadata, 
  FilterOptions, 
  Team,
  
} from '../types';

class ApiClient {
  private client: AxiosInstance;
  private backendUrl: string;

  constructor() {
    // Determine API endpoint based on environment
    this.backendUrl = this.getBackendUrl();
    
    this.client = axios.create({
      baseURL: this.backendUrl,
      
    });

    // Add request interceptor to include auth token
    this.client.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('authToken');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response: AxiosResponse) => {
        return response;
      },
      (error) => {
        if (error.response?.status === 401) {
          // Token expired or invalid
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  /**
   * Determine the backend URL based on environment
   * Production: https://api-stream.westwoodrobots.org
   * Development: http://localhost:3001
   */
  private getBackendUrl(): string {
    const hostname = window.location.hostname;
    
    // Production
    if (hostname === 'stream.westwoodrobots.org' || hostname === 'www.stream.westwoodrobots.org') {
      return 'https://api-stream.westwoodrobots.org/api';
    }
    
    // Development
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:3001/api';
    }
    
    // Fallback: replace 'stream' with 'api-stream' if on subdomain
    if (hostname.includes('stream')) {
      return `https://${hostname.replace('stream', 'api-stream')}/api`;
    }
    
    return `https://api-${hostname}/api`;
  }

  /**
   * Check if backend is available
   */
  async isBackendAvailable(): Promise<boolean> {
    try {
      const response = await this.client.get('/health', { timeout: 5000 });
      return response.status === 200;
    } catch {
      return false;
    }
  }

  // Auth endpoints
  // Registration has been disabled; login uses a private PIN configured on the server
  async login(pin: string): Promise<AuthResponse> {
    console.log('Attempting login with PIN...');
    try {
      const response = await this.client.post('/auth/login', { pin });
      console.log('Login response:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('Login failed:', error.response?.data || error.message);
      throw error;
    }
  }

  async getProfile(): Promise<ApiResponse<{ id: string; email: string; role: string }>> {
    const response = await this.client.get('/auth/profile');
    return response.data;
  }

  // Stream endpoints
  async getStreams(params: StreamQueryParams = {}): Promise<ApiResponse<StreamsResponse>> {
    const response = await this.client.get('/streams', { params });
        // Normalize streams to the legacy frontend shape so components don't crash
        const payload: ApiResponse = response.data;
        if (payload && payload.data && Array.isArray(payload.data.streams)) {
          const normalized = payload.data.streams.map(normalizeStream);
          return {
            success: true,
            message: payload.message,
            data: {
              streams: normalized,
              pagination: payload.data.pagination
            }
          } as ApiResponse<StreamsResponse>;
        }
        return response.data;
  }

  async getStream(id: string): Promise<ApiResponse<StreamMetadata>> {
    const response = await this.client.get(`/streams/${id}`);
        const payload: ApiResponse = response.data;
        if (payload && payload.data) {
          const normalized = normalizeStream(payload.data as any);
          return {
            success: true,
            message: payload.message,
            data: normalized
          } as ApiResponse<StreamMetadata>;
        }
        return response.data;
  }

  async uploadStream(
    videoFile: File, 
    metadata: string, 
    thumbnailFile?: File,
    onProgress?: (progress: number, loaded: number, total: number) => void
  ): Promise<ApiResponse<{ id: string; videoUrl: string; eventCode: string; date: string; thumbnailUrl?: string }>> {
    const formData = new FormData();
    formData.append('video', videoFile);
    if (thumbnailFile) {
      formData.append('thumbnail', thumbnailFile);
    }

    try {
      // Log the metadata being sent for debugging
      console.log('Sending metadata:', metadata);
      formData.append('metadata', metadata);

      // Send without Content-Type header to let browser set multipart boundary
      const axiosConfig: any = {
        headers: {
          'Content-Type': undefined
        },
        // No timeout for large file uploads (5GB+ can take a while)
        timeout: 0,
        // Track upload progress
        onUploadProgress: (progressEvent: any) => {
          const loaded = progressEvent.loaded || 0;
          const total = progressEvent.total || 0;
          const percent = total ? (loaded / total) * 100 : 0;
          console.log(`Upload progress: ${loaded}/${total} bytes (${percent.toFixed(3)}%)`);
          if (onProgress) {
            onProgress(percent, loaded, total);
          }
        },
      };

      const response = await this.client.post('/streams/upload', formData, axiosConfig);
      return response.data;
    } catch (error: any) {
      console.error('Upload error details:', error.response?.data);
      // Provide better error messages for common HTTP errors
      if (error.response?.status === 413) {
        throw new Error('File too large. Maximum upload size is 5GB.');
      }
      if (error.response?.status === 502 || error.response?.status === 504) {
        throw new Error('Server gateway timeout. Try uploading a smaller file or check your connection.');
      }
      throw error;
    }
  }

  async deleteStream(id: string): Promise<ApiResponse> {
    const response = await this.client.delete(`/streams/${id}`);
    return response.data;
  }

  async updateStream(id: string, metadata: object | string): Promise<ApiResponse> {
    // Ensure metadata is properly stringified if it's an object
    const metadataStr = typeof metadata === 'string' ? metadata : JSON.stringify(metadata);
    const response = await this.client.patch(`/streams/${id}`, { metadata: metadataStr });
    return response.data;
  }

  // Filter endpoints
  async getFilterOptions(): Promise<ApiResponse<FilterOptions>> {
    const [seasonsRes, venuesRes, eventCodesRes] = await Promise.all([
      this.client.get('/filters/seasons'),
      this.client.get('/filters/venues'),
      this.client.get('/filters/event-codes')
    ]);

    return {
      success: true,
      message: 'Filter options retrieved successfully',
      data: {
        seasons: seasonsRes.data.data || [],
        venues: venuesRes.data.data || [],
        eventCodes: eventCodesRes.data.data || []
      }
    };
  }

  async searchTeams(query: string): Promise<ApiResponse<Team[]>> {
    const response = await this.client.get('/filters/teams/search', { 
      params: { q: query } 
    });
    return response.data;
  }

  // Health check
  async healthCheck(): Promise<ApiResponse<{ status: string; timestamp: string; uptime: number }>> {
    const response = await this.client.get('/health');
    return response.data;
  }

  // Notes endpoints
  async getNotes(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/notes');
    return response.data;
  }

  async createNote(note: { message: string; color: string; icon: string; dismissible: boolean; active: boolean }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/notes', note);
    return response.data;
  }

  async updateNote(id: string, updates: Partial<{ message: string; color: string; icon: string; dismissible: boolean; active: boolean }>): Promise<ApiResponse<any>> {
    const response = await this.client.put(`/notes/${id}`, updates);
    return response.data;
  }

  async deleteNote(id: string): Promise<ApiResponse> {
    const response = await this.client.delete(`/notes/${id}`);
    return response.data;
  }

  // Banners endpoints
  async getBanners(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/banners');
    return response.data;
  }

  async createBanner(banner: { 
    title: string; 
    description?: string; 
    youtubeUrl?: string; 
    ftcEventsUrl?: string; 
    eventDate: string; 
    showDaysBefore?: number; 
    showDaysAfter?: number; 
    active?: boolean;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/banners', banner);
    return response.data;
  }

  async updateBanner(id: string, updates: Partial<{
    title: string;
    description: string;
    youtubeUrl: string;
    ftcEventsUrl: string;
    eventDate: string;
    showDaysBefore: number;
    showDaysAfter: number;
    active: boolean;
  }>): Promise<ApiResponse<any>> {
    const response = await this.client.put(`/banners/${id}`, updates);
    return response.data;
  }

  async deleteBanner(id: string): Promise<ApiResponse> {
    const response = await this.client.delete(`/banners/${id}`);
    return response.data;
  }
}

export const apiClient = new ApiClient();
export default apiClient;

// Helper: normalize server-side stream object into the legacy frontend StreamMetadata shape
function normalizeStream(raw: any): StreamMetadata {
  // Legacy frontend fields: id, videoUrl, date, season, teams, alliances, totalPoints, matchType, eventCode, venue, timestamps, uploadDate, uploaderId
  const eventInfo = raw.eventInfo || {};

  // Build teams list if available in bookmarks or matches; otherwise empty
  let teams: Array<{ number: number; name: string; timestamp: string }> = [];
  if (Array.isArray(raw.teams)) {
    teams = raw.teams.map((t: any) => ({ number: t.number, name: t.name || String(t.number), timestamp: t.timestamp || '00:00:00' }));
  } else if (Array.isArray(raw.bookmarks) && raw.bookmarks.length > 0) {
    // collect unique teams mentioned in bookmarks
    const seen = new Map<number, { number: number; name: string; timestamp: string }>();
    raw.bookmarks.forEach((bm: any) => {
      if (Array.isArray(bm.teams)) {
        bm.teams.forEach((t: any) => {
          if (!seen.has(t.number)) seen.set(t.number, { number: t.number, name: t.name || String(t.number), timestamp: bm.time || '00:00:00' });
        });
      }
    });
    teams = Array.from(seen.values());
  } else if (Array.isArray(raw.matches) && raw.matches.length > 0) {
    // derive teams from first match participants
    const first = raw.matches[0];
    const seen = new Map<number, { number: number; name: string; timestamp: string }>();
    (first.participants || []).forEach((p: any) => {
      if (!seen.has(p.number)) {
        seen.set(p.number, { 
          number: p.number, 
          name: p.name || String(p.number), 
          timestamp: first.startTime || '00:00:00' 
        });
      }
    });
    teams = Array.from(seen.values());
  }

  // Build alliances from participants
  const alliances = [];
  if (Array.isArray(raw.matches) && raw.matches[0]) {
    const first = raw.matches[0];
    const redTeams = (first.participants || [])
      .filter((p: any) => p.alliance === 'red')
      .map((p: any) => p.number);
    const blueTeams = (first.participants || [])
      .filter((p: any) => p.alliance === 'blue')
      .map((p: any) => p.number);
    
    if (redTeams.length > 0) {
      alliances.push({
        name: 'Red Alliance',
        teams: redTeams,
        timestamp: first.startTime || '00:00:00'
      });
    }
    
    if (blueTeams.length > 0) {
      alliances.push({
        name: 'Blue Alliance',
        teams: blueTeams,
        timestamp: first.startTime || '00:00:00'
      });
    }
  }

  // totalPoints: sum of all scores across matches if available
  let totalPoints = 0;
  if (Array.isArray(raw.matches)) {
    raw.matches.forEach((m: any) => {
      if (m.scores) {
        totalPoints += Number(m.scores.red || 0) + Number(m.scores.blue || 0);
      }
    });
  } else if (typeof raw.totalPoints === 'number') {
    totalPoints = raw.totalPoints;
  }

  const timestamps = Array.isArray(raw.bookmarks)
    ? raw.bookmarks.map((b: any) => ({ description: b.title || b.description || '', time: b.time }))
    : (Array.isArray(raw.timestamps) ? raw.timestamps : []);

  const dateVal = eventInfo.date || raw.date || raw.uploadDate || new Date().toISOString();

  // Fix localhost URLs that were incorrectly stored in the database
  // Convert http://localhost:3001/uploads/... to /uploads/...
  const fixLocalhostUrl = (url: string | undefined): string | undefined => {
    if (!url) return url;
    if (url.startsWith('http://localhost')) {
      return url.replace(/^http:\/\/localhost:\d+/, '');
    }
    return url;
  };

  return {
    id: raw.id || raw._id || '',
    videoUrl: fixLocalhostUrl(raw.videoUrl || raw.url) || '',
    thumbnailUrl: fixLocalhostUrl(raw.thumbnailUrl) || undefined,
    date: typeof dateVal === 'string' ? dateVal : new Date(dateVal).toISOString(),
    season: eventInfo.season || raw.season || '',
    teams,
    alliances,
    totalPoints,
    // Map server title/description into the normalized shape so UI can show event name
    title: raw.title || (raw.eventInfo && raw.eventInfo.eventCode) || '',
    description: raw.description || '',
    // include raw matches so the new timeline UI can render per-match events
    matches: Array.isArray(raw.matches) ? raw.matches : [],
    // matchType removed
    eventCode: eventInfo.eventCode || raw.eventCode || '',
    venue: eventInfo.venue || raw.venue || '',
    timestamps,
    uploadDate: raw.uploadDate || new Date().toISOString(),
    uploaderId: raw.uploaderId || raw.uploader || '',
    slug: raw.slug || '',  // preserve the slug field
    // Preserve any explicit ftcscout link provided in the server data
    ftcScoutLink: (eventInfo && eventInfo.ftcScoutLink) || raw.ftcScoutLink || raw.ftcscout || raw.ftcscoutLink || undefined,
  } as StreamMetadata;
}
