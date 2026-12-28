import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { ROSTER_COLUMNS, rosterTemplateXlsx } from '../src/domain/roster-file.js';

// 같은 가상 인물의 출생 시각만 바꿔 실제 양식 안에서 숫자 셀과 문자열 셀을 대조한다.
export function timedRoster(times, width = 5, birth = '1993-06-07') {
  const header = [...ROSTER_COLUMNS];
  const person = ['가상봄', birth, '양력', '여'];
  if (width === 6) {
    header.splice(3, 0, '윤달');
    person.splice(3, 0, '');
  }
  const rows = [header, ...times.map(time => [...person, time])];
  const files = unzipSync(rosterTemplateXlsx());
  const key = 'xl/worksheets/sheet1.xml';
  const data = rows.map((row, i) => {
    const cells = row.map((v, c) => {
      const ref = 'ABCDEF'[c] + (i + 1);
      return typeof v === 'number' ? `<c r="${ref}" t="n"><v>${v}</v></c>`
        : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`;
    });
    return `<row r="${i + 1}">${cells.join('')}</row>`;
  });
  files[key] = strToU8(strFromU8(files[key]).replace(/<sheetData>.*?<\/sheetData>/s, `<sheetData>${data.join('')}</sheetData>`));
  return { xlsx:zipSync(files), csv:rows.map(row => row.join(',')).join('\n') };
}
