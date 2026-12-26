import { pageMetadata } from '@/lib/seo';
import CollectionsClient from '@/app/collections/CollectionsClient';

export const metadata = pageMetadata({
  title: 'Search Results',
  description: 'Search results for products at Anmol Vastralay.',
  path: '/search',
  noindex: true,
});

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return <CollectionsClient key={q} initialSearchTerm={q || ''} />;
}
