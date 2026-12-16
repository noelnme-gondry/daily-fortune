import { mergeConfig } from 'vite';
import config from '../../../vite.config.js';
import { DESIGN_KEY } from './design.js';

export default mergeConfig(config, {
  plugins: [{
    name: 'legacy-markup-fixture',
    apply: 'serve',
    transformIndexHtml() {
      return [{ tag: 'script', injectTo: 'head', children:
        `try { if (localStorage.getItem('${DESIGN_KEY}') === 'A') document.documentElement.dataset.design = 'A'; } catch {}` }];
    },
  }],
});
