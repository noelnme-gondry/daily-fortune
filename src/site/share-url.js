import { isEnglish } from '../i18n/runtime.js';

export function shareUrl(origin, data) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  return `${origin}${isEnglish() ? '/en' : ''}/share/?${q.toString()}`;
}
