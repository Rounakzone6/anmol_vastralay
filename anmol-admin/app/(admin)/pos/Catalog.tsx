import type { Register } from './useRegister';
import {
  Search,
  ShoppingBag,
  Plus,
  ScanBarcode,
  X,
  RefreshCw,
} from 'lucide-react';

export function Catalog({
  search,
  setSearch,
  selectedCategory,
  setSelectedCategory,
  barcodeInput,
  setBarcodeInput,
  barcodeRef,
  setVariantSelectorProduct,
  refreshProducts,
  catalogError,
  isProductsLoading,
  barcodeLookup,
  addItemToCart,
  handleBarcodeSubmit,
  products,
  categories,
}: Pick<
  Register,
  | 'search'
  | 'setSearch'
  | 'selectedCategory'
  | 'setSelectedCategory'
  | 'barcodeInput'
  | 'setBarcodeInput'
  | 'barcodeRef'
  | 'setVariantSelectorProduct'
  | 'refreshProducts'
  | 'catalogError'
  | 'isProductsLoading'
  | 'barcodeLookup'
  | 'addItemToCart'
  | 'handleBarcodeSubmit'
  | 'products'
  | 'categories'
>) {
  return (
    <>
      <div className="min-w-0 flex-1 flex flex-col p-4 overflow-hidden border-r border-slate-800 bg-slate-950/60">
        {catalogError && (
          <button onClick={() => refreshProducts()} role="alert">
            Catalog unavailable · Retry
          </button>
        )}

        {/* Barcode & Search Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-4 shrink-0">
          {/* Barcode Gun Fast Input */}
          <form
            onSubmit={handleBarcodeSubmit}
            className="md:col-span-5 relative"
          >
            <ScanBarcode
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-400"
              size={18}
            />
            <input
              aria-label="Scan barcode or SKU"
              ref={barcodeRef}
              type="text"
              placeholder="Scan Barcode / SKU + Enter (F2)"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-900 border border-amber-500/30 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20 text-sm text-white placeholder-slate-500 outline-none transition-all shadow-inner font-mono"
            />
            {barcodeLookup.isPending && (
              <RefreshCw
                size={16}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-amber-400"
              />
            )}
          </form>

          {/* Keyword Search Input */}
          <div className="md:col-span-7 relative">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              size={18}
            />
            <input
              aria-label="Search products"
              type="text"
              placeholder="Search Sarees, Kurtis, Suits, Brands..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-[#85142b] focus:ring-2 focus:ring-[#85142b]/20 text-sm text-white placeholder-slate-500 outline-none transition-all"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Badges */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 shrink-0 custom-scrollbar">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              selectedCategory === 'ALL'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800'
            }`}
          >
            All Items
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                selectedCategory === cat.slug
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid Catalog */}
        <div className="flex-1 max-h-[54dvh] xl:max-h-[calc(100dvh-14rem)] overflow-y-auto custom-scrollbar pr-1">
          {isProductsLoading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-3 text-slate-500">
              <RefreshCw size={28} className="animate-spin text-amber-500" />
              <p className="text-xs uppercase tracking-wider font-semibold">
                Loading Catalog...
              </p>
            </div>
          ) : products.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center gap-3 text-slate-500">
              <ShoppingBag size={40} className="opacity-30" />
              <p className="text-sm">
                No products found matching &ldquo;{search}&rdquo;
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
              {products.map((product) => {
                const hasVariants =
                  product.variants && product.variants.length > 0;
                const totalStock = hasVariants
                  ? product.variants.reduce((s, v) => s + v.stockQty, 0)
                  : 999;
                const isOutOfStock = totalStock <= 0;

                return (
                  <div
                    key={product.id}
                    className={`group relative flex flex-col justify-between p-3 rounded-2xl bg-slate-900/90 border transition-all duration-200 overflow-hidden ${
                      isOutOfStock
                        ? 'border-red-900/30 opacity-60'
                        : 'border-slate-800/80 hover:border-amber-500/40 hover:bg-slate-850 hover:shadow-xl hover:shadow-amber-500/5'
                    }`}
                  >
                    <div>
                      {/* Image & Stock Badge */}
                      <div className="aspect-square rounded-xl bg-slate-950 overflow-hidden relative mb-2.5">
                        {product.images?.[0] ? (
                          <img
                            src={product.images[0].url}
                            alt={product.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-700">
                            <ShoppingBag size={32} />
                          </div>
                        )}

                        {/* Stock Pill */}
                        <div
                          className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-md ${
                            isOutOfStock
                              ? 'bg-red-500/80 text-white'
                              : totalStock <= 5
                                ? 'bg-amber-500/80 text-slate-950'
                                : 'bg-emerald-500/80 text-white'
                          }`}
                        >
                          {isOutOfStock ? 'Sold Out' : `${totalStock} Left`}
                        </div>
                      </div>

                      {/* Title & Brand */}
                      <h4 className="text-xs font-semibold text-white line-clamp-2 leading-tight">
                        {product.name}
                      </h4>
                      <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {product.category?.name || product.brand || 'Apparel'}
                      </p>
                    </div>

                    {/* Pricing & Add Trigger */}
                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-amber-400">
                          ₹
                          {Number(
                            product.sellingPrice ?? product.netPrice,
                          ).toLocaleString('en-IN')}
                        </span>
                      </div>

                      {hasVariants && product.variants.length > 1 ? (
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => setVariantSelectorProduct(product)}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-300 text-[11px] font-semibold transition-all border border-slate-700"
                        >
                          Variants ({product.variants.length})
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() =>
                            addItemToCart(product, product.variants?.[0])
                          }
                          className="p-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all disabled:opacity-30 disabled:hover:bg-slate-800"
                          aria-label={'Add ' + product.name}
                          title="Add to cart"
                        >
                          <Plus size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
