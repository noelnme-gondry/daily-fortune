import { lunarBirthOptions, lunarOptionLabel } from '../domain/birth-input.js';
import { tr } from '../i18n/runtime.js';

export function setLunarOptions(select, options) {
  select.replaceChildren(new window.Option(tr('생일 선택', 'Choose a birthday'), ''));
  for (const option of options) select.add(new window.Option(lunarOptionLabel(option), String(option.leap)));
}

// 날짜가 바뀌면 이전 선택을 버리고, 저장된 생일을 열 때만 명시적인 선택을 복원한다.
export function syncBirthDate(form, prefix, saved) {
  const field = id => form.querySelector(`#${prefix}-${id}`);
  const select = field('leap');
  const calendar = form.querySelector(`[name="${prefix}-cal"]:checked, [name="${prefix}-calendar"]:checked`).value;
  const y = field('y').validity.patternMismatch ? NaN : +field('y').value;
  const date = { calendar, y, m: +field('m').value, d: +field('d').value };
  const key = [calendar, y, date.m, date.d].join('/');
  if (select.dataset.date !== key || saved) {
    const options = calendar === 'lunar' ? lunarBirthOptions(date) : [];
    select.dataset.date = key;
    select.parentElement.hidden = select.disabled = options.length !== 2;
    if (select.disabled) {
      select.replaceChildren();
      select.dataset.auto = String(options[0]?.leap ?? false);
    } else {
      setLunarOptions(select, options);
      if (typeof saved?.leap === 'boolean') select.value = String(saved.leap);
    }
  }
  const value = select.disabled ? select.dataset.auto : select.value;
  return { ...date, leap: value === '' ? null : value === 'true' };
}

export function wireBirthDate(form, prefix) {
  const refresh = event => {
    const { id, name } = event.target;
    if ([`${prefix}-y`, `${prefix}-m`, `${prefix}-d`].includes(id) || name === `${prefix}-cal` || name === `${prefix}-calendar`) syncBirthDate(form, prefix);
  };
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  syncBirthDate(form, prefix);
}
