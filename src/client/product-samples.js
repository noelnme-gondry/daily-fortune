import T from '../content/text.js';
import { requestedTojeongYear } from '../domain/book-edition.js';
import { takeBookArea } from './book-approach.js';
import { track } from './analytics.js';
import { updateLanguageLinks } from './language.js';

function lunarEntry(product, book) {
  const field = product.querySelector('#purchase-year');
  if (!field?.options) return;
  const years = Array.from(field.options, option => Number(option.value));
  if (!requestedTojeongYear(location.search, years) || new URLSearchParams(location.search).has('extra')) return;
  const host = document.createElement('div');
  host.dataset.lunarEntry = '';
  book.querySelector('#book-contents-title').after(host);
  function update() {
    const sample = book.querySelector(`[data-lunar-sample="${field.value}"]`);
    if (sample) host.replaceChildren(sample.content.cloneNode(true));
    else host.replaceChildren();
  }
  field.addEventListener('change', update);
  update();
}

function wireBookContents(product, book) {
  lunarEntry(product, book);
  const chapters = [...book.querySelectorAll('[data-book-chapter]')];
  const fields = book.querySelector('[data-book-fields]');
  const fieldButtons = [...fields.querySelectorAll('button')];
  const year = chapters.find(button => button.dataset.bookChapter === 'year');
  const { area, month, compare, choose } = takeBookArea(Number(product.dataset.readingYear)) || {};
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
    if (month) selected.dataset.bookMonth = month;
  } else if (year && choose) {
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
    if (next && reading !== activeReading && key !== 'nature-overview' && sampleOpen !== 'restore') {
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
  book.addEventListener('restore-book-month', event => {
    const { key, overall } = event.detail;
    show(key, 'restore', overall);
  });
  const followLink = () => {
    if (history.state?.bookMonth && book.querySelector('[data-book-chapter][aria-expanded=true]')) return;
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
  window.addEventListener('hashchange', followLink);
  book.querySelector('[data-book-chapters]').inert = false;
  if (compare && year?.classList.contains('book-from-today')) {
    show(year.dataset.bookDefault, 'comparison');
    focusSample();
  } else if (year?.dataset.bookDefault === 'choose') {
    show('choose');
    focusSample();
  } else followLink();
  if (year?.classList.contains('book-from-today')) return { area, month };
}

export function wireProductSamples(product) {
  const book = product.querySelector('[data-book-contents]');
  if (book) return wireBookContents(product, book);
  const box = product.querySelector('[data-product-samples]');
  if (!box) return;
  const select = box.querySelector('[data-sample-choice]');
  const pages = [...box.querySelectorAll('[data-sample-passage]')];
  const choose = () => {
    for (const page of pages) page.hidden = page.dataset.samplePassage !== select.value;
  };
  const log = () => track('product_sample_view', { product_id: product.dataset.fortuneProduct, sample_reading: select.value });
  const isSample = key => pages.some(page => page.dataset.samplePassage === key);
  const linkedSample = () => location.hash.startsWith('#sample-') && isSample(location.hash.slice(8));
  function rememberSample() {
    if (!isSample(select.value)) return;
    const state = { ...history.state, pairSample: select.value };
    delete state.pairCheckout;
    // 직접 연 견본 주소는 현재 항목으로 맞추고, 일반 주소는 그대로 둔다.
    history.replaceState(state, '', linkedSample() ? '#sample-' + select.value : location.href);
  }
  const followLink = () => {
    const returning = history.state?.pairSample;
    const key = returning || location.hash.replace(/^#sample-/, '');
    if (!isSample(key)) return;
    select.value = key;
    choose();
    box.open = true;
    if (returning) {
      select.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (select === document.activeElement && box.open) select.scrollIntoView({ block:'center', behavior:'instant' });
      });
      return;
    }
    box.querySelector('summary').focus({ preventScroll: true });
    box.scrollIntoView({ block: 'start' });
  };
  select.addEventListener('change', () => {
    choose();
    if (linkedSample() || isSample(history.state?.pairSample)) {
      rememberSample();
      updateLanguageLinks();
    }
    log();
  });
  box.addEventListener('toggle', () => { if (box.open) log(); });
  box.querySelector('[data-close-sample]').addEventListener('click', () => {
    box.open = false;
    box.querySelector('summary').focus();
  });
  product.querySelector('[data-start-purchase]').addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const checkout = product.querySelector('#report-start');
    if (box.open) {
      // 공개 견본의 종류만 기억한다. 주소로 직접 연 뒤 선택을 바꾼 경우에도 마지막 선택을 우선한다.
      event.preventDefault();
      rememberSample();
      history.pushState({ pairCheckout: true }, '', '#report-start');
      updateLanguageLinks();
    }
    box.open = false;
    checkout.focus({ preventScroll: true });
    if (history.state?.pairCheckout) checkout.scrollIntoView({block:'start',behavior:'instant'});
  });
  window.addEventListener('popstate', () => {
    if (history.state?.pairCheckout) box.open = false;
    if (history.state?.pairSample) followLink();
  });
  window.addEventListener('hashchange', () => {
    if (!history.state?.pairSample) followLink();
  });
  followLink();
}
