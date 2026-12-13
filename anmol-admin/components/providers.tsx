'use client';

import { useQueryClient, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { httpBatchLink } from '@trpc/client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { clearToken } from '@/lib/auth';
import { trpc } from '@/lib/trpc';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000, // 30 seconds fresh cache
            gcTime: 5 * 60 * 1000, // 5 minutes in memory
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        httpBatchLink({
          url: '/api/trpc',
        }),
      ],
    }),
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  );
}

export function useLogout() {
  const router = useRouter();
  const cache = useQueryClient();

  return async () => {
    await clearToken();
    cache.clear();
    router.push('/login');
    router.refresh();
  };
}
