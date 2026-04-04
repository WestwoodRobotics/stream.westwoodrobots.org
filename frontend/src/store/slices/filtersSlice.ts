import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { FilterOptions, Team, StreamQueryParams } from '../../types';
import apiClient from '../../services/api';

interface FiltersState {
  options: FilterOptions | null;
  loading: boolean;
  error: string | null;
  searchResults: Team[];
  searchLoading: boolean;
  searchError: string | null;
  currentFilters: StreamQueryParams;
}

const initialState: FiltersState = {
  options: null,
  loading: false,
  error: null,
  searchResults: [],
  searchLoading: false,
  searchError: null,
  currentFilters: {
    sortBy: 'date',
    sortDir: 'desc',
    page: 1,
    limit: 20,
  },
};

// Async thunks
export const fetchFilterOptions = createAsyncThunk(
  'filters/fetchOptions',
  async (_, { rejectWithValue }) => {
    try {
      const response = await apiClient.getFilterOptions();
      if (response.success && response.data) {
        return response.data;
      } else {
        return rejectWithValue(response.message);
      }
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch filter options');
    }
  }
);

export const searchTeams = createAsyncThunk(
  'filters/searchTeams',
  async (query: string, { rejectWithValue }) => {
    try {
      const response = await apiClient.searchTeams(query);
      if (response.success && response.data) {
        return response.data;
      } else {
        return rejectWithValue(response.message);
      }
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Team search failed');
    }
  }
);

const filtersSlice = createSlice({
  name: 'filters',
  initialState,
  reducers: {
    setFilters: (state, action: PayloadAction<Partial<StreamQueryParams>>) => {
      state.currentFilters = { ...state.currentFilters, ...action.payload };
    },
    clearFilters: (state) => {
      state.currentFilters = {
        sortBy: 'date',
        sortDir: 'desc',
        page: 1,
        limit: 20,
        description: '',
      };
    },
    clearError: (state) => {
      state.error = null;
      state.searchError = null;
    },
    clearSearchResults: (state) => {
      state.searchResults = [];
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Filter Options
      .addCase(fetchFilterOptions.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchFilterOptions.fulfilled, (state, action) => {
        state.loading = false;
        state.options = action.payload;
        state.error = null;
      })
      .addCase(fetchFilterOptions.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Search Teams
      .addCase(searchTeams.pending, (state) => {
        state.searchLoading = true;
        state.searchError = null;
      })
      .addCase(searchTeams.fulfilled, (state, action) => {
        state.searchLoading = false;
        state.searchResults = action.payload;
        state.searchError = null;
      })
      .addCase(searchTeams.rejected, (state, action) => {
        state.searchLoading = false;
        state.searchError = action.payload as string;
      });
  },
});

export const { setFilters, clearFilters, clearError, clearSearchResults } = filtersSlice.actions;
export default filtersSlice.reducer;
