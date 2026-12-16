import { myodCharacterTitle } from '../content/myod-character-names.js';
import { esc } from './util.js';

// 서버의 기본 이름은 그대로 두고 한국어 B안에서만 바꾼다.
export function storyNameAttribute(full, stageStart) {
  const title = myodCharacterTitle(full, stageStart);
  return title === full ? '' : ` data-myod-character="${esc(title)}"`;
}
