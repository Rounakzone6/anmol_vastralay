import type { Register } from './useRegister';
import {
  CreditCard,
  Printer,
  FileText,
  RefreshCw,
  QrCode,
  IndianRupee,
  Layers,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
const merchant = process.env.NEXT_PUBLIC_STORE_UPI?.trim();

export function Tender({
  cart,
  discountType,
  setDiscountType,
  discountVal,
  setDiscountVal,
  taxRate,
  setTaxRate,
  paymentMethod,
  setPaymentMethod,
  cashTendered,
  setCashTendered,
  splitCash,
  setSplitCash,
  splitUPI,
  setSplitUPI,
  sendWhatsApp,
  setSendWhatsApp,
  createOrder,
  subtotal,
  discountAmount,
  taxAmount,
  grandTotal,
  limit,
  discountError,
  changeDue,
  handleCheckout,
}: Pick<
  Register,
  | 'cart'
  | 'discountType'
  | 'setDiscountType'
  | 'discountVal'
  | 'setDiscountVal'
  | 'taxRate'
  | 'setTaxRate'
  | 'paymentMethod'
  | 'setPaymentMethod'
  | 'cashTendered'
  | 'setCashTendered'
  | 'splitCash'
  | 'setSplitCash'
  | 'splitUPI'
  | 'setSplitUPI'
  | 'sendWhatsApp'
  | 'setSendWhatsApp'
  | 'createOrder'
  | 'subtotal'
  | 'discountAmount'
  | 'taxAmount'
  | 'grandTotal'
  | 'limit'
  | 'discountError'
  | 'changeDue'
  | 'handleCheckout'
>) {
  const upiQrString =
    `upi://pay?pa=${encodeURIComponent(merchant || '')}` +
    `&pn=${encodeURIComponent('Anmol Vastralay')}` +
    `&am=${encodeURIComponent(grandTotal.toFixed(2))}` +
    `&cu=INR&tn=${encodeURIComponent('POS-BILL')}`;
  return (
    <>
      <div className="p-3.5 bg-slate-950/90 border-t border-slate-800 space-y-3 shrink-0">
        {discountError && (
          <p role="alert" className="text-amber-300">
            Maximum discount ₹{limit.toFixed(2)} · 25%
          </p>
        )}
        {/* Financial Rows */}
        <div className="space-y-1.5 text-xs text-slate-300">
          <div className="flex justify-between">
            <span className="text-slate-400">Subtotal:</span>
            <span className="font-mono">₹{subtotal.toFixed(2)}</span>
          </div>

          {/* Discount Input & Type Toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Discount:</span>
              <div className="flex bg-slate-900 rounded p-0.5 border border-slate-800 text-[10px]">
                <button
                  type="button"
                  onClick={() => setDiscountType('FLAT')}
                  className={`px-1.5 py-0.2 rounded font-bold ${
                    discountType === 'FLAT'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400'
                  }`}
                >
                  ₹
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('PERCENT')}
                  className={`px-1.5 py-0.2 rounded font-bold ${
                    discountType === 'PERCENT'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400'
                  }`}
                >
                  %
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <input
                type="number"
                min="0"
                placeholder="0"
                aria-label="Discount"
                value={discountVal || ''}
                onChange={(e) => setDiscountVal(Number(e.target.value))}
                className="w-20 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-right font-mono text-xs text-white outline-none focus:border-amber-400"
              />
              {discountAmount > 0 && (
                <span className="text-red-400 font-mono text-[11px]">
                  (-₹{discountAmount.toFixed(2)})
                </span>
              )}
            </div>
          </div>

          {/* Tax / GST Rate Picker */}
          <div className="flex items-center justify-between">
            <span className="text-slate-400">GST Tax:</span>
            <div className="flex items-center gap-1.5">
              {([0, 5, 12, 18] as const).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setTaxRate(rate)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                    taxRate === rate
                      ? 'bg-amber-500/20 border border-amber-400 text-amber-300'
                      : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {rate === 0 ? 'Inclusive' : `${rate}%`}
                </button>
              ))}
              {taxAmount > 0 && (
                <span className="text-emerald-400 font-mono text-[11px]">
                  +₹{taxAmount.toFixed(2)}
                </span>
              )}
            </div>
          </div>

          {/* Grand Total Display */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-sm font-bold">
            <span className="text-white text-base">Grand Total:</span>
            <span className="text-2xl font-black text-amber-400 font-mono tracking-tight">
              ₹{grandTotal.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Payment Mode Selector */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          {[
            { id: 'CASH', label: 'Cash', icon: IndianRupee },
            { id: 'OFFLINE_UPI', label: merchant ? 'UPI QR' : 'UPI', icon: QrCode },
            { id: 'CARD_SWIPE', label: 'Card', icon: CreditCard },
            { id: 'SPLIT', label: 'Split', icon: Layers },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
              className={`py-2 px-1 rounded-xl text-xs font-semibold flex flex-col items-center gap-1 transition-all border ${
                paymentMethod === m.id
                  ? 'bg-amber-500/15 border-amber-400 text-amber-300 shadow-md shadow-amber-500/10'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-850 hover:text-white'
              }`}
            >
              <m.icon size={15} />
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {/* Specific Payment Inputs */}
        {paymentMethod === 'CASH' && (
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-medium">Cash Given:</span>
              <input
                type="number"
                min="0"
                aria-label="Cash tendered"
                value={cashTendered || ''}
                onChange={(e) => setCashTendered(Number(e.target.value))}
                className="w-28 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-right font-mono font-bold text-white text-sm focus:border-amber-400 outline-none"
              />
            </div>

            {/* Quick Cash Presets */}
            <div className="flex items-center justify-end gap-1.5">
              {[500, 1000, 2000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setCashTendered((prev) => (prev || 0) + preset)
                  }
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-300"
                >
                  +{preset}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCashTendered(grandTotal)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-amber-400"
              >
                Exact
              </button>
            </div>

            {changeDue > 0 && (
              <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-xs font-bold text-emerald-400">
                <span>Return Change (वापसी):</span>
                <span className="text-base font-mono">
                  ₹{changeDue.toFixed(2)}
                </span>
              </div>
            )}
          </div>
        )}

        {paymentMethod === 'OFFLINE_UPI' && !merchant && (
          <p role="status">
            Use the store UPI terminal and confirm payment before billing.
          </p>
        )}
        {paymentMethod === 'OFFLINE_UPI' && merchant && (
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
            <div className="bg-white p-1.5 rounded-lg shrink-0">
              <QRCodeSVG value={upiQrString} size={68} />
            </div>
            <div className="flex-1 text-xs">
              <p className="font-bold text-white flex items-center gap-1.5">
                <QrCode size={14} className="text-amber-400" /> Scan to Pay
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Customer scans via GPay, PhonePe, or Paytm for exact ₹
                {grandTotal}
              </p>
              <span className="inline-block mt-1 text-[10px] font-mono text-amber-400 bg-amber-500/10 px-1.5 py-0.2 rounded">
                {merchant}
              </span>
            </div>
          </div>
        )}

        {paymentMethod === 'SPLIT' && (
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Cash Amount:</span>
              <input
                type="number"
                min="0"
                placeholder="0"
                aria-label="Cash portion"
                value={splitCash || ''}
                onChange={(e) => setSplitCash(Number(e.target.value))}
                className="w-24 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-right font-mono text-white outline-none"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">UPI/Card Amount:</span>
              <input
                type="number"
                min="0"
                placeholder="0"
                aria-label="UPI portion"
                value={splitUPI || ''}
                onChange={(e) => setSplitUPI(Number(e.target.value))}
                className="w-24 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-right font-mono text-white outline-none"
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-800">
              <span>
                Split Total: ₹
                {(Number(splitCash) + Number(splitUPI)).toFixed(2)}
              </span>
              <span>Required: ₹{grandTotal.toFixed(2)}</span>
            </div>
          </div>
        )}

        {/* WhatsApp Digital Receipt Option */}
        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 select-none">
            <input
              type="checkbox"
              checked={sendWhatsApp}
              onChange={(e) => setSendWhatsApp(e.target.checked)}
              className="rounded text-amber-500 focus:ring-amber-400 bg-slate-900 border-slate-700 w-4 h-4"
            />
            <span>Send WhatsApp Receipt 📲</span>
          </label>
        </div>

        {/* Final Action Buttons */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={createOrder.isPending || cart.length === 0}
            onClick={() => handleCheckout(true)}
            className="flex-1 py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
          >
            <FileText size={14} /> Estimate
          </button>

          <button
            type="button"
            disabled={createOrder.isPending || cart.length === 0}
            onClick={() => handleCheckout(false)}
            className="flex-[2.5] py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50 active:scale-[0.98]"
          >
            {createOrder.isPending ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                <span>Processing Bill...</span>
              </>
            ) : (
              <>
                <Printer size={16} />
                <span>Complete sale</span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
}
