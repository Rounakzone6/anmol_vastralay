import type { Register } from './useRegister';
import { Printer, CheckCircle2, X } from 'lucide-react';
import { RegisterDialog } from './RegisterDialog';

export function ReceiptPreview({
  barcodeRef,
  completedReceipt,
  showReceiptModal,
  setShowReceiptModal,
}: Pick<
  Register,
  'barcodeRef' | 'completedReceipt' | 'showReceiptModal' | 'setShowReceiptModal'
>) {
  return (
    <>
      {showReceiptModal && completedReceipt && (
        <RegisterDialog title="ReceiptPreview">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className="text-emerald-400" />
                <span className="font-bold text-white text-sm">
                  {completedReceipt.status === 'ESTIMATE'
                    ? 'Estimate Generated'
                    : 'Bill Created Successfully!'}
                </span>
              </div>
              <button
                aria-label="Close"
                onClick={() => setShowReceiptModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {/* Receipt Preview Box */}
            <div className="my-4 p-4 rounded-xl bg-white text-black font-mono text-xs overflow-y-auto max-h-[360px] shadow-inner">
              <div className="text-center font-bold text-base tracking-tight">
                ANMOL VASTRALAY
              </div>
              <div className="text-center text-[10px] text-gray-600 mb-1">
                {process.env.NEXT_PUBLIC_STORE_ADDRESS}
              </div>
              <div className="text-center text-[10px] text-gray-500 mb-3">
                {process.env.NEXT_PUBLIC_STORE_GSTIN &&
                  'GSTIN ' + process.env.NEXT_PUBLIC_STORE_GSTIN}
              </div>

              <div className="border-t border-b border-dashed border-gray-400 py-1.5 mb-2 text-[11px]">
                <div className="flex justify-between">
                  <span>{completedReceipt.status === 'ESTIMATE' ? 'Estimate' : 'Invoice'} #{completedReceipt.invoiceNumber}</span>
                  <span>
                    {new Date(completedReceipt.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Cust: {completedReceipt.customerName}</span>
                  <span>{completedReceipt.status === 'ESTIMATE' ? 'UNPAID' : completedReceipt.paymentMethod}</span>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-1.5 mb-2">
                {completedReceipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between text-[11px]">
                    <div className="pr-2 flex-1">
                      <div className="font-semibold truncate">{it.name}</div>
                      <div className="text-[10px] text-gray-500">
                        {it.quantity} × ₹{it.price}{' '}
                        {it.color || it.size
                          ? `(${it.color || ''} ${it.size || ''})`
                          : ''}
                      </div>
                    </div>
                    <div className="font-bold text-right shrink-0">
                      ₹{(it.quantity * it.price).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Breakdown */}
              <div className="border-t border-dashed border-gray-400 pt-1.5 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>₹{completedReceipt.subtotal?.toFixed(2)}</span>
                </div>
                {completedReceipt.discountAmount > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Discount:</span>
                    <span>-₹{completedReceipt.discountAmount.toFixed(2)}</span>
                  </div>
                )}
                {completedReceipt.taxAmount > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>GST:</span>
                    <span>+₹{completedReceipt.taxAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm border-t border-black pt-1">
                  <span>TOTAL:</span>
                  <span>₹{completedReceipt.totalAmount?.toFixed(2)}</span>
                </div>
                {completedReceipt.status !== 'ESTIMATE' && completedReceipt.paymentMethod === 'CASH' &&
                  completedReceipt.changeDue > 0 && (
                    <div className="flex justify-between text-[10px] text-gray-600">
                      <span>Change Returned:</span>
                      <span>₹{completedReceipt.changeDue.toFixed(2)}</span>
                    </div>
                  )}
              </div>

              <div className="text-center text-[10px] text-gray-500 mt-4">
                {completedReceipt.status === 'ESTIMATE' ? 'No payment received' : 'Thank you for shopping at Anmol Vastralay!'}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-amber-500/20"
              >
                <Printer size={15} /> Print Thermal (80mm)
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowReceiptModal(false);
                  barcodeRef.current?.focus();
                }}
                className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-all"
              >
                {completedReceipt.status === 'ESTIMATE' ? 'Resume bill' : 'Close'}
              </button>
            </div>
          </div>
        </RegisterDialog>
      )}
    </>
  );
}
