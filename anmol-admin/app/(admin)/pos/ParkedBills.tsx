import type { Register } from './useRegister';
import { Pause, Play, X } from 'lucide-react';
import { RegisterDialog } from './RegisterDialog';
import { billTotals } from './billing';

export function ParkedBills({
  heldCarts,
  showHeldModal,
  setShowHeldModal,
  resumeHeldCart,
}: Pick<
  Register,
  'heldCarts' | 'showHeldModal' | 'setShowHeldModal' | 'resumeHeldCart'
>) {
  return (
    <>
      {showHeldModal && (
        <RegisterDialog title="ParkedBills">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Pause size={16} className="text-amber-400" /> Parked & Held
                Carts
              </h3>
              <button
                aria-label="Close"
                onClick={() => setShowHeldModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {heldCarts.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No held carts currently parked.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar">
                {heldCarts.map((h) => {
                  const { grandTotal: heldTotal } = billTotals(
                    h.items, h.discountType, h.discountAmount, h.taxRate,
                  );
                  return (
                    <div
                      key={h.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-amber-400">
                            {h.id}
                          </span>
                          <span className="text-xs font-semibold text-white">
                            {h.customerName}
                          </span>
                          {h.customerPhone && (
                            <span className="text-[11px] text-slate-500">
                              ({h.customerPhone})
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {h.items.length} item(s) • Total: ₹
                          {heldTotal.toLocaleString('en-IN')} •{' '}
                          {new Date(h.heldAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => resumeHeldCart(h)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 transition-all"
                      >
                        <Play size={12} /> Resume
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </RegisterDialog>
      )}
    </>
  );
}
