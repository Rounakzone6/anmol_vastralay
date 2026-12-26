import { ShopSections } from '@/components/ShopSections';
import '@/app/globals.css';
import type { Metadata } from 'next';
import { Providers } from '@/app/providers';
import { Toaster } from 'sonner';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ChatbotWidgetWrapper from '@/components/ChatbotWidgetWrapper';
import { PhonePrompt } from '@/components/PhonePrompt';
import { Analytics } from '@vercel/analytics/next';

import { fetchPublicTrpc } from '@/lib/server-data';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, SITE_NAME, SITE_URL, jsonLd, organizationJsonLd } from '@/lib/seo';


export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    template: `%s | ${SITE_NAME}`,
    default: DEFAULT_TITLE,
  },
  description: DEFAULT_DESCRIPTION,
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    images: [
      {
        url: '/category-icons/cat_festive_saree.jpg',
        width: 1024,
        height: 1024,
      },
    ],
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Anmol Vastralay',
    description: 'Premium ethnic wear and modern fashion for everyone.',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-icon.png',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let categories: { name: string; slug: string }[] = [];
  try {
    const categoriesData = await fetchPublicTrpc<any[]>('category.list', {});
    categories = categoriesData || [];
  } catch (e) {
    console.error('Failed to fetch categories for layout', e);
  }

  return (
    <html lang="en-IN">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap" />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(organizationJsonLd) }}
        />
        <Providers>
          <a className="sr-only focus:not-sr-only focus:block focus:p-4" href="#shop-content">Skip to content</a>
          <Navbar categories={categories} />
          <Toaster position="top-center" />
          <main id="shop-content" tabIndex={-1} className="min-h-screen">
            <ShopSections />
            {children}
          </main>
          <Footer categories={categories} />
          <ChatbotWidgetWrapper />
          <PhonePrompt />
        </Providers>
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  );
}
