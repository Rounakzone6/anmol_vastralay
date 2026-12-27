'use client';

import type { Inputs } from '@/lib/trpc';
import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDebounce } from '@/hooks/use-debounce';
import { ListPager } from '@/components/list-pager';
import { PageHeader } from '@/components/page-header';
import { Card, Select, Badge, Spinner, Input } from '@/components/ui';
import { trpc } from '@/lib/trpc';
import Link from 'next/link';
import { Download, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

const STATUS_STYLES = {
  PENDING: 'bg-amber-100/50 text-amber-700 border-amber-200/50',
  PROCESSING: 'bg-blue-100/50 text-blue-700 border-blue-200/50',
  SHIPPED: 'bg-indigo-100/50 text-indigo-700 border-indigo-200/50',
  DELIVERED: 'bg-emerald-100/50 text-emerald-700 border-emerald-200/50',
  CANCELLED: 'bg-rose-100/50 text-rose-700 border-rose-200/50',
} as const;

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="p-12 flex justify-center"><Spinner size={32} /></div>}>
      <OrdersContent />
    </Suspense>
  );
}

function OrdersContent() {
  const searchParams = useSearchParams();
  const highlightId = searchParams?.get('highlight');

  const [reviewOnly, setReviewOnly] = useState(searchParams?.get('review') === '1');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(highlightId || '');
  const debouncedSearch = useDebounce(search, 500);

  const { data: orders, isLoading, isError, refetch } = trpc.order.adminGetOrders.useQuery({page, reviewOnly, search: debouncedSearch});

  useEffect(() => {
    if (!highlightId || !orders) return;
    let clearTimer: ReturnType<typeof setTimeout> | undefined;
    const scrollTimer = setTimeout(() => {
      const el = document.getElementById(`order-row-${highlightId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('bg-violet-100');
        clearTimer = setTimeout(() => el.classList.remove('bg-violet-100'), 3000);
      }
    }, 300);
    return () => {
      clearTimeout(scrollTimer);
      if (clearTimer) clearTimeout(clearTimer);
    };
  }, [highlightId, orders]);
  
  const filteredOrders = orders?.slice(0, 25) ?? [];
  
  const updateStatus = trpc.order.adminUpdateOrderStatus.useMutation({
    onSuccess: (data, variables) => {
      toast.success(`Order status updated to ${variables.status}`);
      refetch();
    },
    onError: (error) => {
      toast.error(`Failed to update status: ${error.message}`);
    }
  });
  const generateInvoice = trpc.order.adminGenerateInvoice.useMutation({
    onSuccess: ({ invoiceUrl }) => {
      if (/^https?:\/\//i.test(invoiceUrl)) {
        window.open(invoiceUrl, '_blank', 'noopener,noreferrer');
        toast.success('Invoice ready');
      } else {
        toast.error('Invoice URL is invalid');
      }
    },
    onError: (err) => toast.error(err.message || 'Failed to generate invoice'),
  });

  return (
    <div className="pb-12">
      <PageHeader 
        title="Orders" 
        description="Manage customer orders, track shipments, and update fulfillment statuses." 
      />

      <div className="mt-6 mb-2 flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search size={16} className="text-slate-400" />
          </div>
          <Input
            className="pl-10"
            aria-label="Search orders" placeholder="Search orders by ID, name or phone…"
            value={search}
            maxLength={150} onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          />
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={reviewOnly} onChange={event => {setReviewOnly(event.target.checked);setPage(1)}}/> Needs payment review</label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-900/5 mt-4">
        {isError ? <button className="p-6 underline" onClick={() => refetch()}>Could not load orders. Retry</button> : isLoading ? (
          <div className="p-12 flex flex-col items-center justify-center text-slate-400">
            <Spinner size={32} className="mb-4" />
            <p className="text-sm font-medium">Loading orders...</p>
          </div>
        ) : !orders?.length ? (
          <div className="p-12 text-center flex flex-col items-center justify-center">
            <p className="text-lg font-medium text-slate-900 mb-2">No orders found</p>
            <p className="text-sm text-slate-500 max-w-md">
              When customers place orders, they will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="ledger" tabIndex={0} role="region" aria-label="Orders table"><table aria-label="Orders" className="w-full min-w-200 text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th scope="col" className="px-6 py-4">Order ID</th>
                  <th scope="col" className="px-6 py-4">Customer</th>
                  <th scope="col" className="px-6 py-4">Items</th>
                  <th scope="col" className="px-6 py-4">Total Amount</th>
                  <th scope="col" className="px-6 py-4">Date</th>
                  <th scope="col" className="px-6 py-4 text-right">Invoice</th>
                  <th scope="col" className="px-6 py-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => (
                  <tr key={o.id} id={`order-row-${o.id}`} className="hover:bg-slate-50/50 transition-all duration-700 group">
                    <td className="px-6 py-4 font-mono text-xs text-slate-500">
                      <Link href={`/orders?highlight=${o.id}`} className="hover:text-violet-600 transition-colors">
                        {o.id.slice(-8).toUpperCase()}
                      </Link>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900 whitespace-nowrap">{o.user.name || '—'}</div>
                      <div className="text-xs text-slate-500 mt-0.5 whitespace-nowrap">{o.user.phone || '-'}</div>
                    </td>
                    <td className="px-6 py-4 text-slate-700 font-medium whitespace-nowrap">
                      {o._count.items} item{o._count.items !== 1 ? 's' : ''}
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-semibold text-slate-900 whitespace-nowrap">
                        ₹{Number(o.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-500 whitespace-nowrap">
                      {new Date(o.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => generateInvoice.mutate({ orderId: o.id })}
                        disabled={generateInvoice.isPending}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700 disabled:opacity-50"
                      >
                        {generateInvoice.isPending ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                        {o.invoiceUrl ? 'Download' : 'Generate'}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {o.reconciliationNote && <p className="mb-2 max-w-64 whitespace-normal text-left text-xs font-semibold text-red-800">{o.reconciliationNote}</p>}
                      <Select
                        className={`inline-block w-auto py-1.5! pl-3! pr-8! text-xs! font-semibold border ${STATUS_STYLES[o.status as keyof typeof STATUS_STYLES] || 'bg-slate-50 text-slate-700'} rounded-full cursor-pointer transition-colors focus:ring-2 focus:ring-offset-1 focus:ring-slate-200`}
                        value={o.status}
                        onChange={(e) => {
                          updateStatus.mutate({ orderId: o.id, status: e.target.value as Inputs['order']['adminUpdateOrderStatus']['status'] });
                        }}
                        disabled={updateStatus.isPending || !!o.reconciliationNote}
                      >
                        {(() => {
                          const orderLevels = { PENDING: 0, PROCESSING: 1, SHIPPED: 2, DELIVERED: 3, CANCELLED: 99 };
                          const currentLevel = orderLevels[o.status as keyof typeof orderLevels] ?? 99;
                          
                          return (
                            <>
                              <option value="PENDING" disabled={currentLevel > orderLevels.PENDING}>Pending</option>
                              <option value="PROCESSING" disabled={currentLevel > orderLevels.PROCESSING}>Processing</option>
                              <option value="SHIPPED" disabled={currentLevel > orderLevels.SHIPPED}>Shipped</option>
                              <option value="DELIVERED" disabled={currentLevel > orderLevels.DELIVERED}>Delivered</option>
                              <option value="CANCELLED" disabled={currentLevel > orderLevels.CANCELLED}>Cancelled</option>
                            </>
                          );
                        })()}
                      </Select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}
      </div>
      <ListPager page={page} setPage={setPage} hasMore={(orders?.length ?? 0) > 25} loading={isLoading} />
    </div>
  );
}
