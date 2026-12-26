import type { Register } from './useRegister';
import { Printer, X, Receipt } from 'lucide-react';
import { RegisterDialog } from './RegisterDialog';

export function BillHistory({
  showRecentModal,
  setShowRecentModal,
  setCompletedReceipt,
  setShowReceiptModal,
  recentBills,
}: Pick<
  Register,
  | 'showRecentModal'
  | 'setShowRecentModal'
  | 'setCompletedReceipt'
  | 'setShowReceiptModal'
  | 'recentBills'
>) {
  return (
    <>
      {showRecentModal && (
        <RegisterDialog title="BillHistory">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Receipt size={16} className="text-violet-400" /> Recent POS
                Invoices
              </h3>
              <button
                aria-label="Close"
                onClick={() => setShowRecentModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto custom-scrollbar">
              {recentBills?.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-white">
                        #{b.invoiceNumber}
                      </span>
                      <span className="text-xs text-slate-300 font-medium">
                        {b.customerName}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {b.itemCount} item(s) • Paid via {b.paymentMethod} •{' '}
                      {new Date(b.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-emerald-400">
                      ₹{b.totalAmount.toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCompletedReceipt({
                          id: b.id,
                          invoiceNumber: b.invoiceNumber,
                          status: b.status,
                          subtotal: b.subtotal,
                          discountAmount: b.discountAmount,
                          taxAmount: b.taxAmount,
                          totalAmount: b.totalAmount,
                          cashTendered: 0,
                          changeDue: 0,
                          customerName: b.customerName,
                          customerPhone: b.customerPhone,
                          items: b.items,
                          paymentMethod: b.paymentMethod,
                          createdAt: b.createdAt,
                        });
                        setShowRecentModal(false);
                        setShowReceiptModal(true);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1"
                    >
                      <Printer size={12} /> Print
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </RegisterDialog>
      )}
    </>
  );
}
