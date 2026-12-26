import type { Register } from './useRegister';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  User,
  Crown,
  Pause,
} from 'lucide-react';

export function Basket({
  cart,
  customerPhone,
  setCustomerPhone,
  customerName,
  setCustomerName,
  customerIsMember,
  updateQuantity,
  removeItem,
  holdCurrentCart,
  clearBill,
}: Pick<
  Register,
  | 'cart'
  | 'customerPhone'
  | 'setCustomerPhone'
  | 'customerName'
  | 'setCustomerName'
  | 'customerIsMember'
  | 'updateQuantity'
  | 'removeItem'
  | 'holdCurrentCart'
  | 'clearBill'
>) {
  return (
    <>
      {/* Customer Intelligence Header */}
      <div className="p-3.5 bg-slate-900 border-b border-slate-800 shrink-0">
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
          <span className="font-semibold uppercase tracking-wider flex items-center gap-1.5">
            <User size={13} className="text-amber-400" /> Customer Info
          </span>
          {customerIsMember && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-bold">
              <Crown size={11} /> VIP Royal Club
            </span>
          )}
        </div>

        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-12 sm:col-span-5 relative">
            <input
              type="text"
              placeholder="Phone Number"
              value={customerPhone}
              aria-label="Customer phone"
              inputMode="tel"
              maxLength={10}
              onChange={(e) => {
                setCustomerPhone(e.target.value.replace(/\D/g, ''));
                setCustomerName('');
              }}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-amber-400 outline-none font-mono"
            />
          </div>
          <div className="col-span-12 sm:col-span-7 relative">
            <input
              type="text"
              placeholder="Customer Name (Walk-in)"
              aria-label="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-amber-400 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Cart Items List */}
      <div className="min-h-36 max-h-80 overflow-y-auto p-3.5 space-y-2 custom-scrollbar">
        {cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-600 gap-3 py-12">
            <div className="w-16 h-16 rounded-full bg-slate-950 flex items-center justify-center border border-slate-800">
              <ShoppingBag size={24} className="opacity-40" />
            </div>
            <p className="text-xs font-medium text-slate-400">Cart is empty</p>
            <p className="text-[11px] text-slate-600 text-center max-w-[200px]">
              Scan a barcode or tap products from the catalog to add items.
            </p>
          </div>
        ) : (
          cart.map((item, idx) => (
            <div
              key={`${item.productId}-${item.variantId || idx}`}
              className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3 group hover:border-slate-700 transition-colors"
            >
              {/* Left: Thumbnail & Details */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg bg-slate-900 overflow-hidden shrink-0 border border-slate-800">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-700 text-xs">
                      AV
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-200 truncate leading-snug">
                    {item.name}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                    {(item.color || item.size) && (
                      <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 font-mono">
                        {item.color} {item.size}
                      </span>
                    )}
                    <span>@ ₹{item.price}</span>
                  </div>
                </div>
              </div>

              {/* Quantity Stepper */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center bg-slate-900 rounded-lg border border-slate-800 p-0.5">
                  <button
                    type="button"
                    aria-label={'Decrease ' + item.name}
                    onClick={() => updateQuantity(idx, -1)}
                    className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95"
                  >
                    <Minus size={12} />
                  </button>
                  <span className="w-6 text-center text-xs font-bold font-mono text-white">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={'Increase ' + item.name}
                    onClick={() => updateQuantity(idx, 1)}
                    className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95"
                  >
                    <Plus size={12} />
                  </button>
                </div>

                <div className="w-16 text-right font-mono font-bold text-xs text-amber-400">
                  ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                </div>

                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  title="Remove item"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Cart Action Buttons */}
      {cart.length > 0 && (
        <div className="px-3.5 py-1.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs shrink-0">
          <span className="text-slate-400 font-medium">
            {cart.reduce((s, it) => s + it.quantity, 0)} Items in Cart
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={holdCurrentCart}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 text-[11px] font-semibold flex items-center gap-1 transition-colors"
            >
              <Pause size={12} /> Hold Cart (F4)
            </button>
            <button
              type="button"
              onClick={() => clearBill()}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-red-950 text-red-400 text-[11px] font-semibold transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </>
  );
}
