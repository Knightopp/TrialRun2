const rawMode = (import.meta.env.VITE_APP_MODE || 'all').trim().toLowerCase();

export const APP_MODE =
  rawMode === 'main' || rawMode === 'register' ? rawMode : 'all';

export const IS_MAIN_HOST_ONLY = APP_MODE === 'main';
export const IS_REGISTER_HOST_ONLY = APP_MODE === 'register';

export const REGISTER_BASE_URL = (import.meta.env.VITE_REGISTER_URL || '')
  .trim()
  .replace(/\/+$/, '');

const rawMainUrl = (import.meta.env.VITE_MAIN_URL || '')
  .trim()
  .replace(/\/+$/, '');

export const MAIN_BASE_URL =
  rawMainUrl || (IS_REGISTER_HOST_ONLY ? 'https://srishti27.in' : '');

export function isRegistrationOrProfilePath(to) {
  const raw = typeof to === 'string' ? to : to?.pathname || '/';
  const pathname = (raw.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/').toLowerCase();
  return (
    pathname === '/register' ||
    pathname.startsWith('/register/') ||
    pathname === '/profile' ||
    pathname.startsWith('/profile/') ||
    pathname === '/events'
  );
}

export function buildExternalUrl(baseUrl, path = '/') {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

/**
 * Returns an absolute URL when navigation should cross from the main host
 * to the separate registration/profile host (or vice versa), or null to stay
 * within client-side React Router navigation.
 */
export function getExternalHostUrl(to) {
  const targetStr =
    typeof to === 'string'
      ? to
      : `${to?.pathname || '/'}${to?.search || ''}${to?.hash || ''}`;

  const isRegTarget = isRegistrationOrProfilePath(targetStr);

  if (isRegTarget && !IS_REGISTER_HOST_ONLY && REGISTER_BASE_URL) {
    const mappedTarget = targetStr.startsWith('/events')
      ? targetStr.replace(/^\/events/, '/register')
      : targetStr;
    const baseTargetUrl = buildExternalUrl(REGISTER_BASE_URL, mappedTarget);
    try {
      const spinRaw = localStorage.getItem('srishti_stickers_v1_device_spins');
      const spinList = spinRaw ? JSON.parse(spinRaw) : [];
      if (Array.isArray(spinList) && spinList.length > 0) {
        const parsed = new URL(baseTargetUrl);
        if (!parsed.searchParams.has('claim_stickers')) {
          parsed.searchParams.set('claim_stickers', spinList.join(','));
        }
        return parsed.toString();
      }
    } catch (_) {}
    return baseTargetUrl;
  }

  if (!isRegTarget && IS_REGISTER_HOST_ONLY && MAIN_BASE_URL) {
    return buildExternalUrl(MAIN_BASE_URL, targetStr);
  }

  return null;
}

/**
 * Resolves the canonical Profile / Delegate Pass URL for WhatsApp & share links.
 */
export function getPublicProfileUrl() {
  if (REGISTER_BASE_URL) {
    return `${REGISTER_BASE_URL}/profile`;
  }
  if (IS_REGISTER_HOST_ONLY && typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/profile`;
  }
  return 'https://srishti2-7.vercel.app/profile';
}

/**
 * Returns an href for anchor links pointing to Registration.
 */
export function getRegisterHref(subPath = '/register') {
  const normalized = subPath.startsWith('/') ? subPath : `/${subPath}`;
  if (!IS_REGISTER_HOST_ONLY && REGISTER_BASE_URL) {
    return `${REGISTER_BASE_URL}${normalized}`;
  }
  return normalized;
}
