import Papa from 'papaparse';
import { birthDateError } from './birth-input.js';
import { solarOfLunar } from '../engine/calendar.js';
import { birthTimeOptions } from './birth-time.js';
import { birthTimesFor } from '../engine/chart.js';

const genderCodes = new Map([['남','M'], ['남자','M'], ['남성','M'], ['M','M'], ['여','F'], ['여자','F'], ['여성','F'], ['F','F']]);
function parsePerson(fields) {
  if (fields.length === 5) fields.splice(3, 0, '');
  if (fields.length !== 6) throw Error('열 개수를 확인해 주세요. 이름부터 출생 시각까지 한 사람을 한 줄에 입력하세요.');
  const [name, date, calendar, leap, gender, time] = fields;
  if (!name || name.length > 12) throw Error('이름은 1~12자로 입력해 주세요.');
  const match = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(date) || /^(\d{4})(\d{2})(\d{2})$/.exec(date);
  if (!match) throw Error('생년월일은 YYYY-MM-DD 형식으로 입력해 주세요.');
  if (!['양력','음력'].includes(calendar)) throw Error('달력은 양력 또는 음력으로 입력해 주세요.');
  const p = { name, y:+match[1], m:+match[2], d:+match[3], calendar:calendar === '양력' ? 'solar' : 'lunar', leap:false, gender:genderCodes.get(gender.toUpperCase()) };
  const regular = ['', '평', '평달', '아니오', '아니요', 'X', 'N'].includes(leap.toUpperCase());
  if (!regular && !['윤','윤달','예','O','Y'].includes(leap.toUpperCase())) throw Error('윤달 여부는 비워 두거나 평달·윤달로 입력해 주세요.');
  if (p.calendar === 'solar' && !regular) throw Error('양력 날짜는 윤달을 지정할 수 없습니다.');
  if (p.calendar === 'lunar') {
    const possibleLeap = solarOfLunar(p.y, p.m, p.d, true);
    if (!leap && possibleLeap && solarOfLunar(p.y,p.m,p.d,false)) throw Error('같은 음력 날짜가 두 번 있습니다. 평달 또는 윤달을 지정해 주세요.');
    p.leap = leap ? !regular : Boolean(possibleLeap);
  }
  const error = birthDateError(p);
  if (error) throw Error(error);
  if (!p.gender) throw Error('성별은 남 또는 여로 입력해 주세요.');
  if (!time || ['모름','미상','시간 모름'].includes(time)) return { ...p, noTime:true };
  if (/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(time)) return { ...p, timeMode:'exact', time:time.padStart(5,'0') };
  const options = birthTimeOptions(birthTimesFor(p).off);
  const matches = options.filter(opt => opt.label.split(' · ')[0] === time);
  if (matches.length === 1) return { ...p, timeMode:'branch', timeBranch:matches[0].value };
  const named = { '이른 자시':'0', '늦은 자시':'n0' }[time];
  if (named && options.some(o => o.value === named)) return { ...p, timeMode:'branch', timeBranch:named };
  throw Error(matches.length > 1 ? '자시는 이른 자시 또는 늦은 자시로 구분해 주세요.' : '출생 시각은 모름, HH:MM 또는 묘시 같은 시진으로 입력해 주세요.');
}

export function parseRoster(source) {
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n|[\r\n]/);
  const delimiter = lines.find(l => l.trim())?.includes('\t') ? '\t' : ',';
  const people = [], errors = [];
  let count = 0, first = true;
  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const parsed = Papa.parse(line, { delimiter });
    const fields = parsed.data[0].map(v => v.trim());
    if (first && fields[0] === '이름' && fields[1] === '생년월일') { first = false; return; }
    first = false;
    count++;
    try {
      if (parsed.errors.length) throw Error('따옴표 또는 구분 기호를 확인해 주세요.');
      people.push(parsePerson(fields));
    } catch (e) { errors.push(`${index + 1}행 · ${e.message}`); }
  });
  return { count, people, errors };
}
