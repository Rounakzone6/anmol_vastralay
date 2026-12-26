import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProductCard from '@/components/ProductCard';
import { fetchPublicTrpc } from '@/lib/server-data';
import { pageMetadata, absoluteUrl, jsonLd } from '@/lib/seo';

type Category = { subcategories: {slug:string;name:string}[]; name: string; slug: string; description?: string | null; metaTitle?: string | null; metaDescription?: string | null; };
type ProductList = { items: React.ComponentProps<typeof ProductCard>["product"][]; total: number; totalPages: number };

export async function generateMetadata({ params }: { params: Promise<{ categorySlug: string }> }) {
  const { categorySlug } = await params;
  const category = await fetchPublicTrpc<Category>('category.getBySlug', { slug: categorySlug });
  if (!category) return { title: 'Category not found', robots: { index: false, follow: false } };
  return pageMetadata({
    title: category.metaTitle || `${category.name} Collection`,
    description: category.metaDescription || category.description || `Explore the latest ${category.name.toLowerCase()} styles at Anmol Vastralay.`,
    path: `/collections/${category.slug}`,
    keywords: [
      `${category.name.toLowerCase()} shop in Gopalganj`,
      `buy ${category.name.toLowerCase()} online Bihar`,
      `${category.name.toLowerCase()} online India`,
      `${category.name.toLowerCase()} ethnic wear`,
      `${category.name.toLowerCase()} store near me`
    ]
  });
}

export default async function CategoryPage({ params, searchParams }: { searchParams: Promise<{page?: string}>; params: Promise<{ categorySlug: string }> }) {
  const { categorySlug } = await params;
  const category = await fetchPublicTrpc<Category>('category.getBySlug', { slug: categorySlug });
  if (!category) notFound();
  const requested = Number((await searchParams).page);
  const page = Number.isSafeInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;
  const products = await fetchPublicTrpc<ProductList>('product.list', { categorySlug, page, pageSize: 30, includeInactive: false });

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('/') },
      { '@type': 'ListItem', position: 2, name: 'Collections', item: absoluteUrl('/collections') },
      { '@type': 'ListItem', position: 3, name: category.name, item: absoluteUrl(`/collections/${category.slug}`) }
    ]
  };

  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: (products?.items || []).map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: absoluteUrl(`/product/${p.slug || p.id}`)
    }))
  };
  return (
    <div className="min-h-screen bg-[#faf9f7] py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(itemListJsonLd) }} />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav className="mb-8 text-sm text-gray-500"><Link href="/">Home</Link> <span aria-hidden="true">/</span> <Link href="/collections">Collections</Link> <span aria-hidden="true">/</span> {category.name}</nav>
        <p className="selvedge">Collection</p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="display">{category.name}</h1>
          {products && <span className="text-sm text-stone-600">{products.total} {products.total === 1 ? 'piece' : 'pieces'}</span>}
        </div>
        {category.description && <p className="max-w-2xl mt-4 leading-7">{category.description}</p>}
        <nav aria-label="Subcategories" className="mt-5 flex flex-wrap gap-4">{category.subcategories?.map(group => <Link className="text-link" key={group.slug} href={'/collections/' + category.slug + '/' + group.slug}>{group.name}</Link>)}</nav>
        {!products && <p role="alert" className="mt-8">Catalogue unavailable. <a className="underline" href={'?page=' + page}>Try again</a></p>}
        {products && !products.items.length && <p className="mt-8">No pieces here yet. <Link className="text-link" href="/collections">Explore all collections</Link></p>}
        <section aria-label={`${category.name} products`} className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5">
          {(products?.items || []).map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
        </section>
        {products && (page > 1 || products.totalPages > 1) && <nav className="flex items-center justify-center gap-6 mt-10" aria-label="Product pages">
          {page > 1 && <Link className="text-link" href={'?page=' + (page-1)}>Previous</Link>}
          <span>Page {page}</span>
          {page < products.totalPages && <Link className="text-link" href={'?page=' + (page+1)}>Next</Link>}
        </nav>}
      </div>
    </div>
  );
}
