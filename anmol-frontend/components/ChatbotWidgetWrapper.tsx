'use client';

import { usePathname } from 'next/navigation';
import dynamic from 'next/dynamic';

const ChatbotWidget = dynamic(() => import('./ChatbotWidget'), { ssr: false });

export default function ChatbotWidgetWrapper() {
  const path = usePathname();
  return path.startsWith('/product/') || ['/chatbot','/cart','/checkout','/login','/register'].includes(path) ? null : <ChatbotWidget />;
}
