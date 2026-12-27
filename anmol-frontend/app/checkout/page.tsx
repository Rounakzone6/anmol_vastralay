'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Script from 'next/script';
import { trpc } from '@/lib/trpc';
import { useAuth } from '@/lib/useAuth';
import { cartIssue } from '@/lib/cartAvailability';
import { checkoutTotals } from '@/lib/checkout';
import { ShieldCheck, Truck, ArrowLeft } from 'lucide-react';
import { ShippingForm } from '@/app/checkout/components/ShippingForm';
import { PaymentOptions } from '@/app/checkout/components/PaymentOptions';
import { OrderSummary } from '@/app/checkout/components/OrderSummary';
import VaultOrderLoader from '@/components/loaders/VaultOrderLoader';


export default function CheckoutPage() {
  const attempt = useRef({ fingerprint: "", key: "" });
  const addressInitialized = useRef(false);
  const router = useRouter();
  const { user, isAuthenticated, isHydrated } = useAuth();
  
  const [shippingAddress, setShippingAddress] = useState('');
  const [selectedAddressId, setSelectedAddressId] = useState<string | 'new'>('new');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'RAZORPAY'>('RAZORPAY');
  const [checkoutError, setCheckoutError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountPercent: number } | null>(null);

  const utils = trpc.useUtils();
  const { data: cart, isLoading, isError: cartFailed, refetch: reloadCart } = trpc.cart.getCart.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const { data: addresses, isLoading: isLoadingAddresses } = trpc.customer.getAddresses.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const { data: myMembership } = trpc.membership.getMyMembership.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchOnWindowFocus: true,
  });
  const { data: plan } = trpc.membership.getPlan.useQuery();

  const isMember = !!myMembership?.isMember;
  const deliveryCharge = isMember ? 0 : (plan?.deliveryCharge ?? 20);

  const formatAddress = (addr: any) => {
    const parts: string[] = [];
    if (addr.fullName) parts.push(addr.fullName);
    if (addr.phone) parts.push(addr.phone);
    if (addr.street) parts.push(addr.street);
    parts.push(`${addr.city}, ${addr.state} ${addr.zipCode}`);
    if (addr.country) parts.push(addr.country);
    return parts.join(', ');
  };

  useEffect(() => {
    if (!addressInitialized.current && addresses && addresses.length > 0) {
      const defaultAddr = addresses.find((a: any) => a.isDefault) || addresses[0];
      setSelectedAddressId(defaultAddr.id);
      setShippingAddress(formatAddress(defaultAddr));
      addressInitialized.current = true;
    }
  }, [addresses]);

  const showOrder = (orderId: string) => {
    void utils.cart.getCart.invalidate();
    void utils.order.getOrderHistory.invalidate();
    void utils.order.getOrderDetails.invalidate({ orderId });
    router.replace('/orders/' + encodeURIComponent(orderId));
  };

  const verifyPayment = trpc.payment.verifyRazorpayPayment.useMutation({
    onSuccess: (payment) => {
      if (payment.review) {
        void utils.order.getOrderHistory.invalidate();
        setCheckoutError('Payment received. Your order needs a stock review. Please do not pay again.');
        return;
      }
      showOrder(payment.orderId);
    },
    onError: (err) => setCheckoutError('Payment verification failed: ' + err.message),
  });

  const createOrder = trpc.order.createOrder.useMutation({
    onSuccess: (data) => {
      if (data.method === 'COD') {
        showOrder(data.orderId);
      } else if (data.method === 'RAZORPAY') {
        // Initialize Razorpay
        const options = {
          key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
          amount: Math.round(data.amount * 100),
          currency: 'INR',
          name: 'Anmol Vastralay',
          description: 'Secure Checkout',
          order_id: data.razorpayOrderId,
          handler: function (response: any) {
            verifyPayment.mutate({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
          },
          prefill: {
            name: user?.name || undefined,
            email: user?.email || undefined,
            contact: user?.phone || undefined,
          },
          theme: {
            color: '#85142b',
          },
          modal: {
            ondismiss: () => {
              setCheckoutError(
                'Payment window closed. Check your orders before paying again if money was debited.',
              );
            },
          },
        };
        const rzp = new (window as any).Razorpay(options);
        rzp.on('payment.failed', function (response: any) {
          setCheckoutError('Payment failed: ' + response.error.description);
        });
        rzp.open();
      }
    },
    onError: (err) => setCheckoutError(err.message),
  });

  if (!isHydrated) {
    return <VaultOrderLoader message="Checking Royal Authentication..." subtitle="Securing your checkout credentials" />;
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center px-4 bg-gray-50">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 max-w-md w-full">
          <ShieldCheck className="w-16 h-16 text-[#85142b] mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Secure Checkout</h2>
          <p className="text-gray-500 mb-6">Please log in or create an account to complete your purchase safely.</p>
          <button onClick={() => router.push('/login?redirect=/checkout')} className="w-full rounded-xl bg-[#85142b] px-6 py-3 text-white font-semibold hover:bg-[#6c1023] transition-colors">
            Login / Register
          </button>
        </div>
      </div>
    );
  }

  if (createOrder.data?.method === 'COD' || (verifyPayment.data && !verifyPayment.data.review)) {
    return <VaultOrderLoader message="Order placed" subtitle="Opening your order details" />;
  }

  if (isLoading) {
    return <VaultOrderLoader message="Loading checkout…" subtitle="Checking your items and delivery" />;
  }

  if (cartFailed) return <section className="atelier" role="alert">
    <h1 className="display">Your bag couldn’t load</h1>
    <p className="my-4">Check your connection and try again.</p>
    <button className="text-link" onClick={() => reloadCart()}>Reload bag</button>
  </section>;

  if (!cart || cart.items.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center px-4 bg-gray-50">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 max-w-md w-full">
          <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <Truck className="w-10 h-10 text-gray-400" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Your bag is empty</h2>
          <p className="text-gray-500 mb-8">Choose something from the collection to get started.</p>
          <Link href="/collections" className="inline-flex w-full justify-center rounded-xl bg-[#85142b] px-6 py-3 text-white font-semibold hover:bg-[#6c1023] transition-colors">
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  const unavailable = cart.items.find(cartIssue);
  if (unavailable) {
    return <section className="atelier" role="alert">
      <h1 className="display">Review your bag</h1>
      <p className="my-4">{unavailable.product.name} — {cartIssue(unavailable)}</p>
      <Link className="text-link" href="/cart">Edit bag</Link>
    </section>;
  }

  const checkoutKey = JSON.stringify([cart.items.map((i: any) => [i.id, i.quantity, i.product.sellingPrice]), shippingAddress, paymentMethod, appliedCoupon?.code, deliveryCharge]);
  const subtotal = cart.items.reduce(
    (total: number, item: any) => total + Number(item.product.sellingPrice) * item.quantity,
    0
  );

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (createOrder.isPending || verifyPayment.isPending || verifyPayment.data) return;
    if (!shippingAddress.trim()) {
      setCheckoutError('Shipping address is required');
      return;
    }
    if (paymentMethod === 'RAZORPAY' && !process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID) {
      setCheckoutError('Online payment is unavailable. Please choose cash on delivery.');
      return;
    }
    if (paymentMethod === 'RAZORPAY' && !(window as any).Razorpay) {
      setCheckoutError('Payment service is still loading. Please retry in a moment.');
      return;
    }
    setCheckoutError('');
    if (attempt.current.fingerprint !== checkoutKey) {
      attempt.current = { fingerprint: checkoutKey, key: crypto.randomUUID() };
    }
    createOrder.mutate({
      shippingAddress,
      expectedAmountPaise: totalPaise,
      idempotencyKey: attempt.current.key,
      paymentMethod,
      couponCode: appliedCoupon?.code || undefined,
    });
  };

  const { totalPaise, discountAmount, finalTotal } = checkoutTotals(
    subtotal, appliedCoupon?.discountPercent ?? 0, deliveryCharge,
  );

  return (
    <div className="bg-[#faf8f5] min-h-screen py-10">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onError={() =>
          setCheckoutError(
            'Could not load payment gateway. Please check your connection or choose cash on delivery.',
          )
        }
      />
      
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <Link href="/cart" className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-gray-900 mb-4 transition-colors">
            <ArrowLeft className="mr-1 h-4 w-4" />
            Back to Cart
          </Link>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#85142b]">02 / 02 · Delivery and payment</p>
          <h1 className="mt-2 font-serif text-5xl">Checkout</h1>
        </div>
        
        <div className="lg:grid lg:grid-cols-12 lg:gap-x-8 lg:items-start">
          {/* Left Column: Form */}
          <div className="lg:col-span-7">
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-6">
              
              <ShippingForm
                addresses={addresses}
                isLoadingAddresses={isLoadingAddresses}
                selectedAddressId={selectedAddressId}
                setSelectedAddressId={setSelectedAddressId}
                shippingAddress={shippingAddress}
                setShippingAddress={setShippingAddress}
                formatAddress={formatAddress}
              />

              <PaymentOptions
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
              />

              {/* Error Display */}
              {checkoutError && (
                <div className="bg-red-50 rounded-xl border border-red-100 p-4 flex items-start">
                  <ShieldCheck className="h-5 w-5 text-red-500 mr-2 flex-shrink-0 mt-0.5" />
                  <p role="alert" className="text-sm text-red-800 font-medium">
                    {checkoutError}
                    {verifyPayment.data?.review && (
                      <Link className="ml-2 underline" href={'/orders/' + encodeURIComponent(verifyPayment.data.orderId)}>View order</Link>
                    )}
                  </p>
                </div>
              )}

            </form>
          </div>

          {/* Right Column: Order Summary */}
          <div className="mt-10 lg:mt-0 lg:col-span-5 relative">
            <OrderSummary
              cart={cart}
              subtotal={subtotal}
              discountAmount={discountAmount}
              finalTotal={finalTotal}
              review={verifyPayment.data?.review}
              createOrder={createOrder}
              verifyPayment={verifyPayment}
              paymentMethod={paymentMethod}
              isMember={isMember}
              deliveryCharge={deliveryCharge}
              planPrice={plan?.price}
              appliedCoupon={appliedCoupon}
              setAppliedCoupon={setAppliedCoupon}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
