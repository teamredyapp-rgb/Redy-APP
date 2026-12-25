/** Auth helpers shared by the sign-in screens. */

import { useEffect, useState } from 'react';

/** Seconds before a confirmation or sign-in email can be sent again. */
export const RESEND_COOLDOWN = 60;

/** Where the one-tap sign-in email sends people back to. */
export const MAGIC_REDIRECT = 'redy://magic';

/**
 * A plain sentence for a failed auth call. Connection and rate-limit failures
 * get our own words; anything else falls back to the server's message, which
 * Supabase writes as a readable sentence.
 */
export function authErrorMessage(err: unknown): string {
  const raw = err instanceof Error
    ? err.message
    : typeof err === 'object' && err !== null && 'message' in err ? String(err.message) : '';
  const status = typeof err === 'object' && err !== null && 'status' in err ? err.status : undefined;
  const code = typeof err === 'object' && err !== null && 'code' in err ? err.code : undefined;
  const msg = raw.toLowerCase();
  // A sign-in link for an email with no account (magic links never create accounts)
  if (code === 'otp_disabled' || msg.includes('signups not allowed for otp')) {
    return 'No Redy account uses that email yet. Tap Make an account to create one.';
  }
  if (status === 429 || msg.includes('rate limit') || msg.includes('too many') || msg.includes('for security purposes')) {
    return 'Too many tries. Wait a minute, then try again.';
  }
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('timed out') || msg.includes('timeout')) {
    return "Couldn't reach Redy. Check your connection, then try again.";
  }
  return raw || 'Something went wrong. Try again in a moment.';
}

/**
 * A once-a-second countdown for "Send again in 0:42". `start()` restarts it at the
 * cooldown, `start(0)` clears it. The timer only runs while the count is above 0.
 */
export function useCountdown(initial = 0): readonly [number, (seconds?: number) => void] {
  const [left, setLeft] = useState(initial);
  const running = left > 0;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);
  return [left, (seconds = RESEND_COOLDOWN) => setLeft(seconds)] as const;
}
