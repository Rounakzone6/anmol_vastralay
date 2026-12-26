import type { Register } from './useRegister';
import { Pause, IndianRupee, Receipt } from 'lucide-react';

export function CounterHeader({
  heldCarts,
  setShowHeldModal,
  setShowRecentModal,
  setShowRegisterModal,
  registerStats,
}: Pick<
  Register,
  | 'heldCarts'
  | 'setShowHeldModal'
  | 'setShowRecentModal'
  | 'setShowRegisterModal'
  | 'registerStats'
>) {
  return (
    <>
      <header className="min-h-16 flex-wrap gap-2 py-2 px-4 sm:px-6 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 flex items-center justify-between z-30 shrink-0 print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-[#85142b] flex items-center justify-center shadow-md border border-amber-400/30 font-bold text-white text-base">
            AV
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span>Anmol Vastralay POS</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold">
                Counter 1
              </span>
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Press{' '}
              <kbd className="px-1 py-0.2 bg-slate-800 rounded text-slate-300">
                F2
              </kbd>{' '}
              to scan a barcode
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Register Summary Pill */}
          <button
            aria-label="Shift summary"
            onClick={() => setShowRegisterModal(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-all"
          >
            <IndianRupee size={14} className="text-amber-400" />
            <span className="hidden md:inline">Today:</span>
            <span className="font-bold text-emerald-400">
              ₹{(registerStats?.totalSales ?? 0).toLocaleString('en-IN')}
            </span>
            <span className="text-slate-400 text-[11px]">
              ({registerStats?.billsCount ?? 0} bills)
            </span>
          </button>

          {/* Held Button */}
          <button
            aria-label="Held bills"
            onClick={() => setShowHeldModal(true)}
            className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-all"
          >
            <Pause size={13} className="text-amber-400" />
            <span className="inline">Held</span>
            {heldCarts.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] flex items-center justify-center">
                {heldCarts.length}
              </span>
            )}
          </button>

          {/* Bills Button */}
          <button
            aria-label="Recent bills"
            onClick={() => setShowRecentModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-all"
          >
            <Receipt size={14} className="text-violet-400" />
            <span className="inline">Bills</span>
          </button>
        </div>
      </header>
    </>
  );
}
