// One assignment per browser. The head script must also run without a module loader.
export const DESIGN_ID = 'myod_v1';
export const DESIGN_KEY = 'myod:design:' + DESIGN_ID;
export function assignDesign(key) {
  try {
    let arm = localStorage.getItem(key);
    if (arm !== 'A' && arm !== 'B') {
      const value = globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
      localStorage.setItem(key, value % 2 === 0 ? 'A' : 'B');
      arm = localStorage.getItem(key);
    }
    if (arm === 'A' || arm === 'B') document.documentElement.dataset.design = arm;
  } catch { /* Blocked storage or missing secure randomness: original UI, outside experiment. */ }
}

export function designParams() {
  const arm = globalThis.document?.documentElement?.dataset?.design;
  return arm === 'A' || arm === 'B' ? { design_experiment: DESIGN_ID, design_variant: arm } : {};
}

export const myodEnabled = () => designParams().design_variant === 'B';
