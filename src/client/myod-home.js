import { tr, isEnglish } from '../i18n/runtime.js';

const portraits = {
  career: 'accountant', money: 'treasurehunter', love: 'diplomat', move: 'courier',
  health: 'healer', social: 'innkeeper', study: 'scribe',
};

function bindStartLabels() {
  const labels = document.querySelectorAll('[data-start-label]');
  const original = labels[0].textContent;
  let revision = 0;
  async function refresh() {
    const current = ++revision;
    let ready = false;
    try {
      const { sessionLoad, load, toEngine } = await import('./profile.js');
      const person = sessionLoad('a') || await load('a');
      if (person) {
        const { check } = await import('./birth-form.js');
        if (!check(person)) {
          const { buildChart } = await import('../engine/chart.js');
          buildChart(toEngine(person));
          ready = true;
        }
      }
    } catch { /* Leave the regular entry available on invalid data or blocked storage. */ }
    if (current === revision) {
      for (const label of labels) label.textContent = ready ? '내 운세 바로 보기' : original;
    }
  }
  document.addEventListener('profiles-changed', refresh);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  refresh();
}

function fold(label, ...content) {
  const details = document.createElement('details');
  details.className = 'm-fold';
  const summary = document.createElement('summary');
  summary.append(label);
  details.append(summary, ...content);
  return details;
}

// Move the server-calculated example, preserving its date, explanations and localised links.
export function compactHome(sample) {
  const hero = sample.closest('.home-hero');
  const title = hero.querySelector('h1');
  const overview = sample.querySelector('.home-reading-overview');
  const date = overview.querySelector('.note');
  const areas = sample.querySelector('.home-reading-areas');
  const input = sample.querySelector('.home-reading-input');
  const score = sample.querySelector('.home-reading-score');
  const headline = document.createElement('h2');
  headline.textContent = overview.querySelector('h3').textContent;
  const badge = document.createElement('span');
  badge.textContent = sample.querySelector('header .note').textContent;
  const label = score.querySelector('span');
  label.textContent = tr('종합', 'Overall');
  score.prepend(label);
  score.append(tr('점', ' pts'));
  const more = fold(tr('오늘의 풀이 더 보기', 'Overall reading and more'),
    input, overview.querySelector('[data-example-outlook]'), areas,
    sample.querySelector(':scope > .note'), sample.querySelector('a'));
  const feature = document.createElement('dl');
  feature.className = 'm-featured-area';
  const { pick, pickTag, pickCopy } = sample.dataset;
  const row = areas.querySelector(`[data-example-area-score="${pick || 'career'}"]`).closest('div');
  if (pick) {
    const tag = document.createElement('small');
    tag.textContent = pickTag;
    row.querySelector('dt').append(tag);
    row.querySelector('dd').textContent = pickCopy;
    feature.style.setProperty('--portrait', `url('/myod/cast/${portraits[pick]}.webp')`);
  }
  feature.append(row);
  overview.replaceChildren(badge, headline, score);
  const start = document.querySelector('.m-hero');
  const front = start.closest('.m-front');
  const signs = front.querySelector('.m-signs');
  const banner = signs.querySelector('[data-commerce-list]');
  const features = front.parentElement.querySelector('.m-picks');
  signs.append(features.previousElementSibling, features);
  if (banner) {
    front.after(banner);
    banner.classList.add('letter-book-link');
  }
  const action = start.cloneNode(false);
  action.className = 'm-sample-start';
  action.append(start.querySelector('.m-start').cloneNode(true));

  title.id = sample.getAttribute('aria-labelledby');
  title.textContent = tr('오늘의 운세 맛보기', 'Sample daily reading');
  const header = sample.querySelector('header');
  header.replaceChildren(title, date);
  hero.querySelector('.home-intro').remove();
  sample.replaceChildren(header, overview, feature, more, action);
  sample.classList.add('m-sample');
  if (!isEnglish()) bindStartLabels();

  // The hero and footer already cover the service directory. Retain the monthly calendar and guides.
  const services = document.querySelector('.home-services');
  const calendar = services.querySelector(':scope > p:last-child a');
  calendar.textContent = tr('이달의 일진 달력', 'This month’s pillars');
  const guides = document.querySelector('.reading-guide-links');
  const all = guides.querySelector('.sec-head a');
  const links = document.querySelector('.reading-guides');
  links.append(...guides.querySelectorAll('.reading-guide-cards a'), all);
  for (const card of links.querySelectorAll('.card')) card.classList.remove('card');
  const nav = document.createElement('nav');
  nav.className = 'm-resources';
  nav.setAttribute('aria-label', tr('운세 달력과 가이드', 'Calendar and guides'));
  nav.append(calendar, fold(tr('사주 풀이 가이드', 'Reading guides'), links));
  services.replaceWith(nav);
  guides.remove();

  const faq = document.querySelector('main > .faq');
  faq.classList.add('m-questions');
  for (const item of faq.querySelectorAll('.faq-item')) {
    item.replaceWith(fold(item.querySelector('h3').textContent, item.querySelector('p')));
  }

  const directory = document.querySelector('.foot-groups');
  const site = directory.lastElementChild;
  site.classList.add('m-site-links');
  directory.after(site);
  const menu = fold(tr('운세 전체 메뉴', 'All readings'));
  menu.classList.add('m-directory');
  directory.before(menu);
  menu.append(directory);
}
