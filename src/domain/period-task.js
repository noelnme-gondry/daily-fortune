import { groupOf } from '../engine/core.js';
import { limits } from '../content/horizon.js';
import { laterLimits, laterScenes } from '../content/later-life.js';
import { laterSharpLimits, laterSharpScenes } from '../content/later-life-sharp.js';
import { sharpLimits, sharpScenes } from '../content/period-tasks-sharp.js';
import { scenes } from './period-scene.js';

// 힘이 한쪽으로 쏠리는 십신. 같은 묶음의 고른 십신과 다른 과제를 권한다.
const sharp = /겁재|상관|편재|편관|편인/;
// 시기의 십신과 나이로 과제 묶음을 고른다. 나이가 많으면 승진·첫 거래를 전제하지 않는다.
export function taskBank(key, open, tg = '', age = 0) {
  if (age >= 50 && sharp.test(tg)) return (open ? laterSharpScenes : laterSharpLimits)[key];
  if (age >= 50) return (open ? laterScenes : laterLimits)[key];
  if (sharp.test(tg)) return (open ? sharpScenes : sharpLimits)[key];
  return (open ? scenes : limits)[key];
}
export const periodTask = (key, open, tg, age) => taskBank(key, open, tg, age)?.[groupOf(tg)];
