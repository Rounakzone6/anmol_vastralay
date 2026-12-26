import type { Register } from './useRegister';
import { X, IndianRupee } from 'lucide-react';
import { RegisterDialog } from './RegisterDialog';

export function ShiftReport({
  showRegisterModal,
  setShowRegisterModal,
  registerStats,
}: Pick<
  Register,
  'showRegisterModal' | 'setShowRegisterModal' | 'registerStats'
>) {
  return (
    <>
      {showRegisterModal && (
        <RegisterDialog title="ShiftReport">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <IndianRupee size={16} className="text-amber-400" />{' '}
                Today&apos;s Register Summary
              </h3>
              <button
                aria-label="Close"
                onClick={() => setShowRegisterModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
                  Total POS Sales Today
                </p>
                <p className="text-3xl font-black text-emerald-400 font-mono mt-1">
                  ₹{(registerStats?.totalSales ?? 0).toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {registerStats?.billsCount ?? 0} Invoices Generated (Avg ₹
                  {registerStats?.averageBill ?? 0}/bill)
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <p className="text-slate-400">Cash</p>
                  <p className="font-bold text-white font-mono mt-0.5">
                    ₹{(registerStats?.cashTotal ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <p className="text-slate-400">UPI/QR</p>
                  <p className="font-bold text-white font-mono mt-0.5">
                    ₹{(registerStats?.upiTotal ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <p className="text-slate-400">Card</p>
                  <p className="font-bold text-white font-mono mt-0.5">
                    ₹{(registerStats?.cardTotal ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </RegisterDialog>
      )}
    </>
  );
}
