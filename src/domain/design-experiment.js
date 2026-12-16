// Always initialize the public design before CSS and GA, even with blocked storage.
export const LAST_SIGN_KEY = 'myod:last-sign';
export function initDesign(signKey, sign) {
  document.documentElement.dataset.design = 'B';
  try { localStorage.removeItem('myod:design:myod_v1'); } catch { /* Optional migration. */ }
  // The match link can be followed before the client module starts.
  if (sign) {
    try { sessionStorage.setItem(signKey, sign); } catch { /* Storage is optional. */ }
  }
}

export const myodEnabled = () => globalThis.document?.documentElement?.dataset?.design === 'B';
