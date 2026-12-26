'use client';

import { useEffect, useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();

type Props = {
  text: 'signin_with' | 'signup_with';
  onCredential: (credential: string) => void;
  onError: (message: string) => void;
};

export default function GoogleAuthButton({ text, onCredential, onError }: Props) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    if (!clientId || status !== 'loading') return;
    const timer = setTimeout(() => setStatus('failed'), 15000);
    return () => clearTimeout(timer);
  }, [status]);

  if (!clientId || status === 'failed') {
    return (
      <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
        {!clientId ? 'Google sign-in is not configured. Please use email and password.' : (
          <>
            Google sign-in couldn’t load.{' '}
            <button type="button" className="font-semibold underline" onClick={() => setStatus('loading')}>
              Try again
            </button>
          </>
        )}
      </p>
    );
  }

  return (
    <GoogleOAuthProvider
      clientId={clientId}
      onScriptLoadSuccess={() => {
        const { google } = window as Window & { google?: { accounts?: { id?: { renderButton?: unknown } } } };
        setStatus(typeof google?.accounts?.id?.renderButton === 'function' ? 'ready' : 'failed');
      }}
      onScriptLoadError={() => setStatus('failed')}
    >
      <div className="relative flex min-h-10 items-center justify-center">
        {status === 'loading' && (
          <span role="status" className="absolute text-sm text-gray-600">Loading Google sign-in…</span>
        )}
        {/* Mount before the script loads so Strict Mode doesn't initialize Google twice. */}
        <GoogleLogin
          text={text}
          shape="pill"
          onSuccess={({ credential }) => {
            if (credential) onCredential(credential);
            else onError('Google did not return a credential. Please try again.');
          }}
          onError={() => onError('Google sign-in failed. Please try again.')}
        />
      </div>
    </GoogleOAuthProvider>
  );
}
