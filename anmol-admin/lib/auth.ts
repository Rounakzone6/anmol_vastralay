'use client';

export async function clearToken() {
  const response = await fetch('/api/trpc/logout', { method: 'POST' });
  if (!response.ok) throw new Error('Unable to sign out. Please retry.');
}
