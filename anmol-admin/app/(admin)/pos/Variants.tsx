import type { Register } from './useRegister';
import { Plus, X } from 'lucide-react';
import { RegisterDialog } from './RegisterDialog';

export function Variants({
  variantSelectorProduct,
  setVariantSelectorProduct,
  addItemToCart,
}: Pick<
  Register,
  'variantSelectorProduct' | 'setVariantSelectorProduct' | 'addItemToCart'
>) {
  return (
    <>
      {variantSelectorProduct && (
        <RegisterDialog title="Variants">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-bold text-white text-base leading-snug">
                  {variantSelectorProduct.name}
                </h3>
                <p className="text-xs text-amber-400 font-mono mt-0.5">
                  ₹
                  {Number(
                    variantSelectorProduct.sellingPrice ??
                      variantSelectorProduct.netPrice,
                  ).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                aria-label="Close"
                onClick={() => setVariantSelectorProduct(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-400 mb-3 uppercase tracking-wider font-semibold">
              Select Color & Size:
            </p>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
              {variantSelectorProduct.variants?.map((v) => {
                const isOutOfStock = v.stockQty <= 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => {
                      addItemToCart(variantSelectorProduct, v);
                      setVariantSelectorProduct(null);
                    }}
                    className={`w-full p-3 rounded-xl flex items-center justify-between text-xs transition-all border ${
                      isOutOfStock
                        ? 'border-slate-800 bg-slate-950/40 text-slate-600 cursor-not-allowed'
                        : 'border-slate-800 bg-slate-950 hover:border-amber-400 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-amber-500/80" />
                      <span className="font-semibold">{v.color}</span>
                      {v.size && (
                        <span className="text-slate-400">({v.size})</span>
                      )}
                      {v.sku && (
                        <span className="font-mono text-[10px] text-slate-500">
                          [{v.sku}]
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 font-mono">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          isOutOfStock
                            ? 'bg-red-500/10 text-red-400'
                            : 'bg-emerald-500/10 text-emerald-400'
                        }`}
                      >
                        {isOutOfStock ? '0 in stock' : `${v.stockQty} in stock`}
                      </span>
                      <Plus
                        size={14}
                        className={
                          isOutOfStock ? 'opacity-0' : 'text-amber-400'
                        }
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </RegisterDialog>
      )}
    </>
  );
}
