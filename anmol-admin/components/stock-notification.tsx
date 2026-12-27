'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';
import { useRouter } from 'next/navigation';

export function StockNotification() {
  const router = useRouter();
  const previousIds = useRef<Set<string> | null>(null);

  // Poll every 30 seconds
  const { data: outOfStockVariants } = trpc.product.getOutOfStockVariants.useQuery(undefined, {
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!outOfStockVariants) return;

    const currentIds = new Set(outOfStockVariants.map((v) => v.id));

    // Do not blast a toast for every pre-existing out-of-stock item on initial mount
    if (previousIds.current === null) {
      previousIds.current = currentIds;
      return;
    }

    outOfStockVariants.forEach((variant) => {
      if (!previousIds.current!.has(variant.id)) {
        const targetId = (variant.product as { id?: string; slug?: string }).id || variant.productId;
        toast.warning(
          `Product Out of Stock: ${variant.product.name} ${variant.color ? '(' + variant.color + ')' : ''}`,
          {
            description: 'This item has reached 0 quantity.',
            duration: 10000,
            action: {
              label: 'Manage',
              onClick: () => router.push(`/products/${targetId}`),
            },
          },
        );
      }
    });

    previousIds.current = currentIds;
  }, [outOfStockVariants, router]);

  return null;
}
