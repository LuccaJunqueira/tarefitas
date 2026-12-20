import { configureStore } from '@reduxjs/toolkit';
import { childrenApi } from '@/features/children/api';

export const makeStore = () =>
  configureStore({
    reducer: {
      [childrenApi.reducerPath]: childrenApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(childrenApi.middleware),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
