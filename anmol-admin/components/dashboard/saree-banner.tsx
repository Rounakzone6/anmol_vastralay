import Link from 'next/link';
import { Plus, ScanBarcode } from 'lucide-react';

export function SareeBanner() {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-5 border-b border-slate-200 pb-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-violet-700">Anmol Vastralay</p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">Store overview</h1>
      </div>
      <div className="flex flex-wrap gap-3 text-sm font-semibold">
        <Link className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 hover:bg-slate-50" href="/products/new"><Plus size={17}/> Add product</Link>
        <Link className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-3 text-white hover:bg-violet-700" href="/pos"><ScanBarcode size={17}/> Open register</Link>
      </div>
    </header>
  );
}
