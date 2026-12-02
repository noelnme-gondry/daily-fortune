import Papa from 'papaparse';
import { birthDateError, lunarBirthOptions } from './birth-input.js';
import { birthTimeOptions } from './birth-time.js';
import { birthTimesFor } from '../engine/chart.js';
import { EXAMPLE_PREFIX, rosterHeaderWidth } from './roster-file.js';

const genderCodes = new Map([['남','M'], ['남자','M'], ['남성','M'], ['M','M'], ['여','F'], ['여자','F'], ['여성','F'], ['F','F']]);
function parsePerson(fields, chooseMonth) {
  if (fields.length === 5) fields.splice(3, 0, '');
  const [name, date, calendar, leap, gender, time] = fields;
  if (!name || name.length > 12) throw Error('이름은 1~12자로 입력해 주세요.');
  const match = /^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\.?$/.exec(date) || /^(\d{4})(\d{2})(\d{2})$/.exec(date) || /^(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?$/.exec(date);
  if (!match) throw Error('생년월일은 YYYY-MM-DD 형식으로 입력해 주세요.');
  if (!['양력','음력'].includes(calendar)) throw Error('양력/음력 칸에는 양력 또는 음력을 입력해 주세요.');
  const p = { name, y:+match[1], m:+match[2], d:+match[3], calendar:calendar === '양력' ? 'solar' : 'lunar', leap:false, gender:genderCodes.get(gender.toUpperCase()) };
  const regular = ['', '평', '평달', '아니오', '아니요', 'X', 'N'].includes(leap.toUpperCase());
  if (!regular && !['윤','윤달','예','O','Y'].includes(leap.toUpperCase())) throw Error('윤달 여부는 비워 두거나 평달·윤달로 입력해 주세요.');
  if (p.calendar === 'solar' && !regular) throw Error('양력 날짜는 윤달을 지정할 수 없습니다.');
  if (p.calendar === 'lunar') {
    if (leap) p.leap = !regular;
    else {
      const options = lunarBirthOptions(p);
      p.leap = options.length === 2 ? chooseMonth(name, options) : options[0]?.leap;
      if (options.length === 2 && p.leap == null) return null;
    }
  }
  const error = birthDateError(p);
  if (error) throw Error(error);
  if (!p.gender) throw Error('성별은 남 또는 여로 입력해 주세요.');
  if (!time || ['모름','미상','시간 모름'].includes(time)) return { ...p, noTime:true };
  const clock = /^((?:[01]?\d|2[0-3]):[0-5]\d)(?::[0-5]\d)?$/.exec(time);
  if (clock) return { ...p, timeMode:'exact', time:clock[1].padStart(5,'0') };
  const options = birthTimeOptions(birthTimesFor(p).off);
  const matches = options.filter(opt => opt.label.split(' · ')[0] === time);
  if (matches.length === 1) return { ...p, timeMode:'branch', timeBranch:matches[0].value };
  const named = { '이른 자시':'0', '늦은 자시':'n0' }[time];
  if (named && options.some(o => o.value === named)) return { ...p, timeMode:'branch', timeBranch:named };
  throw Error(matches.length > 1 ? '자시는 이른 자시 또는 늦은 자시로 구분해 주세요.' : '출생 시각은 모름, HH:MM 또는 묘시 같은 시진으로 입력해 주세요.');
}

// rows: [{ line, fields, error? }]. 머리글과 예시 줄은 건너뛰고 원본 행 번호로 오류를 알려 준다.
export function parseRosterRows(rows, choices = new Map()) {
  const people = [], errors = [], ambiguous = [];
  let count = 0, examples = 0, first = true, headerWidth;
  for (const { line, fields: raw, error } of rows) {
    const fields = raw.map(v => String(v ?? '').trim());
    if (!fields.some(Boolean)) continue;
    if (first && fields[0] === '이름' && fields[1] === '생년월일') {
      headerWidth = rosterHeaderWidth(fields);
      first = false;
      continue;
    }
    first = false;
    if (fields[0].startsWith(EXAMPLE_PREFIX)) { examples++; continue; }
    count++;
    try {
      if (error) throw Error(error);
      // 내보내기 프로그램에 따라 빈 시각 칸이 빠지거나 오른쪽에 빈 열이 붙는다.
      const width = headerWidth ?? (genderCodes.has(fields[3]?.toUpperCase()) ? 5 : 6);
      while (fields.length > width && !fields.at(-1)) fields.pop();
      if (fields.length === width - 1) fields.push('');
      if (fields.length !== width) throw Error('열 개수를 확인해 주세요. 한 줄에 한 사람씩 입력하세요.');
      const person = parsePerson(fields, (name, options) => {
        ambiguous.push({ line, name, options });
        return choices.get(line);
      });
      if (person) people.push(person);
    } catch (e) { errors.push(`${line}행 · ${e.message}`); }
  }
  return { count, people, errors, examples, ambiguous };
}

export function rosterTextRows(source) {
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n|[\r\n]/);
  const delimiter = lines.find(l => l.trim())?.includes('\t') ? '\t' : ',';
  return lines.flatMap((line, index) => {
    if (!line.trim()) return [];
    const parsed = Papa.parse(line, { delimiter });
    return [{ line: index + 1, fields: parsed.data[0] || [], ...(parsed.errors.length ? { error: '따옴표 또는 구분 기호를 확인해 주세요.' } : {}) }];
  });
}

export const parseRoster = source => parseRosterRows(rosterTextRows(source));
