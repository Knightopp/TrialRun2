import { MAIN_BASE_URL } from './appHosts';

/**
 * Sends a non-blocking notification email to tsrknight@gmail.com
 * via the Vercel Python serverless endpoint (/api/notify_admin).
 * Never throws or blocks user actions.
 */
export function notifyAdmin(type, data = {}) {
  try {
    const base =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? ''
        : (MAIN_BASE_URL || '');
    const endpoint = `${base}/api/notify_admin`;

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, data }),
      keepalive: true
    }).catch(() => {});
  } catch (_) {
    // Non-blocking
  }
}
