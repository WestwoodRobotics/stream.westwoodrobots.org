import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import apiClient from '../../services/api';

export interface Note {
  id: string;
  message: string;
  color: 'error' | 'warning' | 'info' | 'success';
  icon: 'error' | 'warning' | 'info' | 'success';
  dismissible: boolean;
  active: boolean;
  createdAt: string;
}

interface NoteState {
  notes: Note[];
  dismissedIds: string[];
  loading: boolean;
  error: string | null;
}

const DISMISSED_KEY = 'streamcache_dismissed_notes';

const loadDismissed = (): string[] => {
  try {
    const stored = localStorage.getItem(DISMISSED_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
};

const initialState: NoteState = {
  notes: [],
  dismissedIds: loadDismissed(),
  loading: false,
  error: null,
};

// Async thunks for API calls
export const fetchNotes = createAsyncThunk('note/fetchNotes', async () => {
  const response = await apiClient.getNotes();
  return response.data || [];
});

export const createNoteAsync = createAsyncThunk(
  'note/createNote',
  async (note: Omit<Note, 'id' | 'createdAt'>) => {
    const response = await apiClient.createNote(note);
    return response.data;
  }
);

export const deleteNoteAsync = createAsyncThunk(
  'note/deleteNote',
  async (id: string) => {
    await apiClient.deleteNote(id);
    return id;
  }
);

export const toggleNoteAsync = createAsyncThunk(
  'note/toggleNote',
  async ({ id, currentActive }: { id: string; currentActive: boolean }) => {
    const response = await apiClient.updateNote(id, { active: !currentActive });
    return response.data;
  }
);

const noteSlice = createSlice({
  name: 'note',
  initialState,
  reducers: {
    setNotes: (state, action: PayloadAction<Note[]>) => {
      state.notes = action.payload;
    },
    dismissNote: (state, action: PayloadAction<string>) => {
      if (!state.dismissedIds.includes(action.payload)) {
        state.dismissedIds.push(action.payload);
        localStorage.setItem(DISMISSED_KEY, JSON.stringify(state.dismissedIds));
      }
    },
    clearDismissed: (state) => {
      state.dismissedIds = [];
      localStorage.removeItem(DISMISSED_KEY);
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotes.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchNotes.fulfilled, (state, action) => {
        state.loading = false;
        state.notes = action.payload;
      })
      .addCase(fetchNotes.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch notes';
      })
      .addCase(createNoteAsync.fulfilled, (state, action) => {
        state.notes.unshift(action.payload);
      })
      .addCase(toggleNoteAsync.fulfilled, (state, action) => {
        const index = state.notes.findIndex((n) => n.id === action.payload.id);
        if (index !== -1) {
          state.notes[index] = action.payload;
        }
      })
      .addCase(deleteNoteAsync.fulfilled, (state, action) => {
        state.notes = state.notes.filter((n) => n.id !== action.payload);
      });
  },
});

export const { setNotes, dismissNote, clearDismissed, clearError } = noteSlice.actions;

// Export async thunks with familiar names
export const addNote = createNoteAsync;
export const removeNote = deleteNoteAsync;
export const toggleNote = toggleNoteAsync;

export default noteSlice.reducer;
