'use client';

import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';

const key = 'anmol-wishlist-v1';
const changed = 'anmol:wishlist';
function subscribe(update: () => void) {
  window.addEventListener('storage', update);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener('storage', update);
    window.removeEventListener(changed, update);
  };
}

function snapshot() {
  try { return localStorage.getItem(key) || '[]'; } catch { return '[]'; }
}
function ids(value: string): string[] {
  try {
    const data: unknown = JSON.parse(value);
    return Array.isArray(data) ? data.filter(x => typeof x === 'string') : [];
  } catch { return []; }
}

export function useWishlist() {
  return ids(useSyncExternalStore(subscribe, snapshot, () => '[]'));
}
export function useSavedProduct(id?: string) {
  const saved = useWishlist().includes(id ?? '');
  function setSaved(next: boolean) {
    if (!id) return;
    const others = ids(snapshot()).filter(item => item !== id);
    try {
      localStorage.setItem(key, JSON.stringify(next ? [id, ...others] : others));
      window.dispatchEvent(new Event(changed));
      toast.success(next ? 'Saved on this device' : 'Removed from your wishlist');
    } catch {
      toast.error('Unable to save on this device. Check browser storage.');
    }
  }
  return [saved, setSaved] as const;
}
