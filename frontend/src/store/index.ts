import { configureStore } from '@reduxjs/toolkit';
import authSlice from './slices/authSlice';
import streamsSlice from './slices/streamsSlice';
import filtersSlice from './slices/filtersSlice';
import noteSlice from './slices/noteSlice';
import bannerSlice from './slices/bannerSlice';

export const store = configureStore({
  reducer: {
    auth: authSlice,
    streams: streamsSlice,
    filters: filtersSlice,
    note: noteSlice,
    banner: bannerSlice,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['persist/PERSIST'],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
