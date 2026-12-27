'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Trash2, Plus, Minus } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { useAuth } from '@/lib/useAuth';
import { cartIssue } from '@/lib/cartAvailability';

export default function CartPage() {
  const { isAuthenticated, isHydrated } = useAuth();
  
  const utils = trpc.useUtils();
  const { data: cart, isLoading, isError: cartFailed, refetch: reloadCart } = trpc.cart.getCart.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const { data: myMembership } = trpc.membership.getMyMembership.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const { data: plan } = trpc.membership.getPlan.useQuery();

  const isMember = !!myMembership?.isMember;
  const deliveryCharge = isMember ? 0 : (plan?.deliveryCharge ?? 20);
  const planPrice = plan?.price;

  const updateQuantity = trpc.cart.updateQuantity.useMutation({
    onSuccess: () => utils.cart.getCart.invalidate(),
  });

  const removeFromCart = trpc.cart.removeFromCart.useMutation({
    onSuccess: () => utils.cart.getCart.invalidate(),
  });

  const updating = updateQuantity.isPending || removeFromCart.isPending;

  if (!isHydrated) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <h2 className="text-2xl font-bold text-gray-900">Sign in to see your bag</h2>
        <Link href="/login?redirect=/cart" className="mt-4 rounded-md bg-[#85142b] px-6 py-2 text-white hover:bg-[#6c1023]">
          Sign in
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return <div className="p-8 text-center">Loading cart...</div>;
  }

  if (cartFailed) return <section className="atelier" role="alert">
    <h1 className="display">Your bag couldn’t load</h1>
    <p className="my-4">Check your connection and try again.</p>
    <button className="text-link" onClick={() => reloadCart()}>Reload bag</button>
  </section>;

  if (!cart || cart.items.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <ShoppingCartIcon className="h-16 w-16 text-gray-400 mb-4" />
        <h2 className="text-2xl font-bold text-gray-900">Your bag is empty</h2>
        <p className="mt-2 text-gray-600">Looks like you haven't added anything yet.</p>
        <Link href="/" className="mt-6 rounded-md bg-[#85142b] px-6 py-2 text-white hover:bg-[#6c1023]">
          Start Shopping
        </Link>
      </div>
    );
  }

  const needsReview = cart.items.some(cartIssue);
  const subtotal = cart.items.reduce(
    (total, item) => total + Number(item.product.sellingPrice) * item.quantity,
    0
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 border-b border-[#ded4cd] pb-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#85142b]">01 / 02 · Review your items</p>
        <h1 className="mt-2 text-5xl font-serif">Shopping bag ({cart.items.length})</h1>
      </div>
      
      <div className="lg:grid lg:grid-cols-12 lg:gap-x-12 lg:items-start">
        <div className="lg:col-span-7">
          <ul role="list" className="divide-y divide-gray-200 border-t border-b border-gray-200">
            {cart.items.map((item) => (
              <li key={item.id} className="flex py-6 sm:py-10">
                <div className="flex-shrink-0">
                  <div className="h-32 w-24 rounded-md object-cover object-center sm:h-44 sm:w-32 bg-gray-100 flex items-center justify-center overflow-hidden">
                    {item.product.images && item.product.images.length > 0 ? (
                      <Image
                        src={item.product.images[0].url}
                        alt={item.product.name}
                        width={128}
                        height={128}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-xs text-gray-400">No Image</span>
                    )}
                  </div>
                </div>

                <div className="ml-4 flex flex-1 flex-col justify-between sm:ml-6">
                  <div className="relative pr-9 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:pr-0">
                    <div>
                      <div className="flex justify-between">
                        <h3 className="text-sm font-medium text-gray-700 hover:text-gray-800"><Link href={'/product/' + item.product.slug}>{item.product.name}</Link>
                        </h3>
                      </div>
                      {item.variant && <p className="mt-2 text-sm text-gray-600">{[item.variant.color, item.variant.size].filter(Boolean).join(' · ')}</p>}
                      {cartIssue(item) && <p className="mt-2 text-sm text-red-700">{cartIssue(item)}</p>}
                      <p className="mt-2 font-semibold text-[#85142b]">₹{Number(item.product.sellingPrice)}</p>
                    </div>

                    <div className="mt-4 sm:mt-0 sm:pr-9">
                      <div className="flex items-center border border-gray-300 rounded-md w-min">
                        <button
                          type="button"
                          className="p-3 text-gray-600 hover:text-gray-900"
                          aria-label={"Decrease " + item.product.name} onClick={() => updateQuantity.mutate({ cartItemId: item.id, quantity: item.quantity - 1 })}
                          disabled={updating}
                        >
                          <Minus size={16} />
                        </button>
                        <span className="px-4 text-sm font-medium">{item.quantity}</span>
                        <button
                          type="button"
                          className="p-3 text-gray-600 hover:text-gray-900"
                          aria-label={"Increase " + item.product.name} onClick={() => updateQuantity.mutate({ cartItemId: item.id, quantity: item.quantity + 1 })}
                          disabled={updating || !!cartIssue(item) || item.quantity === item.variant?.stockQty}
                        >
                          <Plus size={16} />
                        </button>
                      </div>

                      <div className="absolute top-0 right-0">
                        <button
                          type="button"
                          className="-m-2 p-2 text-gray-400 hover:text-red-500"
                          aria-label={"Remove " + item.product.name} disabled={updating} onClick={() => removeFromCart.mutate({ cartItemId: item.id })}
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Order summary */}
        <section aria-labelledby="summary-heading" className="mt-16 rounded-lg bg-gray-50 px-4 py-6 sm:p-6 lg:col-span-5 lg:mt-0 lg:p-8">
          <h2 id="summary-heading" className="text-lg font-medium text-gray-900">
            Order summary
          </h2>

          <dl className="mt-6 space-y-4 text-sm text-gray-600">
            <div className="flex items-center justify-between">
              <dt>Subtotal</dt>
              <dd className="text-gray-900 font-medium">₹{subtotal.toFixed(2)}</dd>
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 pt-4">
              <dt className="flex items-center">Shipping estimate</dt>
              <dd>
                {isMember ? (
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    Free <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">VIP Perk 👑</span>
                  </span>
                ) : (
                  <span className="text-gray-900 font-medium">₹{deliveryCharge.toFixed(2)}</span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 pt-4 text-base font-medium text-gray-900">
              <dt>Order total</dt>
              <dd className="font-bold text-[#85142b]">
                ₹{(subtotal + (isMember ? 0 : deliveryCharge)).toFixed(2)}
              </dd>
            </div>
          </dl>

          {!isMember && plan && (
            <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs">
              <p className="font-bold text-amber-900">👑 Get Free Delivery on all orders!</p>
              <p className="text-amber-800 mt-0.5">
                Join Anmol VIP Royal Club for just ₹{planPrice} for {plan.durationDays} days.
              </p>
              <Link href="/membership" className="mt-1.5 inline-block font-semibold text-[#85142b] underline">
                View VIP Benefits &rarr;
              </Link>
            </div>
          )}

          <div className="mt-6">
            {(updateQuantity.isError || removeFromCart.isError) && (
              <p role="alert" className="mb-3 text-sm text-red-700">Could not update your bag. Please try again.</p>
            )}
            {updating || needsReview ? (
              <p role="status" className="text-sm font-medium text-gray-700">
                {updating ? 'Updating your bag…' : 'Review the unavailable items before checkout.'}
              </p>
            ) : <Link
              href="/checkout"
              className="w-full flex items-center justify-center rounded-md border border-transparent bg-[#85142b] px-4 py-3 text-base font-medium text-white shadow-sm hover:bg-[#6c1023] focus:outline-none focus:ring-2 focus:ring-[#85142b] focus:ring-offset-2"
            >
              Proceed to Checkout
            </Link>}
          </div>
        </section>
      </div>
    </div>
  );
}

function ShoppingCartIcon(props: any) {
  return (
    <svg {...props} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  );
}
