import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import CategoryNav from '@/components/CategoryNav';
import HeroSlider from '@/components/HeroSlider';
import ProductCard from '@/components/ProductCard';
import { fetchPublicTrpc } from '@/lib/server-data';
import { pageMetadata, jsonLd, absoluteUrl, SITE_URL } from '@/lib/seo';

type Product = React.ComponentProps<typeof ProductCard>['product'];
type Category = { id: string; name: string; slug: string };

export const metadata = pageMetadata({
  title: 'Anmol Vastralay | Sarees, occasion wear and everyday clothing',
  description: 'Explore the latest arrivals at our family clothing store in Baliwan Sagar, Gopalganj, Bihar.',
  path: '/',
});

export default async function Home() {
  const [banners, catalog, categories] = await Promise.all([
    fetchPublicTrpc<React.ComponentProps<typeof HeroSlider>['initialBanners']>('banner.getBanners', { placement: 'HERO' }),
    fetchPublicTrpc<{items: Product[]}>('product.list', { pageSize: 8, includeInactive: false }),
    fetchPublicTrpc<Category[]>('category.list', { includeInactive: false }),
  ]);
  const website = {
    '@context': 'https://schema.org', '@type': 'WebSite', url: SITE_URL, name: 'Anmol Vastralay',
    potentialAction: { '@type': 'SearchAction', target: absoluteUrl('/search?q={search_term_string}'), 'query-input': 'required name=search_term_string' }
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(website) }} />
    <HeroSlider initialBanners={banners || []} />
    <CategoryNav initialCategories={categories || []} />
    <section className="atelier" aria-labelledby="arrivals">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div><p className="selvedge">From the shop floor</p><h2 className="display" id="arrivals">New arrivals</h2></div>
        <Link className="text-link" href="/collections">Shop all <ArrowUpRight size={17}/></Link>
      </div>
      {!catalog ? <p role="alert">We couldn’t load the catalogue. <Link className="underline" href="/collections">Browse collections</Link></p>
        : !catalog.items.length ? <Link className="text-link" href="/contact">Ask the shop about availability</Link> :
        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
          {catalog.items.map((product,index) => <ProductCard key={product.id} product={product} index={index}/>)}
        </div>}
    </section>
    <section className="grid md:grid-cols-2 bg-[#eee5d8]">
      <div className="relative min-h-64 md:min-h-96">
        <Image src="/banners/karwa_chauth.jpg" fill sizes="(min-width:768px) 50vw,100vw" className="object-cover" alt="Festive Indian clothing in the wedding edit"/>
      </div>
      <div className="self-center p-7 md:p-[6vw]">
        <p className="selvedge">The fitting room</p>
        <h2 className="display">Dressing for a wedding</h2>
        <p className="my-5 max-w-md leading-7">Start with the ceremony. Explore how fabric, colour and the cut of a lehenga change the way it moves and feels.</p>
        <Link className="text-link" href="/guides/wedding-wear-lehenga-guide">Read the lehenga guide <ArrowUpRight size={17}/></Link>
      </div>
    </section>
    <aside className="atelier flex flex-wrap items-center justify-between gap-5">
      <div><p className="selvedge">Baliwan Sagar · Bihar</p><h2 className="display">Visit our family shop</h2></div>
      <Link href="/about" className="text-link">Hours and directions <ArrowUpRight size={17}/></Link>
    </aside>
  </>;
}
