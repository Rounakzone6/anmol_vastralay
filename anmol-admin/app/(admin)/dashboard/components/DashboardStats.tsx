import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { formatCurrency } from '@/lib/format';

type DashboardStatsProps = {
  categoriesCount: number | '—';
  activeProducts: number;
  lowStock: number;
  customersCount: number | '—';
  totalOnlineAmount: number;
};

export function DashboardStats({
  categoriesCount,
  activeProducts,
  lowStock,
  customersCount,
  totalOnlineAmount,
}: DashboardStatsProps) {
  const figures = [
    { label: 'Online receipts', value: formatCurrency(totalOnlineAmount), href: '/payments' },
    { label: 'Low stock', value: lowStock, href: '/products' },
    { label: 'Active products', value: activeProducts, href: '/products' },
    { label: 'Categories', value: categoriesCount, href: '/categories' },
    { label: 'Customers', value: customersCount, href: '/customers' },
  ];
  return <section aria-label="Store totals" className="grid grid-cols-2 xl:grid-cols-[1.4fr_repeat(4,1fr)] border-y border-slate-200 bg-white">
    {figures.map(({label,value,href}) => <Link key={label} href={href}
      className="min-w-0 border-b border-r border-slate-100 p-4 first:col-span-2 xl:first:col-span-1 hover:bg-violet-50">
      <span className="flex items-center justify-between gap-2 text-sm text-slate-600">{label}<ArrowUpRight size={15}/></span>
      <strong className={label === 'Low stock' && lowStock ? 'block mt-2 text-2xl text-amber-800' : 'block mt-2 text-2xl text-slate-950 break-words'}>{value}</strong>
    </Link>)}
  </section>;
}
