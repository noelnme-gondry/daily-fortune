import { requestComparison } from './comparison-request.js';
import { comparisonFor, load, sameProfile, sessionLoad, pendingProfileChanges } from './profile.js';
import { editions, isEdition } from '../content/editions.js';
import { productPath } from '../site/product-path.js';
import { track } from './analytics.js';
import { initCommerceLists } from './purchase-analytics.js';

async function currentProfile(person) {
  const profile = sessionLoad('a') || await load('a');
  if (pendingProfileChanges() || !profile?.profileId || !sameProfile(person, profile) ||
      (person.profileId && person.profileId !== profile.profileId)) return null;
  return profile;
}

function action(text) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sbtn';
  button.textContent = text;
  return button;
}

export function mountComparisonSave(target, id, person) {
  if (!isEdition(id)) return;
  const table = target.querySelector('.q-periods');
  if (!table) return;
  // 주문 확인은 저장 완료 전에 렌더될 수 있다.
  Promise.resolve().then(async () => {
    const profile = await currentProfile(person);
    const saved = await comparisonFor(profile);
    if (!saved || !target.contains(table) || !table.isConnected || pendingProfileChanges()) return;
    const button = action('');
    const render = () => {
      button.textContent = saved.choice === id ? '이어보기 지우기' : '이 기기에 7일간 비교 저장';
      button.setAttribute('aria-pressed', String(saved.choice === id));
    };
    render();
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const who = await currentProfile(profile);
        const state = await comparisonFor(who, saved.choice === id ? null : id);
        if (!state) { button.remove(); return; }
        saved.choice = state.choice;
        render();
        track('comparison_bookmark', { action: saved.choice ? 'save' : 'remove' });
      } catch { button.textContent = '저장 실패 · 다시 시도'; }
      finally { button.disabled = false; }
    });
    target.append(button);
  }).catch(() => {});
}

export async function resumeComparison(out, person) {
  const anchor = out.querySelector('.seven-readings') || out.querySelector('.m-month-offer, [data-result-summary]');
  if (!anchor) return;
  const profile = await currentProfile(person);
  const state = await comparisonFor(profile);
  if (!isEdition(state?.choice) || !anchor.isConnected || !out.contains(anchor) || pendingProfileChanges()) return;
  const item = document.createElement('p');
  item.className = 'hint';
  item.dataset.resumeComparison = '';
  const link = document.createElement('a');
  link.href = productPath(state.choice, true) + '#report-start';
  link.textContent = editions[state.choice].name.replace(' 강화판', '') + ' 무료 비교 이어보기';
  link.onclick = () => track('comparison_resume');
  requestComparison(link, state.choice, profile);
  const clear = action('지우기');
  clear.onclick = async () => {
    try {
      await comparisonFor(profile, null);
      item.remove();
    } catch { clear.textContent = '다시 시도'; }
  };
  item.append(link, '　', clear);
  anchor.before(item);
  initCommerceLists();
}
