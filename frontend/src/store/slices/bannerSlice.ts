import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import apiClient from '../../services/api';

export interface Banner {
  id: string;
  title: string;
  description: string;
  youtubeUrl: string;
  ftcEventsUrl: string;
  eventDate: string;
  showDaysBefore: number;
  showDaysAfter: number;
  active: boolean;
  createdAt: string;
}

interface BannerState {
  banners: Banner[];
  dismissedIds: string[];
  loading: boolean;
  error: string | null;
}

const DISMISSED_KEY = 'streamcache_dismissed_banners';

const loadDismissed = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(DISMISSED_KEY) || '[]');
  } catch {
    return [];
  }
};

const initialState: BannerState = {
  banners: [],
  dismissedIds: loadDismissed(),
  loading: false,
  error: null,
};

export const extractYouTubeId = (url: string): string | null => {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

export const getYouTubeThumbnail = (videoId: string): string => {
  return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
};

export const isBannerVisible = (banner: Banner): boolean => {
  if (!banner.active) return false;
  
  const now = new Date();
  const eventDate = new Date(banner.eventDate);
  
  const startDate = new Date(eventDate);
  startDate.setDate(startDate.getDate() - banner.showDaysBefore);
  startDate.setHours(0, 0, 0, 0);
  
  const endDate = new Date(eventDate);
  endDate.setDate(endDate.getDate() + banner.showDaysAfter);
  endDate.setHours(23, 59, 59, 999);
  
  return now >= startDate && now <= endDate;
};

export const fetchBanners = createAsyncThunk('banner/fetchBanners', async () => {
  const response = await apiClient.getBanners();
  return response.data || [];
});

export const createBannerAsync = createAsyncThunk(
  'banner/createBanner',
  async (banner: Omit<Banner, 'id' | 'createdAt'>) => {
    const response = await apiClient.createBanner(banner);
    return response.data;
  }
);

export const deleteBannerAsync = createAsyncThunk(
  'banner/deleteBanner',
  async (id: string) => {
    await apiClient.deleteBanner(id);
    return id;
  }
);

export const toggleBannerAsync = createAsyncThunk(
  'banner/toggleBanner',
  async ({ id, currentActive }: { id: string; currentActive: boolean }) => {
    const response = await apiClient.updateBanner(id, { active: !currentActive });
    return response.data;
  }
);

const bannerSlice = createSlice({
  name: 'banner',
  initialState,
  reducers: {
    setBanners: (state, action: PayloadAction<Banner[]>) => {
      state.banners = action.payload;
    },
    dismissBanner: (state, action: PayloadAction<string>) => {
      if (!state.dismissedIds.includes(action.payload)) {
        state.dismissedIds.push(action.payload);
        sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(state.dismissedIds));
      }
    },
    clearDismissed: (state) => {
      state.dismissedIds = [];
      sessionStorage.removeItem(DISMISSED_KEY);
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchBanners.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchBanners.fulfilled, (state, action) => {
        state.loading = false;
        state.banners = action.payload;
      })
      .addCase(fetchBanners.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch banners';
      })
      .addCase(createBannerAsync.fulfilled, (state, action) => {
        state.banners.unshift(action.payload);
      })
      .addCase(toggleBannerAsync.fulfilled, (state, action) => {
        const index = state.banners.findIndex((b) => b.id === action.payload.id);
        if (index !== -1) {
          state.banners[index] = action.payload;
        }
      })
      .addCase(deleteBannerAsync.fulfilled, (state, action) => {
        state.banners = state.banners.filter((b) => b.id !== action.payload);
      });
  },
});

export const { setBanners, dismissBanner, clearDismissed, clearError } = bannerSlice.actions;

export const addBanner = createBannerAsync;
export const removeBanner = deleteBannerAsync;
export const toggleBanner = toggleBannerAsync;

export default bannerSlice.reducer;
