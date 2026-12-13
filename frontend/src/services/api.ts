import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { API_BASE } from '../lib/config';
import { SeasonSummary } from '../lib/seasons';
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

  constructor() {
    this.client = axios.create({ baseURL: API_BASE });

    this.client.interceptors.request.use((config) => {
      const token = localStorage.getItem('authToken');
      if (token) config.headers.Authorization = `Bearer ${token}`;
      return config;
    });

    this.client.interceptors.response.use(
      (response: AxiosResponse) => response,
      (error) => {
        if (error.response?.status === 401 && localStorage.getItem('authToken')) {
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  async isBackendAvailable(): Promise<boolean> {
    try {
      const response = await this.client.get('/health', { timeout: 5000 });
      return response.status === 200;
    } catch {
      return false;
    }
  }

  async login(pin: string): Promise<AuthResponse> {
    const response = await this.client.post('/auth/login', { pin });
    return response.data;
  }

  async getProfile(): Promise<ApiResponse<{ id: string; email: string; role: string }>> {
    const response = await this.client.get('/auth/profile');
    return response.data;
  }

  async getStreams(params: StreamQueryParams = {}): Promise<ApiResponse<StreamsResponse>> {
    const response = await this.client.get('/streams', { params });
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
      formData.append('metadata', metadata);

      const axiosConfig: any = {
        headers: {
          'Content-Type': undefined
        },
        timeout: 0,
        onUploadProgress: (progressEvent: any) => {
          const loaded = progressEvent.loaded || 0;
          const total = progressEvent.total || 0;
          const percent = total ? (loaded / total) * 100 : 0;
          if (onProgress) {
            onProgress(percent, loaded, total);
          }
        },
      };

      const response = await this.client.post('/streams/upload', formData, axiosConfig);
      return response.data;
    } catch (error: any) {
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
    const metadataStr = typeof metadata === 'string' ? metadata : JSON.stringify(metadata);
    const response = await this.client.patch(`/streams/${id}`, { metadata: metadataStr });
    return response.data;
  }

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

  async getSeasonDetails(): Promise<ApiResponse<{ current: { year: number; game: string; label: string }; seasons: SeasonSummary[] }>> {
    const response = await this.client.get('/filters/season-details');
    return response.data;
  }

  async searchTeams(query: string): Promise<ApiResponse<Team[]>> {
    const response = await this.client.get('/filters/teams/search', { 
      params: { q: query } 
    });
    return response.data;
  }

  async healthCheck(): Promise<ApiResponse<{ status: string; timestamp: string; uptime: number }>> {
    const response = await this.client.get('/health');
    return response.data;
  }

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

function normalizeStream(raw: any): StreamMetadata {
  const eventInfo = raw.eventInfo || {};

  let teams: Array<{ number: number; name: string; timestamp: string }> = [];
  if (Array.isArray(raw.teams)) {
    teams = raw.teams.map((t: any) => ({ number: t.number, name: t.name || String(t.number), timestamp: t.timestamp || '00:00:00' }));
  } else if (Array.isArray(raw.bookmarks) && raw.bookmarks.length > 0) {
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
    title: raw.title || (raw.eventInfo && raw.eventInfo.eventCode) || '',
    description: raw.description || '',
    matches: Array.isArray(raw.matches) ? raw.matches : [],
    eventCode: eventInfo.eventCode || raw.eventCode || '',
    venue: eventInfo.venue || raw.venue || '',
    timestamps,
    uploadDate: raw.uploadDate || new Date().toISOString(),
    uploaderId: raw.uploaderId || raw.uploader || '',
    slug: raw.slug || '',
    ftcScoutLink: (eventInfo && eventInfo.ftcScoutLink) || raw.ftcScoutLink || raw.ftcscout || raw.ftcscoutLink || undefined,
  } as StreamMetadata;
}
