'use client';

import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { trpc } from '@/lib/trpc';
import { useWishlist, useSavedProduct } from '@/lib/wishlist';

function SavedItem({id}: {id: string}) {
  const product = trpc.product.getById.useQuery({id}, {retry: false});
  const [, save] = useSavedProduct(id);
  if (product.isLoading) return <div className="aspect-[3/4] animate-pulse bg-stone-200" aria-label="Loading saved product"/>;
  if (!product.data) return <div className="space-y-4 border border-stone-200 p-5">
    <p>We couldn’t load this item.</p>
    <button className="underline" onClick={() => product.refetch()}>Try again</button>
    <button className="ml-4 underline" onClick={() => save(false)}>Remove</button>
  </div>;
  const p = product.data;
  return <ProductCard product={{ ...p, brand: p.brand ?? undefined,
    images: p.images.map(image => ({url: image.url, altText: image.altText ?? undefined})),
    variants: p.variants.map(v => ({id:v.id, color:v.color, stockQty:v.stockQty})) }} />;
}

export default function WishlistPage() {
  const saved = useWishlist();
  return <section className="mx-auto max-w-7xl px-4 py-12 md:px-8">
    <p className="text-xs uppercase tracking-widest text-[#85142b]">Saved on this device</p>
    <h1 className="mt-3 mb-8 font-serif text-5xl">Your saved pieces</h1>
    {saved.length ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {saved.map(id => <SavedItem key={id} id={id}/>)}
    </div> : <div className="border-t border-stone-300 py-10">
      <p>Tap the heart on a product to save it here.</p>
      <Link className="mt-6 inline-block rounded-md bg-[#85142b] px-6 py-3 text-white" href="/collections">Browse collections</Link>
    </div>}
  </section>;
}
