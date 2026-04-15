import { QueryClient } from "@tanstack/react-query";

export const createFreshibyQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnReconnect: true,
        refetchOnWindowFocus: false,
        gcTime: 60 * 60 * 1000,
      },
      mutations: {
        retry: 1,
      },
    },
  });
