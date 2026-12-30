import { selectPractice } from './reading-plan.js';
import { DAILY_ACTION_ALTERNATIVES } from '../content/daily-scenes.js';
import { hash } from '../engine/core.js';
import { tr } from '../i18n/runtime.js';

// A weekly, monthly or annual report stays tied to its subject and reference period.
export function periodChoices(topic) {
  const topics = Array.isArray(topic) ? topic : [topic];
  return topics.flatMap(id => DAILY_ACTION_ALTERNATIVES[id]).filter(([ko, en]) => !/오늘|내일|어제|하루/.test(ko) && !/\b(today|tomorrow|yesterday)\b/i.test(en));
}

export function periodPractice(topic, key, used = new Set()) {
  const options = periodChoices(topic);
  const start = hash(String(key) + '|' + topic) % options.length;
  const ordered = [...options.slice(start), ...options.slice(0, start)];
  const row = selectPractice(ordered, option=>used.has(option[2])?0:Infinity).selected;
  used.add(row[2]);
  return tr(row[0], row[1]);
}
