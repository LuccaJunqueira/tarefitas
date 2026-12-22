import { configureStore } from '@reduxjs/toolkit';
import { childrenApi } from '@/features/children/api';
import { tasksApi } from '@/features/tasks/api';

export const makeStore = () =>
  configureStore({
    reducer: {
      [childrenApi.reducerPath]: childrenApi.reducer,
      [tasksApi.reducerPath]: tasksApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(childrenApi.middleware, tasksApi.middleware),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
