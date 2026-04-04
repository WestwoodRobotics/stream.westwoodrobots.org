import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import apiClient from '../../services/api';

export interface Banner {
  id: string;
  title: string;
  description: string;
  youtubeUrl: string; // YouTube video/livestream URL
  ftcEventsUrl: string; // FTC Events link
  eventDate: string; // ISO date string for when the event is
  showDaysBefore: number; // How many days before to show (default 1)
  showDaysAfter: number; // How many days after to show (default 1)
  active: boolean;
  createdAt: string;
}

interface BannerState {
  banners: Banner[];
  dismissedIds: string[]; // Banners dismissed by user for this session
  loading: boolean;
  error: string | null;
}

const initialState: BannerState = {
  banners: [],
  dismissedIds: [], // Always start empty - banners show on every reload/navigation to homepage
  loading: false,
  error: null,
};

// Helper to extract YouTube video ID from various URL formats
export const extractYouTubeId = (url: string): string | null => {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/, // Just the ID
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

// Helper to get YouTube thumbnail URL
export const getYouTubeThumbnail = (videoId: string): string => {
  return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
};

// Check if banner should be visible based on date range
export const isBannerVisible = (banner: Banner): boolean => {
  if (!banner.active) return false;
  
  const now = new Date();
  const eventDate = new Date(banner.eventDate);
  
  // Calculate start and end display dates
  const startDate = new Date(eventDate);
  startDate.setDate(startDate.getDate() - banner.showDaysBefore);
  startDate.setHours(0, 0, 0, 0);
  
  const endDate = new Date(eventDate);
  endDate.setDate(endDate.getDate() + banner.showDaysAfter);
  endDate.setHours(23, 59, 59, 999);
  
  return now >= startDate && now <= endDate;
};

// Async thunks for API calls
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
        // No persistence - dismissed state resets on page reload
      }
    },
    clearDismissed: (state) => {
      state.dismissedIds = [];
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

// Export async thunks with familiar names
export const addBanner = createBannerAsync;
export const removeBanner = deleteBannerAsync;
export const toggleBanner = toggleBannerAsync;

export default bannerSlice.reducer;
