import { mergeConfig } from 'vite';
import config from '../../../vite.config.js';
import { DESIGN_KEY } from './design.js';
import { POPUP_KEYS } from '../../../src/domain/book-popup.js';

export default mergeConfig(config, {
  plugins: [{
    name: 'legacy-markup-fixture',
    apply: 'serve',
    transformIndexHtml() {
      // 무작위 팝업이 다른 화면 검사를 가리지 않게 기본은 비교군으로 둔다. 팝업 검사는 직접 'popup'을 저장한다.
      return [{ tag: 'script', injectTo: 'head', children:
        `try { if (!localStorage.getItem('${POPUP_KEYS.group}')) localStorage.setItem('${POPUP_KEYS.group}', 'control'); } catch {}
        try { if (localStorage.getItem('${DESIGN_KEY}') === 'A') document.documentElement.dataset.design = 'A'; } catch {}` }];
    },
  }],
});
