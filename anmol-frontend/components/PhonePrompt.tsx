'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/useAuth';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';

export function PhonePrompt() {
  const { user, isAuthenticated, isHydrated } = useAuth();
  const [hasPrompted, setHasPrompted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!isHydrated) return;

    if (isAuthenticated && user && !user.phone && !hasPrompted) {
      const storageKey = `anmol_phone_prompted:${user.id}`;
      let alreadyPrompted: string | null = null;
      try {
        alreadyPrompted = localStorage.getItem(storageKey);
      } catch {
        // Ignore storage restrictions
      }
      
      if (!alreadyPrompted) {
        const markPrompted = () => {
          try {
            localStorage.setItem(storageKey, 'true');
          } catch {
            // Ignore storage restrictions
          }
        };
        toast('Phone Number Missing', {
          description: 'Please add your phone number in your profile for seamless delivery updates and AI Assistant support!',
          action: {
            label: 'Update Profile',
            onClick: () => router.push('/profile'),
          },
          duration: 8000,
          onDismiss: markPrompted,
          onAutoClose: markPrompted,
        });
        setHasPrompted(true);
      }
    }
  }, [isAuthenticated, user, isHydrated, hasPrompted, router]);

  return null;
}
