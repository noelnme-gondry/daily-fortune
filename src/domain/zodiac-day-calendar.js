import { ZODIAC_DAY_SCENES } from '../content/zodiac-day-scenes.js';
import { practiceFamily } from './practice-calendar.js';

// The branch relationship determines which situations can illustrate the reading.
const themesByRelation = {
  합: ['meaning', 'lend-a-hand', 'next-invitation', 'reconnect', 'kindness'],
  삼합: ['shared-roles', 'shared-table', 'welcome', 'next-invitation'],
  원진: ['hurt-feelings', 'meaning', 'remembered-story'],
  해: ['unspoken-request', 'lend-a-hand', 'kindness'],
  같음: ['remembered-story', 'reconnect', 'kindness', 'hurt-feelings'],
  충: ['journey', 'changed-plans', 'meeting-place'],
  파: ['changed-plans', 'meeting-place'],
  형: ['teamwork', 'conclusion', 'decision-record', 'handover', 'new-request'],
};
const themes = new Map(Object.values(ZODIAC_DAY_SCENES).flat().map(scene => [scene.theme, scene]));
const mod = (n, length) => ((n % length) + length) % length;
const rotate = (items, start) => {
  const first = mod(start, items.length);
  return [...items.slice(first), ...items.slice(0, first)];
};
const PERIOD = 60;
const family = choice => practiceFamily(choice.reading.id);
// Peer, expression, management, duty and support, in elRel order.
const conversationAction = ['separate-quote-from-inference', 'clarify-personal-meaning', 'clarify-personal-meaning', 'switch-to-voice', 'switch-to-voice'];

function candidates({ rel, es, focus }, day, sign) {
  const allowed = themesByRelation[rel];
  const scenes = allowed ? allowed.map(key => themes.get(key)) : ZODIAC_DAY_SCENES[focus];
  const turn = day + Math.floor(day / PERIOD);
  return rotate(scenes, turn + sign).flatMap(({ theme, readings }) => {
    const first = theme === 'meaning' ? readings.findIndex(row => row.id === conversationAction[es]) : Math.floor(day / 12) + sign;
    return rotate(readings, first).map(reading => ({ theme, reading }));
  });
}

function chooseDay(states, day, history, adjacent, samePillar) {
  const forbidden = new Set(adjacent.flat().map(family));
  const options = states.map((state, sign) => {
    const recent = new Set(history.map(rows => family(rows[sign])));
    const eligible = candidates(state, day, sign).filter(choice =>
      !forbidden.has(family(choice)) && samePillar.every(rows => rows[sign].reading.id !== choice.reading.id));
    // Where the combination highlights expression or an exchange, keep the
    // advice about the actual conversation. Otherwise favor a fresh action.
    const preferred = state.rel === '합' && (state.e === 1 || state.e === 2) ? eligible.find(row => row.theme === 'meaning') : null;
    return eligible.sort((a, b) => Number(b === preferred) - Number(a === preferred)
      || Number(recent.has(family(a))) - Number(recent.has(family(b))));
  });
  const order = states.map((_, sign) => sign).sort((a, b) => Number(states[b].rel === '합') - Number(states[a].rel === '합')
    || options[a].length - options[b].length);
  const chosen = [], usedThemes = new Set(), usedActions = new Set();
  function assign(position) {
    if (position === order.length) return true;
    const sign = order[position];
    for (const choice of options[sign]) {
      const action = family(choice);
      if (usedThemes.has(choice.theme) || usedActions.has(action)) continue;
      chosen[sign] = choice;
      usedThemes.add(choice.theme);
      usedActions.add(action);
      if (assign(position + 1)) return true;
      usedThemes.delete(choice.theme);
      usedActions.delete(action);
    }
    return false;
  }
  if (!assign(0)) throw new Error('No compatible zodiac readings for calendar day ' + day);
  return chosen;
}

// Even 60-day blocks are independent anchors. The block between two anchors
// consults both edges, so a cold visit and a refresh agree at the boundary.
export function zodiacDayCalendar(statesForDay) {
  const cache = new Map();
  function block(number) {
    if (cache.has(number)) return cache.get(number);
    const bridge = mod(number, 2) === 1;
    const before = bridge ? block(number - 1) : [];
    const after = bridge ? block(number + 1) : [];
    const history = before.slice(-14), days = [];
    for (let offset = 0; offset < PERIOD; offset++) {
      const day = number * PERIOD + offset;
      const adjacent = [history.at(-1), offset === PERIOD - 1 && after[0]].filter(Boolean);
      const samePillar = bridge ? [before[offset], after[offset]] : [];
      const choices = chooseDay(statesForDay(day), day, history, adjacent, samePillar);
      days.push(choices);
      history.push(choices);
      if (history.length > 14) history.shift();
    }
    if (cache.size >= 6) cache.delete(cache.keys().next().value);
    cache.set(number, days);
    return days;
  }
  return day => block(Math.floor(day / PERIOD))[mod(day, PERIOD)];
}
