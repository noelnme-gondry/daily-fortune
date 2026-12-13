// One assignment per browser. The head script must also run without a module loader.
export const DESIGN_ID = 'myod_v1';
export const DESIGN_KEY = 'myod:design:' + DESIGN_ID;
export const LAST_SIGN_KEY = 'myod:last-sign';
export function assignDesign(key, signKey, sign) {
  try {
    let arm = localStorage.getItem(key);
    if (arm !== 'A' && arm !== 'B') {
      const value = globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
      localStorage.setItem(key, value % 2 === 0 ? 'A' : 'B');
      arm = localStorage.getItem(key);
    }
    if (arm === 'A' || arm === 'B') document.documentElement.dataset.design = arm;
    // The server-rendered match link can be followed before the client module starts.
    if (arm === 'B' && sign) sessionStorage.setItem(signKey, sign);
  } catch { /* Blocked storage or missing secure randomness: original UI, outside experiment. */ }
}

export function designParams() {
  const arm = globalThis.document?.documentElement?.dataset?.design;
  return arm === 'A' || arm === 'B' ? { design_experiment: DESIGN_ID, design_variant: arm } : {};
}

export const myodEnabled = () => designParams().design_variant === 'B';
