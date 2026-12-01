// 명단 템플릿 작성과 업로드 파일 읽기. 브라우저와 서버(템플릿 응답·테스트)에서 함께 쓴다.
/* global TextDecoder */
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';

export const ROSTER_COLUMNS = ['이름', '생년월일', '양력/음력', '윤달(선택)', '성별', '태어난 시각'];
// 이 표시로 시작하는 줄은 작성 예시로 보고 등록하지 않는다. 지우지 않고 올려도 선택권을 쓰지 않는다.
export const EXAMPLE_PREFIX = '예시)';
export const ROSTER_EXAMPLES = [
  ['예시) 김하늘', '1990-05-17', '양력', '', '여', '14:30'],
  ['예시) 이바다', '1985-11-02', '음력', '', '남', '묘시'],
  ['예시) 박나무', '1992-03-08', '양력', '', '여', '모름'],
];
const GUIDE = [
  ['항목', '적는 방법'],
  ['이름', '1~12자. PDF 파일 이름과 풀이 제목에 들어갑니다.'],
  ['생년월일', '1990-05-17 형식. 1990.5.17도 됩니다.'],
  ['양력/음력', '양력 또는 음력'],
  ['윤달(선택)', '보통은 비워 두세요. 음력 날짜가 평달·윤달 두 번 있는 해에만 평달 또는 윤달로 적습니다.'],
  ['성별', '남 또는 여'],
  ['태어난 시각', '14:30처럼 시각, 묘시처럼 시진, 또는 모름'],
  ['예시 줄', `이름이 ${EXAMPLE_PREFIX}로 시작하는 줄은 등록하지 않습니다. 지우지 않아도 됩니다.`],
  ['인원', '한 줄에 한 사람. 남은 선택권 수만큼만 등록할 수 있습니다.'],
];

const csvCell = value => /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
export function rosterTemplateCsv() {
  // 엑셀이 한글을 깨뜨리지 않도록 UTF-8 BOM을 붙인다.
  return '﻿' + [ROSTER_COLUMNS, ...ROSTER_EXAMPLES].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const xml = value => value.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const column = i => String.fromCharCode(65 + i);
function sheet(rows, widths, { textColumns = false } = {}) {
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${textColumns ? ' style="1"' : ''}/>`).join('');
  const body = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => `<c r="${column(c)}${r + 1}" t="inlineStr" s="${r ? 1 : 2}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}
// 날짜·시각 칸을 텍스트 서식으로 지정해 엑셀이 1990-05-17을 날짜 숫자로 바꾸지 않게 한다.
export function rosterTemplateXlsx() {
  const files = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="명단" sheetId="1" r:id="rId1"/><sheet name="작성 방법" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3EBDD"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    'xl/worksheets/sheet1.xml': sheet([ROSTER_COLUMNS, ...ROSTER_EXAMPLES], [16, 14, 11, 11, 7, 13], { textColumns: true }),
    'xl/worksheets/sheet2.xml': sheet(GUIDE, [14, 80]),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])), { level: 6 });
}

// 한국어 엑셀의 기본 CSV 저장은 EUC-KR(CP949)이다. UTF-8로 읽을 수 없으면 EUC-KR로 다시 읽는다.
export function decodeRosterText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('euc-kr').decode(bytes); }
}

const entity = text => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, dec, hex, name) => dec ? String.fromCodePoint(+dec) : hex ? String.fromCodePoint(parseInt(hex, 16)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name.toLowerCase()]);
const texts = fragment => [...fragment.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => entity(m[1])).join('');
const two = n => String(n).padStart(2, '0');
// 날짜 칸에 숫자(엑셀 날짜 일련번호)가 들어 있으면 YYYY-MM-DD, 시각 칸의 소수는 HH:MM으로 되돌린다.
function excelNumber(value, col) {
  const n = Number(value);
  if (col === 1 && n > 1 && n < 2958466) { const d = new Date(Math.round((n - 25569) * 86400000)); return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`; }
  if (col === 5 && n >= 0 && n < 1) { const minutes = Math.round(n * 1440) % 1440; return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`; }
  return value;
}
// 첫 번째 시트의 A~F열을 행 번호와 함께 읽는다.
function xlsxRows(bytes) {
  const files = unzipSync(bytes, { filter: f => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name) });
  const read = name => files[name] ? strFromU8(files[name]) : '';
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const firstId = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(read('xl/workbook.xml'))?.[1];
  const target = firstId && new RegExp(`<Relationship\\b[^>]*Id="${firstId}"[^>]*Target="([^"]+)"`).exec(read('xl/_rels/workbook.xml.rels'))?.[1];
  const sheetXml = read(target ? 'xl/' + target.replace(/^\/?(?:xl\/)?/, '') : 'xl/worksheets/sheet1.xml');
  if (!sheetXml) throw Error('엑셀 파일에서 명단 시트를 찾지 못했습니다.');
  const rows = [];
  for (const row of sheetXml.matchAll(/<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const fields = ['', '', '', '', '', ''];
    for (const cell of row[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = (/\br="([A-Z]+)\d+"/.exec(cell[1])?.[1] || '').charCodeAt(0) - 65;
      if (!(col >= 0 && col < 6) || /\br="[A-Z]{2,}/.test(cell[1])) continue;
      const type = /\bt="(\w+)"/.exec(cell[1])?.[1];
      const raw = /<v>([\s\S]*?)<\/v>/.exec(cell[2] || '')?.[1];
      fields[col] = (type === 's' ? shared[+raw] ?? '' : type === 'inlineStr' ? texts(cell[2] || '') : type === 'str' || type === 'b' ? entity(raw ?? '') : excelNumber(raw ?? '', col)).trim();
    }
    rows.push({ line: +row[1], fields });
  }
  return rows;
}

// 반환값: [{ line, fields }]. 엑셀(.xlsx)은 ZIP 서명으로, 나머지는 CSV·TSV 텍스트로 읽는다.
export function readRosterFile(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return { rows: xlsxRows(bytes) };
  return { text: decodeRosterText(bytes) };
}
