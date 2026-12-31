import { bookBirthError } from './book-edition.js';
import Papa from 'papaparse';
import { birthDateError, lunarBirthOptions } from './birth-input.js';
import { birthTimeOptions } from './birth-time.js';
import { birthTimesFor } from '../engine/chart.js';
import { solarOfLunar } from '../engine/calendar.js';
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
  const error = birthDateError(p) || bookBirthError(p);
  if (error) throw Error(error);
  if (!p.gender) throw Error('성별은 남 또는 여로 입력해 주세요.');
  if (!time || ['모름','미상','시간 모름'].includes(time)) return { person:{ ...p, noTime:true }, timeLabel:'시간 모름' };
  const clock = /^((?:[01]?\d|2[0-3]):[0-5]\d)(?::[0-5]\d)?$/.exec(time);
  if (clock) {
    const hhmm = clock[1].padStart(5,'0');
    return { person:{ ...p, timeMode:'exact', time:hhmm }, timeLabel:hhmm };
  }
  // 시계 날짜 양끝에 나뉘는 시진은 당시 표준시와 서머타임에 따라 다르다.
  const branchName = time.replace(/^(이른|늦은)\s+/, '');
  const matches = birthTimeOptions(birthTimesFor(p).off).filter(opt => opt.label.startsWith(branchName + ' · '));
  if (!matches.length) throw Error('출생 시각은 모름, HH:MM 또는 묘시 같은 시진으로 입력해 주세요.');
  const choices = matches.map((opt,i) => {
    const prefix = matches.length === 1 ? '' : i === 0 ? '이른 ' : '늦은 ';
    return { input:prefix + branchName, label:prefix + opt.label, value:opt.value };
  });
  const selected = choices.find(choice => choice.input === time);
  if (!selected) {
    const guide = choices.map(({input,label}) => `‘${input}’ · ${label.split(' · ')[1]}`).join(' / ');
    throw Error(`이 생일의 ${branchName} 구간은 ${guide}입니다. 출생 시각 칸에 해당 구간의 따옴표 안 이름만 적어 주세요. 구간을 모르면 ‘모름’으로 적어 주세요.`);
  }
  return { person:{ ...p, timeMode:'branch', timeBranch:selected.value }, timeLabel:selected.label };
}

// 검증을 마친 사람만 비교한다. 파일 원본과 달력 표기는 유지하고, 제출 명단 안의 순번만 반환한다.
export function duplicateMemberPositions(people) {
  const groups = new Map();
  people.forEach((person, index) => {
    const { name, calendar, leap, gender, timeMode, time, timeBranch } = person;
    const { y, m, d } = calendar === 'lunar' ? solarOfLunar(person.y, person.m, person.d, leap) : person;
    const clock = person.noTime ? null : [timeMode, time, timeBranch];
    const key = JSON.stringify([name.normalize('NFC'), y, m, d, gender, clock]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(index + 1);
  });
  return [...groups.values()].filter(positions => positions.length > 1);
}

// rows: [{ line, fields, error? }]. 머리글과 예시 줄은 건너뛰고 원본 행 번호로 오류를 알려 준다.
export function parseRosterRows(rows, choices = new Map()) {
  const people = [], sourceLines = [], timeLabels = [], errors = [], ambiguous = [];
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
      const parsed = parsePerson(fields, (name, options) => {
        ambiguous.push({ line, name, options });
        return choices.get(line);
      });
      if (parsed) {
        const { person, timeLabel } = parsed;
        people.push(person);
        sourceLines.push(line);
        timeLabels.push(timeLabel);
      }
    } catch (e) { errors.push(`${line}행 · ${e.message}`); }
  }
  const duplicates = duplicateMemberPositions(people).map(group => group.map(position => sourceLines[position - 1]));
  return { count, people, sourceLines, timeLabels, errors, examples, ambiguous, duplicates };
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
