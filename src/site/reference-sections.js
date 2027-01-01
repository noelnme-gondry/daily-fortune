import { tr } from '../i18n/runtime.js';
import { esc } from './util.js';

// 좁은 화면에서는 글 앞에, 넓은 화면에서는 옆에 두는 같은 목차.
export function guideSections(links, body) {
  return `<div class="reference-columns">
    <nav class="box guide-toc" aria-label="${tr('이 글의 순서', 'On this page')}">
      <b>${tr('이 글에서 확인할 내용', 'In this guide')}</b>
      <ol>${links.map(([id, label]) => `<li><a href="#${esc(id)}">${esc(label)}</a></li>`).join('')}</ol>
    </nav>
    <div class="reference-copy">${body}</div>
  </div>`;
}

export function sectionLinks(links) {
  return `<nav class="reference-links" aria-label="${tr('이 글의 주요 항목', 'Key sections')}">
    ${links.map(([id, label]) => `<a href="#${esc(id)}">${esc(label)}</a>`).join('')}
  </nav>`;
}
