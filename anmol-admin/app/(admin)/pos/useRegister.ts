'use client';

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from 'react';
import { trpc } from '@/lib/trpc';
import { useDebounce } from '@/hooks/use-debounce';
import { toast } from 'sonner';
import { billTotals, tenderError } from './billing';
// ─── Data Types ─────────────────────────────────────────────────────────────
type Variant = {
  id: string;
  color?: string | null;
  size?: string | null;
  sku?: string | null;
  stockQty: number;
};
type StockItem = {
  id: string;
  name: string;
  sellingPrice?: number | string;
  netPrice: number | string;
  variants?: Variant[];
  images?: { url: string }[];
  image?: string | null;
};
type POSCartItem = {
  productId: string;
  variantId?: string;
  name: string;
  color?: string;
  size?: string;
  sku?: string;
  price: number;
  originalPrice: number;
  quantity: number;
  stockQty: number;
  image?: string;
};

type HeldCart = {
  id: string;
  customerName: string;
  customerPhone: string;
  items: POSCartItem[];
  discountAmount: number;
  discountType: 'FLAT' | 'PERCENT';
  taxRate: 0 | 5 | 12 | 18;
  paymentMethod: 'CASH' | 'OFFLINE_UPI' | 'CARD_SWIPE' | 'SPLIT';
  heldAt: Date;
};

type CompletedReceipt = {
  id: string;
  invoiceNumber: string;
  status: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  cashTendered: number;
  changeDue: number;
  customerName: string;
  customerPhone: string;
  items: Array<{
    name: string;
    price: number;
    quantity: number;
    color?: string | null;
    size?: string | null;
  }>;
  paymentMethod: string;
  createdAt: Date | string;
};

export function useRegister() {
  // ─── Terminal States ───────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [cart, setCart] = useState<POSCartItem[]>([]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [enteredName, setCustomerName] = useState('');

  // Barcode Gun state
  const [barcodeInput, setBarcodeInput] = useState('');
  const saleAttempt = useRef({ fingerprint: '', key: '' });
  // React Query publishes pending state on the next render. Scanner and
  // keyboard events can arrive before that render.
  const scanning = useRef(false);
  const charging = useRef(false);
  const barcodeRef = useRef<HTMLInputElement>(null);

  // Financial States
  const [discountType, setDiscountType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [discountVal, setDiscountVal] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<0 | 5 | 12 | 18>(0); // 0 = Inclusive, 5 = 5% GST
  const [paymentMethod, setPaymentMethod] = useState<
    'CASH' | 'OFFLINE_UPI' | 'CARD_SWIPE' | 'SPLIT'
  >('CASH');
  const [cashEntry, setCashEntry] = useState<{
    total: number;
    amount: number;
  } | null>(null);
  const [splitCash, setSplitCash] = useState<number>(0);
  const [splitUPI, setSplitUPI] = useState<number>(0);
  const [sendWhatsApp, setSendWhatsApp] = useState<boolean>(true);
  const [cashierNotes, setCashierNotes] = useState<string>('');

  // Held Carts (parked tabs) with localStorage persistence
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [showHeldModal, setShowHeldModal] = useState(false);

  const storageReady = useRef(false);
  const reloadHeldCarts = useCallback(() => {
    try {
      const rows = JSON.parse(localStorage.getItem('anmol_pos_held_carts') ?? '[]');
      if (!Array.isArray(rows) || rows.some(row => !row?.id || !Array.isArray(row.items)))
        throw Error();
      storageReady.current = true;
      setHeldCarts(rows);
    } catch {
      storageReady.current = false;
      toast.error('Parked bills could not be read. Check register storage.');
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(reloadHeldCarts);
    function changed(event: StorageEvent) {
      if (event.key === 'anmol_pos_held_carts' || event.key === null) reloadHeldCarts();
    }
    window.addEventListener('storage', changed);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('storage', changed);
    };
  }, [reloadHeldCarts]);

  function saveHeldCarts(next: HeldCart[]) {
    if (!storageReady.current) {
      toast.error('Parked bills unavailable. Check register storage.');
      return false;
    }
    try {
      const current = localStorage.getItem('anmol_pos_held_carts') ?? '[]';
      if (JSON.stringify(JSON.parse(current)) !== JSON.stringify(heldCarts)) {
        reloadHeldCarts();
        toast.error('Parked bills changed in another tab. Review the updated list and retry.');
        return false;
      }
      localStorage.setItem('anmol_pos_held_carts', JSON.stringify(next));
      setHeldCarts(next);
      return true;
    } catch {
      toast.error('Parked bills could not be saved.');
      return false;
    }
  }

  // Recent Bills Modal & Drawer
  const [showRecentModal, setShowRecentModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  // Receipt Modal (stores completed receipt data to prevent blank print bug)
  const [completedReceipt, setCompletedReceipt] =
    useState<CompletedReceipt | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // Active Variant Selector Dialog
  const [variantSelectorProduct, setVariantSelectorProduct] =
    useState<StockItem | null>(null);

  const debouncedSearch = useDebounce(search, 250);

  // ─── tRPC Queries ──────────────────────────────────────────────────────────
  const utils = trpc.useUtils();
  const {
    data: productData,
    refetch: refreshProducts,
    isError: catalogError,
    isLoading: isProductsLoading,
  } = trpc.product.list.useQuery({
    search: debouncedSearch || undefined,
    categorySlug: selectedCategory !== 'ALL' ? selectedCategory : undefined,
    pageSize: 40,
  });

  const { data: categoriesData } = trpc.category.list.useQuery({
    includeInactive: false,
  });
  const { data: registerStats, refetch: refetchStats } =
    trpc.pos.getRegisterSummary.useQuery();
  const { data: recentBills, refetch: refetchBills } =
    trpc.pos.getRecentBills.useQuery(
      { limit: 20 },
      { enabled: showRecentModal },
    );

  const barcodeLookup = trpc.pos.barcodeLookup.useMutation();

  const createOrder = trpc.pos.createOrder.useMutation({
    onSuccess: (data: CompletedReceipt) => {
      if (!data?.invoiceNumber) {
        toast.error('Receipt unavailable. Check recent bills.');
        return;
      }
      if (data.status !== 'ESTIMATE')
        saleAttempt.current = { fingerprint: '', key: '' };
      if (data.status === 'ESTIMATE') {
        toast.info(`Estimate ${data.invoiceNumber} generated!`);
      } else {
        toast.success(`Bill #${data.invoiceNumber} created successfully!`);
        void utils.product.list.invalidate();
        void utils.product.getById.invalidate();
        void utils.pos.getRecentBills.invalidate();
        refetchStats();
        if (showRecentModal) refetchBills();
      }

      // Store in dedicated receipt state so receipt never prints blank!
      setCompletedReceipt(data);
      setShowReceiptModal(true);

      if (data.status === 'ESTIMATE') return;
      // Reset cart, payment settings, and customer inputs for next customer
      setCart([]);
      setCustomerPhone('');
      setCustomerName('');
      setDiscountVal(0);
      setDiscountType('FLAT');
      setTaxRate(0);
      setPaymentMethod('CASH');
      setCashEntry(null);
      setSplitCash(0);
      setSplitUPI(0);
      setCashierNotes('');
    },
    onError: (err) => {
      toast.error(err.message || 'Failed to complete checkout');
    },
    onSettled: () => { charging.current = false; },
  });

  // Customer phone live search
  const { data: customerSearchResults } = trpc.pos.customerLookup.useQuery(
    { query: customerPhone },
    { enabled: customerPhone.trim().length >= 4 },
  );

  const matched = customerSearchResults?.find(
    (c) => c.phone === customerPhone.trim(),
  );
  const customerName = enteredName || matched?.name || '';
  const customerIsMember = Boolean(matched?.isMember);

  const {
    subtotal,
    discountAmount,
    taxAmount,
    grandTotal,
    limit,
    discountError,
  } = billTotals(cart, discountType, discountVal, taxRate);
  const cashTendered =
    cashEntry?.total === grandTotal ? cashEntry.amount : grandTotal;
  function setCashTendered(next: React.SetStateAction<number>) {
    setCashEntry({
      total: grandTotal,
      amount: typeof next === 'function' ? next(cashTendered) : next,
    });
  }
  const changeDue = useMemo(() => {
    if (paymentMethod === 'CASH') {
      return Math.max(0, Math.round((cashTendered - grandTotal) * 100) / 100);
    }
    return 0;
  }, [paymentMethod, cashTendered, grandTotal]);

  // ─── Cart Helpers ──────────────────────────────────────────────────────────
  const addItemToCart = useCallback((product: StockItem, variant?: Variant) => {
    const variantId = variant?.id || undefined;
    const stockQty =
      variant?.stockQty ?? product.variants?.[0]?.stockQty ?? 999;
    const unitPrice = Number(product.sellingPrice ?? product.netPrice);

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (it) => it.productId === product.id && it.variantId === variantId,
      );

      if (existingIdx >= 0) {
        const item = prev[existingIdx];
        if (item.quantity + 1 > stockQty) {
          toast.warning(`Maximum available stock reached (${stockQty} units)`);
          return prev;
        }
        const updated = [...prev];
        updated[existingIdx] = { ...item, quantity: item.quantity + 1 };
        return updated;
      }

      if (stockQty <= 0) {
        toast.error('Selected item is currently Out of Stock');
        return prev;
      }

      toast.success(`Added ${product.name} to bill`, { duration: 1500 });
      return [
        ...prev,
        {
          productId: product.id,
          variantId,
          name: product.name,
          color: variant?.color ?? undefined,
          size: variant?.size ?? undefined,
          sku: variant?.sku ?? undefined,
          price: unitPrice,
          originalPrice: unitPrice,
          quantity: 1,
          stockQty,
          image: product.images?.[0]?.url || product.image || undefined,
        },
      ];
    });
  }, []);

  const updateQuantity = (idx: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      const item = next[idx];
      const newQty = item.quantity + delta;

      if (newQty <= 0) {
        next.splice(idx, 1);
        return next;
      }

      if (newQty > item.stockQty) {
        toast.warning(`Only ${item.stockQty} in stock`);
        return prev;
      }

      next[idx] = { ...item, quantity: newQty };
      return next;
    });
  };

  const removeItem = (idx: number) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  };

  // ─── Barcode Gun Handler ───────────────────────────────────────────────────
  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code || charging.current || createOrder.isPending) return;
    if (scanning.current || barcodeLookup.isPending) {
      toast.info('Wait for the previous scan and press Enter again.');
      return;
    }
    scanning.current = true;
    setBarcodeInput('');

    try {
      const result = await barcodeLookup.mutateAsync({ code });
      if (result.found && result.product) {
        if (result.requiresVariantSelection) {
          setVariantSelectorProduct(result.product);
          toast.info(`Product scanned. Please choose color/size variant.`);
        } else if (result.variant) {
          if (result.availableStock <= 0) {
            toast.error(
              `Out of stock: ${result.product.name} (${result.variant.color || ''} ${result.variant.size || ''})`,
            );
          } else {
            addItemToCart(result.product, result.variant);
          }
        } else {
          toast.warning(`No active variants found for ${result.product.name}`);
        }
        barcodeRef.current?.focus();
      } else {
        toast.error(`Barcode/SKU "${code}" not found in catalog`);
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Error scanning barcode',
      );
    } finally {
      scanning.current = false;
    }
  };

  // ─── Hold & Resume Cart System ─────────────────────────────────────────────
  function snapshotBill(): HeldCart {
    return {
      id: `HOLD-${crypto.randomUUID().slice(0, 8)}`,
      customerName: customerName || 'Guest Customer',
      customerPhone,
      items: [...cart],
      discountAmount: discountVal,
      discountType,
      taxRate,
      paymentMethod,
      heldAt: new Date(),
    };
  }

  function busy() {
    if (charging.current || createOrder.isPending) return true;
    if (!scanning.current && !barcodeLookup.isPending) return false;
    toast.info('Wait for the barcode lookup to finish.');
    return true;
  }

  const holdCurrentCart = () => {
    if (busy()) return;
    if (cart.length === 0) {
      toast.warning('Cart is empty, nothing to hold');
      return;
    }
    const newHold = snapshotBill();
    if (!saveHeldCarts([newHold, ...heldCarts])) return;
    clearBill();
    toast.info(`Cart parked as ${newHold.id}! Ready for next customer.`);
  };

  const resumeHeldCart = (held: HeldCart) => {
    if (busy()) return;
    // Persist the entire swap before changing the active bill.
    const next = heldCarts.filter((c) => c.id !== held.id);
    if (cart.length) next.unshift(snapshotBill());
    if (!saveHeldCarts(next)) return;

    setCashEntry(null);
    setSplitCash(0);
    setSplitUPI(0);
    setCart(held.items);
    setCustomerName(
      held.customerName === 'Guest Customer' ? '' : held.customerName,
    );
    setCustomerPhone(held.customerPhone);
    setDiscountVal(held.discountAmount);
    setDiscountType(held.discountType);
    setTaxRate(held.taxRate);
    setPaymentMethod(held.paymentMethod);

    setShowHeldModal(false);
    toast.success(`Resumed held cart ${held.id}`);
  };

  // ─── Checkout Execution ────────────────────────────────────────────────────
  const handleCheckout = (isEstimate: boolean = false) => {
    if (busy()) return;
    if (cart.length === 0) {
      toast.error('Cart is empty!');
      return;
    }

    if (discountError)
      return toast.error('Enter a valid discount up to ₹' + limit.toFixed(2));
    if (customerPhone && !/^\d{10}$/.test(customerPhone.trim()))
      return toast.error('Enter a 10-digit phone number.');
    const error = tenderError(
      paymentMethod,
      grandTotal,
      cashTendered,
      splitCash,
      splitUPI,
    );
    if (error && !isEstimate) return toast.error(error);
    const splitPaymentsPayload =
      paymentMethod === 'SPLIT'
        ? [
            { method: 'CASH' as const, amount: Number(splitCash) },
            { method: 'OFFLINE_UPI' as const, amount: Number(splitUPI) },
          ]
        : undefined;

    const fingerprint = JSON.stringify([
      cart,
      customerPhone,
      customerName,
      sendWhatsApp,
      cashierNotes,
      paymentMethod,
      splitPaymentsPayload,
      grandTotal,
      discountAmount,
      taxRate,
      cashTendered,
    ]);
    if (!isEstimate && fingerprint !== saleAttempt.current.fingerprint) {
      saleAttempt.current = { fingerprint, key: crypto.randomUUID() };
    }
    charging.current = true;
    createOrder.mutate({
      idempotencyKey: isEstimate ? undefined : saleAttempt.current.key,
      expectedAmountPaise: Math.round(grandTotal * 100),
      items: cart.map((it) => ({
        productId: it.productId,
        variantId: it.variantId,
        quantity: it.quantity,
      })),
      paymentMethod,
      splitPayments: splitPaymentsPayload,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      discountAmount,
      taxRate,
      isEstimate,
      cashTendered: paymentMethod === 'CASH' ? Number(cashTendered) : undefined,
      sendWhatsApp: sendWhatsApp && Boolean(customerPhone.trim()),
      notes: cashierNotes || undefined,
    });
  };

  // ─── Keyboard Shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        createOrder.isPending ||
        (e.key !== 'Escape' && document.querySelector('dialog[open]'))
      )
        return;
      // F2 -> New Bill / Focus Barcode
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeRef.current?.focus();
      }
      // F3 -> Focus barcode input
      if (e.key === 'F3') {
        e.preventDefault();
        barcodeRef.current?.focus();
      }
      // F4 -> Hold Cart
      if (e.key === 'F4') {
        e.preventDefault();
        holdCurrentCart();
      }
      // Escape -> close open modals
      if (e.key === 'Escape') {
        setShowReceiptModal(false);
        setShowHeldModal(false);
        setShowRecentModal(false);
        setShowRegisterModal(false);
        setVariantSelectorProduct(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const products = useMemo<Array<StockItem & { variants: Variant[]; category?: {name:string} | null; brand?: string | null }>>(() => productData?.items || [], [productData]);
  const categories = useMemo(() => categoriesData || [], [categoriesData]);

  function clearBill() {
    if (busy()) return;
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountVal(0);
    setDiscountType('FLAT');
    setTaxRate(0);
    setPaymentMethod('CASH');
    setCashEntry(null);
    setSplitCash(0);
    setSplitUPI(0);
    setCashierNotes('');
  }
  return {
    heldCarts,
    setShowHeldModal,
    setShowRecentModal,
    setShowRegisterModal,
    registerStats,
    search,
    setSearch,
    selectedCategory,
    setSelectedCategory,
    cart,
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
    customerPhone,
    setCustomerPhone,
    customerName,
    setCustomerName,
    customerIsMember,

    updateQuantity,
    removeItem,
    holdCurrentCart,
    clearBill,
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
    variantSelectorProduct,
    showHeldModal,
    resumeHeldCart,
    showRecentModal,
    setCompletedReceipt,
    setShowReceiptModal,
    recentBills,
    showRegisterModal,
    completedReceipt,
    showReceiptModal,
  };
}
export type Register = ReturnType<typeof useRegister>;
