import T from '../content/text.js';
import { takeBookArea } from './book-approach.js';
import { track } from './analytics.js';

function wireBookContents(product, book) {
  const chapters = [...book.querySelectorAll('[data-book-chapter]')];
  const fields = book.querySelector('[data-book-fields]');
  const fieldButtons = [...fields.querySelectorAll('button')];
  const year = chapters.find(button => button.dataset.bookChapter === 'year');
  const { area, compare, choose } = takeBookArea(Number(product.dataset.readingYear)) || {};
  const myod = document.documentElement.dataset.design === 'B';
  let selected = fieldButtons.find(button => button.dataset.bookField === 'annual-' + area);
  function selectField(button) {
    selected = button;
    year.dataset.bookDefault = button.dataset.bookField;
    const description = year.querySelector('span');
    description.textContent = button.textContent + ' 등 ' + description.dataset.myodQuestion;
  }
  if (year && selected && Object.hasOwn(T.catName, area)) {
    year.classList.add('book-from-today');
    selectField(selected);
  } else if (year && (choose || area)) {
    year.dataset.bookDefault = 'choose';
  }
  const samples = book.querySelector('[data-book-samples]');
  const panels = [...samples.querySelectorAll('[data-book-panel]')];
  let activeReading;
  for (const details of samples.querySelectorAll('.sample-original')) {
    details.addEventListener('toggle', () => {
      if (details.open) track('product_sample_read', {
        product_id: product.dataset.fortuneProduct,
        sample_reading: details.closest('[data-sample-passage]').dataset.samplePassage,
      });
    });
  }
  const picker = samples.querySelector('[data-pick-field]');
  function show(key, sampleOpen = 'manual', overall = false) {
    const next = panels.find(panel => panel.dataset.samplePassage === key) || null;
    picker.hidden = key !== 'choose';
    const chapter = picker.hidden ? next?.dataset.bookPanel : 'year';
    for (const panel of panels) panel.hidden = panel !== next;
    for (const button of chapters) {
      button.setAttribute('aria-expanded', String(button.dataset.bookChapter === chapter));
    }
    for (const button of fieldButtons) button.setAttribute('aria-pressed', String(!overall && button.dataset.bookField === key));
    const expanded = chapters.find(button => button.getAttribute('aria-expanded') === 'true');
    if (expanded && myod && expanded.nextElementSibling !== samples) {
      expanded.after(samples);
    }
    samples.hidden = !chapter;
    fields.hidden = chapter !== 'year';
    // 총운과 직장운이 같은 패널을 사용해도 조회는 실제 선택한 풀이로 구분한다.
    const reading = overall && next ? 'annual-overall' : key;
    if (next && reading !== activeReading && key !== 'nature-overview') {
      track('product_sample_view', { product_id: product.dataset.fortuneProduct, sample_reading: reading, sample_open: sampleOpen });
    }
    activeReading = reading;
    return next;
  }
  for (const button of chapters) {
    button.addEventListener('click', () => {
      const opening = button.getAttribute('aria-expanded') !== 'true';
      // 개인화 모듈 로딩 순서와 무관하게, 분야 선택 없이 연간 목차를 펼치면 총운부터 읽는다.
      show(opening ? button.dataset.bookDefault : '', 'manual', myod && button === year && !selected);
    });
  }
  const focusSample = () => {
    samples.tabIndex = -1;
    samples.focus({ preventScroll: true });
    requestAnimationFrame(() => samples.scrollIntoView({ block: 'start', behavior: 'instant' }));
  };
  for (const button of fieldButtons) button.addEventListener('click', () => {
    selectField(button);
    show(button.dataset.bookField);
    focusSample();
  });
  const followLink = () => {
    if (location.hash.startsWith('#sample-')) {
      const key = location.hash.slice('#sample-'.length);
      const panel = show(key, 'link');
      // The target is hidden during native fragment navigation. Allow the header and fonts to settle.
      if (panel) document.fonts.ready.then(() => requestAnimationFrame(() => {
        if (key !== activeReading || location.hash !== '#sample-' + key) return;
        panel.querySelector('h3')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }));
    } else if (location.hash === '#book-contents' || !location.hash) show('');
  };
  book.querySelector('[data-start-purchase]').addEventListener('click', () => {
    product.querySelector('#report-start').focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', followLink);
  book.querySelector('[data-book-chapters]').inert = false;
  if (compare && year?.classList.contains('book-from-today')) {
    show(year.dataset.bookDefault, 'comparison');
    focusSample();
  } else if (year?.dataset.bookDefault === 'choose') {
    show('choose');
    focusSample();
  } else followLink();
}

export function wireProductSamples(product) {
  const book = product.querySelector('[data-book-contents]');
  if (book) {
    wireBookContents(product, book);
    return;
  }
  const box = product.querySelector('[data-product-samples]');
  if (!box) return;
  const select = box.querySelector('[data-sample-choice]');
  const pages = [...box.querySelectorAll('[data-sample-passage]')];
  const choose = () => {
    for (const page of pages) page.hidden = page.dataset.samplePassage !== select.value;
  };
  const log = () => track('product_sample_view', { product_id: product.dataset.fortuneProduct, sample_reading: select.value });
  const followLink = () => {
    const key = location.hash.replace(/^#sample-/, '');
    if (!location.hash.startsWith('#sample-') || !pages.some(p => p.dataset.samplePassage === key)) return;
    select.value = key;
    choose();
    box.open = true;
    box.querySelector('summary').focus({ preventScroll: true });
    box.scrollIntoView({ block: 'start' });
  };
  select.addEventListener('change', () => { choose(); log(); });
  box.addEventListener('toggle', () => { if (box.open) log(); });
  box.querySelector('[data-close-sample]').addEventListener('click', () => {
    box.open = false;
    box.querySelector('summary').focus();
  });
  product.querySelector('[data-start-purchase]').addEventListener('click', () => {
    box.open = false;
    product.querySelector('#report-start').focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', followLink);
  followLink();
}
