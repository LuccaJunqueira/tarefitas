import { configureStore } from '@reduxjs/toolkit';
import { childApi } from '@/features/child-tasks/api';
import { childrenApi } from '@/features/children/api';
import { tasksApi } from '@/features/tasks/api';

export const makeStore = () =>
  configureStore({
    reducer: {
      [childApi.reducerPath]: childApi.reducer,
      [childrenApi.reducerPath]: childrenApi.reducer,
      [tasksApi.reducerPath]: tasksApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(childApi.middleware, childrenApi.middleware, tasksApi.middleware),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
