import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { StreamMetadata, StreamQueryParams, StreamsResponse } from '../../types';
import apiClient from '../../services/api';

interface ValidationError {
  field: string;
  message: string;
}

interface StreamsState {
  streams: StreamMetadata[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  } | null;
  loading: boolean;
  error: string | null;
  currentStream: StreamMetadata | null;
  uploadLoading: boolean;
  uploadError: { message: string; errors?: ValidationError[] } | null;
}

const initialState: StreamsState = {
  streams: [],
  pagination: null,
  loading: false,
  error: null,
  currentStream: null,
  uploadLoading: false,
  uploadError: null,
};

// Async thunks
export const fetchStreams = createAsyncThunk(
  'streams/fetchStreams',
  async (params: StreamQueryParams = {}, { rejectWithValue }) => {
    try {
      const response = await apiClient.getStreams(params);
      if (response.success && response.data) {
        return response.data;
      } else {
        return rejectWithValue(response.message);
      }
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'The API isn\'t working properly. There might be a problem with your connection.');
    }
  }
);

export const fetchStream = createAsyncThunk(
  'streams/fetchStream',
  async (identifier: string, { rejectWithValue }) => {
    try {
      const response = await apiClient.getStream(identifier);
      if (response.success && response.data) {
        return response.data;
      } else {
        return rejectWithValue(response.message);
      }
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch stream');
    }
  }
);

export const uploadStream = createAsyncThunk(
  'streams/uploadStream',
  async ({ videoFile, metadata, thumbnailFile, onProgress }: { videoFile: File; metadata: string; thumbnailFile?: File; onProgress?: (progress: number, loaded: number, total: number) => void }, { rejectWithValue }) => {
    try {
      const response = await apiClient.uploadStream(videoFile, metadata, thumbnailFile, onProgress);
      if (response.success && response.data) {
        return response.data;
      } else {
        return rejectWithValue(response);
      }
    } catch (error: any) {
      // Use error.message for custom thrown errors (like 413 file too large)
      // Fall back to response data message, then generic message
      const message = error.message || error.response?.data?.message || 'Upload failed';
      return rejectWithValue({ message });
    }
  }
);

export const updateStream = createAsyncThunk(
  'streams/updateStream',
  async ({ slug, metadata }: { slug: string; metadata: object }, { rejectWithValue }) => {
    try {
      const response = await (await import('../../services/api')).default.updateStream(slug, metadata);
      if (response.success && response.data) {
        return response.data;
      } else if (response.success) {
        return response;
      } else {
        return rejectWithValue(response.message || 'Failed to update stream');
      }
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update stream');
    }
  }
);

export const deleteStream = createAsyncThunk(
  'streams/deleteStream',
  async (identifier: string, { rejectWithValue }) => {
    try {
      const response = await apiClient.deleteStream(identifier);
      if (response.success) {
        return identifier;
      } else {
        return rejectWithValue(response.message);
      }
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Delete failed');
    }
  }
);

const streamsSlice = createSlice({
  name: 'streams',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
      state.uploadError = null;
    },
    clearCurrentStream: (state) => {
      state.currentStream = null;
    },
    setCurrentStream: (state, action: PayloadAction<StreamMetadata>) => {
      state.currentStream = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Streams
      .addCase(fetchStreams.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchStreams.fulfilled, (state, action) => {
        state.loading = false;
        state.streams = action.payload.streams;
        state.pagination = action.payload.pagination;
        state.error = null;
      })
      .addCase(fetchStreams.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch Single Stream
      .addCase(fetchStream.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchStream.fulfilled, (state, action) => {
        state.loading = false;
        state.currentStream = action.payload;
        state.error = null;
      })
      .addCase(fetchStream.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Upload Stream
      .addCase(uploadStream.pending, (state) => {
        state.uploadLoading = true;
        state.uploadError = null;
      })
      .addCase(uploadStream.fulfilled, (state) => {
        state.uploadLoading = false;
        state.uploadError = null;
      })
      .addCase(uploadStream.rejected, (state, action) => {
        state.uploadLoading = false;
        state.uploadError = action.payload as { message: string; errors?: ValidationError[] };
      })
      // Delete Stream
      .addCase(deleteStream.fulfilled, (state, action) => {
        state.streams = state.streams.filter(stream => stream.id !== action.payload);
        if (state.pagination) {
          state.pagination.total -= 1;
        }
      });
    // Update Stream
    builder
      .addCase(updateStream.pending, (state) => {
        state.uploadLoading = true;
        state.uploadError = null;
      })
      .addCase(updateStream.fulfilled, (state, action) => {
        state.uploadLoading = false;
        state.uploadError = null;
        // If the currentStream was updated, merge the metadata
        if (state.currentStream && action.payload) {
          state.currentStream = { ...state.currentStream, ...(action.payload as any) } as any;
        }
      })
      .addCase(updateStream.rejected, (state, action) => {
        state.uploadLoading = false;
        state.uploadError = action.payload as any;
      });
  },
});

export const { clearError, clearCurrentStream, setCurrentStream } = streamsSlice.actions;
export default streamsSlice.reducer;
