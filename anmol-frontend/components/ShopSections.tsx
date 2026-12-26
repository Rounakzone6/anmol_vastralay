'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const sections = [
  [['/about','Our shop'],['/contact','Contact'],['/faq','Questions'],['/shipping','Delivery & returns'],['/privacy','Privacy'],['/terms','Terms']],
  [['/profile','Profile'],['/orders','Orders'],['/wishlist','Wishlist'],['/membership','Membership']],
  [['/guides','Style guides'],['/chatbot','Ask the assistant'],['/collections','Browse clothing']],
];

export function ShopSections() {
  const path = usePathname();
  const group = sections.find(items => items.some(([url]) => path === url || path.startsWith(url + '/')));
  if (!group || path.startsWith('/collections')) return null;
  return <nav className="section-links" aria-label="Related pages">
    {group.map(([url,label]) => <Link key={url} href={url}
      aria-current={path === url ? 'page' : undefined}>{label}</Link>)}
  </nav>;
}
