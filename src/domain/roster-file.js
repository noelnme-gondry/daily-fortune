// 명단 템플릿 작성과 업로드 파일 읽기. 브라우저와 서버(템플릿 응답·테스트)에서 함께 쓴다.
/* global TextDecoder */
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { DOMParser } from '@xmldom/xmldom';

export const ROSTER_COLUMNS = ['이름', '생년월일', '양력/음력', '성별', '태어난 시각'];
export function rosterHeaderWidth(fields) {
  if (fields[0] !== ROSTER_COLUMNS[0] || fields[1] !== ROSTER_COLUMNS[1]) return;
  if (fields[3] === ROSTER_COLUMNS[3]) return ROSTER_COLUMNS.length;
  if (fields[3]?.includes('윤달')) return ROSTER_COLUMNS.length + 1;
}
// 이 표시로 시작하는 줄은 작성 예시로 보고 등록하지 않는다. 지우지 않고 올려도 선택권을 쓰지 않는다.
export const EXAMPLE_PREFIX = '예시)';
export const ROSTER_EXAMPLES = [
  ['예시) 김하늘', '1990-05-17', '양력', '여', '14:30'],
  ['예시) 이바다', '1985-11-02', '음력', '남', '묘시'],
  ['예시) 박나무', '1992-03-08', '양력', '여', '모름'],
];
const GUIDE = [
  ['항목', '적는 방법'],
  ['이름', '1~12자. PDF 파일 이름과 풀이 제목에 들어갑니다.'],
  ['생년월일', '1990-05-17 형식. 1990.5.17도 됩니다.'],
  ['양력/음력', '양력 또는 음력. 평달과 윤달에 같은 날짜가 있으면 업로드 후 해당 사람의 생일을 선택합니다.'],
  ['성별', '남 또는 여'],
  ['태어난 시각', '14:30처럼 시각, 묘시처럼 시진, 또는 모름. 초는 버리고 분까지만 읽습니다.'],
  ['두 구간으로 나뉜 시진', '생일에 따라 같은 시진이 두 번 나오면 업로드 안내에 맞춰 이른 해시, 늦은 해시처럼 구분해 적습니다.'],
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
    'xl/worksheets/sheet1.xml': sheet([ROSTER_COLUMNS, ...ROSTER_EXAMPLES], [16, 14, 11, 7, 13], { textColumns: true }),
    'xl/worksheets/sheet2.xml': sheet(GUIDE, [14, 80]),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])), { level: 6 });
}

// 한국어 엑셀의 기본 CSV 저장은 EUC-KR(CP949)이다. UTF-8로 읽을 수 없으면 EUC-KR로 다시 읽는다.
export function decodeRosterText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('euc-kr').decode(bytes); }
}

const elements = (node, name) => Array.from(node.getElementsByTagNameNS('*', name));
const cellText = node => elements(node, 't').map(t => t.textContent).join('');
const two = n => String(n).padStart(2, '0');

function excelNumber(value, col, timeCol, date1904) {
  const n = Number(value);
  if (col === 1 && n > 1 && n < 2958466) {
    const epoch = date1904 ? 24107 : 25569;
    const date = new Date((Math.floor(n) - epoch) * 86400000);
    return `${date.getUTCFullYear()}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}`;
  }
  if (col === timeCol && n >= 0 && n < 1) {
    // 문자열 시각처럼 초를 버린다. 정분의 직렬화 오차만 보정하고 날짜 경계를 넘기지 않는다.
    const perDay = 24 * 60;
    const minutes = Math.min(perDay - 1, Math.floor(n * perDay + 1e-9));
    return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  }
  return value;
}

function xlsxRows(bytes) {
  const files = unzipSync(bytes, { filter: f => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name) });
  const parser = new DOMParser();
  const read = name => files[name] && parser.parseFromString(strFromU8(files[name]), 'application/xml');
  const strings = read('xl/sharedStrings.xml');
  const shared = strings ? elements(strings, 'si').map(cellText) : [];
  const workbook = read('xl/workbook.xml');
  const sheets = workbook ? elements(workbook, 'sheet') : [];
  const roster = sheets.find(s => s.getAttribute('name') === '명단') ?? sheets[0];
  const sheetId = roster && Array.from(roster.attributes).find(a => a.localName === 'id')?.value;
  const relations = read('xl/_rels/workbook.xml.rels');
  const target = relations && elements(relations, 'Relationship').find(r => r.getAttribute('Id') === sheetId)?.getAttribute('Target');
  const document = read(target ? 'xl/' + target.replace(/^\/?(?:xl\/)?/, '') : 'xl/worksheets/sheet1.xml');
  if (!document) throw Error('엑셀 파일에서 명단 시트를 찾지 못했습니다.');
  const date1904 = workbook && ['1', 'true'].includes(elements(workbook, 'workbookPr')[0]?.getAttribute('date1904'));
  let headerWidth;
  return elements(document, 'row').map((row, index) => {
    const fields = [];
    const numbers = [];
    let col = -1;
    for (const cell of elements(row, 'c')) {
      const ref = cell.getAttribute('r');
      if (ref) {
        const match = /^([A-F])\d+$/.exec(ref);
        col = match ? match[1].charCodeAt(0) - 65 : 6;
      } else col++;
      if (col >= 6) continue;
      const type = cell.getAttribute('t');
      const raw = elements(cell, 'v')[0]?.textContent;
      const value = type === 'inlineStr' ? cellText(cell) : type === 's' && raw != null ? shared[Number(raw)] : raw;
      if (value == null || !value.trim()) continue;
      fields[col] = value.trim();
      if (!type || type === 'n') numbers.push(col);
    }
    headerWidth ??= rosterHeaderWidth(fields);
    const width = headerWidth ?? (fields.length > 5 || !fields[3] ? 6 : 5);
    for (const col of numbers) fields[col] = excelNumber(fields[col], col, width - 1, date1904);
    return { line: Number(row.getAttribute('r')) || index + 1, fields: Array.from({ length: Math.max(width, fields.length) }, (_, i) => fields[i] ?? '') };
  });
}

// 반환값: [{ line, fields }]. 엑셀(.xlsx)은 ZIP 서명으로, 나머지는 CSV·TSV 텍스트로 읽는다.
export function readRosterFile(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return { rows: xlsxRows(bytes) };
  return { text: decodeRosterText(bytes) };
}
