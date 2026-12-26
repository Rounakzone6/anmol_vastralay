'use client';

import { trpc } from '@/lib/trpc';
import { SareeBanner } from '@/components/dashboard/saree-banner';
import dynamic from 'next/dynamic';
import { DashboardStats } from '@/app/(admin)/dashboard/components/DashboardStats';

import { RecentPaymentsList } from '@/app/(admin)/dashboard/components/RecentPaymentsList';

const DashboardCharts = dynamic(
  () => import('@/components/dashboard/dashboard-charts').then((mod) => mod.DashboardCharts),
  {
    loading: () => (
      <div className="mb-8 h-96 animate-pulse rounded-xl bg-white shadow-sm" />
    ),
  },
);

export default function DashboardPage() {
  const { data: stats, isError: statsError } = trpc.dashboard.getStats.useQuery(undefined, { retry: false });
  const { data: categoryInventory } = trpc.dashboard.getCategoryInventory.useQuery(undefined, { retry: false });

  const { data: payments, isError: paymentsError } = trpc.payment.adminGetPayments.useQuery(undefined, {
    retry: false,
  });
  const { data: orders, isError: ordersError } = trpc.order.adminGetOrders.useQuery(undefined, {
    retry: false,
  });

  const onlinePayments = payments?.filter(p => p.paymentMethod === 'RAZORPAY' && p.status === 'COMPLETED') ?? [];
  const totalOnlineAmount = onlinePayments.reduce((sum: number, p: { amount: string | number }) => sum + Number(p.amount), 0);

  return (
    <div className="pb-12 max-w-7xl mx-auto">
      <SareeBanner />
      {orders?.some(o => o.reconciliationNote) && <a href="/orders?review=1" className="mb-5 block rounded-lg border border-amber-300 bg-amber-50 p-4 font-semibold text-amber-950">
        {orders.filter(o => o.reconciliationNote).length} paid orders need review · Open orders
      </a>}

      {(statsError || ordersError || paymentsError) && <p role="alert" className="mb-4 border-l-4 border-amber-600 bg-amber-50 p-4">Some figures are unavailable. <button className="underline" onClick={() => window.location.reload()}>Reload overview</button></p>}
      {stats && payments && <DashboardStats
        categoriesCount={stats?.categoriesCount ?? '—'}
        activeProducts={stats?.activeProducts ?? 0}
        lowStock={stats?.lowStock ?? 0}
        customersCount={stats?.customersCount ?? '—'}
        totalOnlineAmount={totalOnlineAmount}
      />}

      <DashboardCharts
        orders={orders}
        payments={payments}
        categoryInventory={categoryInventory}
      />

      <RecentPaymentsList payments={payments} onlinePayments={onlinePayments} />
    </div>
  );
}
