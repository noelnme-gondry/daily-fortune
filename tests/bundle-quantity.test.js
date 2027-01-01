import { bundleYear } from '../src/domain/book-edition.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { timedRoster } from './roster-times.js';
import { parseRoster, parseRosterRows } from '../src/domain/bundle-roster.js';
import { readRosterFile, rosterTemplateCsv, rosterTemplateXlsx, ROSTER_EXAMPLES } from '../src/domain/roster-file.js';
import { purchasePrice, fortuneProduct, BUNDLE_MAX_QUANTITY } from '../src/domain/fortune-products.js';
import { isoDate, todayKST } from '../src/engine/core.js';
import { buildOrderReport, buildMemberReports, memberReports } from '../src/server/group-order.js';
import { createOrderStore, createCommerceService, createCommerceRouter } from '../src/server/fortune-commerce.js';
import { sha256 } from '../src/server/nicepay.js';
import { normalizeReading, renderReading } from '../src/server/fortune-report.js';

test('수량별 가격은 묶음 전체에 20명부터 할인을 적용하고 최대 인원을 넘기지 않는다', () => {
  const bundle = fortuneProduct('bundle');
  for (const [q, total] of [[1, 990], [2, 1980], [19, 18810], [20, 15840], [21, 16632], [30, 23760], [31, 24552], [BUNDLE_MAX_QUANTITY, 79200]]) assert.equal(purchasePrice(bundle, q).total, total);
  for (const q of [0, -1, 2.5, '20', null, Infinity, BUNDLE_MAX_QUANTITY + 1]) assert.equal(purchasePrice(bundle, q), null);
  assert.equal(purchasePrice(fortuneProduct('compatibility'), 2), null);
});

test('명단 중복은 같은 이름과 정규화한 출생 정보가 모두 같은 원본 행끼리만 묶는다', () => {
  const parsed = parseRoster([
    '이름,생년월일,양력/음력,윤달,성별,태어난 시각',
    '가상하늘,1993-06-07,양력,,여,모름',
    ' 가상하늘 ,1993.6.7,양력,X,F,미상',
    '', '예시) 김하늘,1993-06-07,양력,,여,모름',
    '가상하늘,19930607,양력,,여자,9:03',
    '가상하늘,1993년 6월 7일,양력,,여,09:03:00',
    '가상하늘,1993-06-07,양력,,남,모름',
    '가상구름,1993-06-07,양력,,여,모름',
    '가상하늘,1993-06-08,양력,,여,모름',
    '가상하늘,1993-06-07,음력,평달,여,모름',
    '가상하늘,1993-06-07,양력,,여,묘시',
    '가상하늘,1993-06-07,양력,,여,진시',
    '가상하늘,1993-06-07,양력,,여,묘시',
    '가상하늘,1993-06-07,양력,,여,',
    '가상하늘,1993-02-29,양력,,여,모름',
  ].join('\n'));
  assert.deepEqual(parsed.duplicates, [[2, 3, 15], [6, 7], [12, 14]]);
  assert.equal(parsed.people.length, 12);
  assert.equal(parsed.examples, 1);
  assert.equal(parsed.errors.length, 1);
  assert.match(parsed.errors[0], /^16행/);
  const rows = [2, 5].map(line => ({ line, fields: ['가상하늘', '2023-02-01', '음력', '', '여', '모름'] }));
  assert.deepEqual(parseRosterRows(rows, new Map([[2, false], [5, true]])).duplicates, []);
  assert.deepEqual(parseRosterRows(rows, new Map([[2, true], [5, true]])).duplicates, [[2, 5]]);
});

test('명단 원본 행 번호, 시각 세 형식, 평달·윤달과 동명이인 순서를 보존한다', () => {
  const r = parseRoster('이름\t생년월일\t달력\t성별\t시각\n같은이름\t1990-05-17\t양력\t여\t모름\n\n같은이름\t1990-05-18\t양력\t남\t묘시\n세번째\t1990-05-19\t양력\t여\t9:03\n오류\t1990-02-31\t양력\t여\t9:03');
  assert.equal(r.count, 4);
  assert.deepEqual(r.people.map(p => [p.name, p.noTime || p.timeBranch || p.time]), [['같은이름', true], ['같은이름', '3'], ['세번째', '09:03']]);
  assert.match(r.errors[0], /^6행 .*31일/);
  const ambiguous = parseRoster('윤달,2023-02-01,음력,,여,모름');
  assert.equal(ambiguous.people.length, 0);
  assert.deepEqual(ambiguous.ambiguous[0].options.map(o => o.solar), [{ y: 2023, m: 2, d: 20 }, { y: 2023, m: 3, d: 22 }]);
  assert.equal(parseRoster('윤달,1955-03-30,음력,여,모름').people[0].leap, true);
  assert.equal(parseRoster('평달,2023-02-01,음력,X,여,모름').people[0].leap, false);
  assert.equal(parseRoster('윤달,2023-02-01,음력,윤달,여,모름').people[0].leap, true);
  assert.match(parseRoster('따옴표,"1990-05-17,양력,,여,모름').errors[0], /^1행 · 따옴표/);
});

test('템플릿의 예시 줄은 등록하지 않고, 엑셀 날짜·시각 숫자와 여러 날짜 표기를 읽는다', () => {
  for (const source of [readRosterFile(strToU8(rosterTemplateCsv())), readRosterFile(rosterTemplateXlsx())]) {
    const parsed = source.rows ? parseRosterRows(source.rows) : parseRoster(source.text);
    assert.deepEqual([parsed.count, parsed.people.length, parsed.errors, parsed.examples], [0, 0, [], ROSTER_EXAMPLES.length]);
  }
  // 엑셀이 저장한 파일: 공유 문자열, 날짜 일련번호, 시각 소수, 두 번째 시트는 무시한다.
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="4"><c r="A4" t="s"><v>2</v></c><c r="B4"><v>32261</v></c><c r="C4" t="s"><v>3</v></c><c r="E4" t="s"><v>4</v></c><c r="F4"><v>0.3125</v></c></row><row r="5"><c r="A5" t="inlineStr"><is><t>둘째 &amp; 셋</t></is></c><c r="B5" t="str"><v>1975.10.9</v></c><c r="C5" t="str"><v>음력</v></c><c r="E5" t="str"><v>남</v></c><c r="F5" t="str"><v>모름</v></c></row></sheetData></worksheet>';
  const xlsx = zipSync({
    'xl/workbook.xml': strToU8('<workbook xmlns:r="r"><sheets><sheet name="명단" r:id="rId9"/><sheet name="기타" r:id="rId2"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId2" Target="worksheets/sheet1.xml"/><Relationship Id="rId9" Target="/xl/worksheets/sheet2.xml"/></Relationships>'),
    'xl/sharedStrings.xml': strToU8('<sst><si><t>이름</t></si><si><t>생년월일</t></si><si><r><t>홍</t></r><r><t>길동</t></r></si><si><t>양력</t></si><si><t>여</t></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>다른 시트</t></is></c></row></sheetData></worksheet>'),
    'xl/worksheets/sheet2.xml': strToU8(sheet),
  });
  const parsed = parseRosterRows(readRosterFile(xlsx).rows);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.people.map(p => [p.name, p.y, p.m, p.d, p.calendar, p.time || 'none']), [['홍길동', 1988, 4, 28, 'solar', '07:30'], ['둘째 & 셋', 1975, 10, 9, 'lunar', 'none']]);
  assert.deepEqual(parseRoster('가,1990년 5월 17일,양력,,여,14:30:00').people.map(p => [p.m, p.d, p.time]), [[5, 17, '14:30']]);
});

test('두 템플릿의 머리글은 다섯 칸이고 접두사가 붙은 엑셀 명단도 네 명을 읽는다', () => {
  const header = ['이름', '생년월일', '양력/음력', '성별', '태어난 시각'];
  const cells = ['같은이름', '1993-06-21', '양력', 'X', '남', '묘시'];
  const rows = [1, 2, 3, 4].map(line => `<s:row r="${line}">${cells.map((v, i) => `<s:c r="${'ABCDEF'[i]}${line}" t="inlineStr"><s:is><s:t>${v}</s:t></s:is></s:c>`).join('')}</s:row>`).join('');
  const sheet = `<s:worksheet xmlns:s="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><s:sheetData>${rows}</s:sheetData></s:worksheet>`;
  const parsed = parseRosterRows(readRosterFile(zipSync({ 'xl/worksheets/sheet1.xml': strToU8(sheet) })).rows);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.people.length, 4);
  assert.deepEqual(readRosterFile(rosterTemplateXlsx()).rows[0].fields, header);
  assert.deepEqual(rosterTemplateCsv().trim().split('\r\n')[0].split(','), header);
  const padded = [header, ['같은이름', '1993-06-21', '양력', '남', '묘시']].map(row => row.join(',') + ',,').join('\n');
  assert.equal(parseRoster(padded).people[0].timeBranch, '3');
  const noTime = parseRoster('이름,생년월일,양력/음력,윤달(선택),성별,태어난 시각\n같은이름,1993-06-21,양력,X,남');
  assert.equal(noTime.people[0].noTime, true);
  const noRefs = sheet.replace(/ r="[A-F]\d+"/g, '');
  assert.equal(parseRosterRows(readRosterFile(zipSync({ 'xl/worksheets/sheet1.xml': strToU8(noRefs) })).rows).people.length, 4);
});

test('같은 이름의 평달·윤달을 행별로 확정해 각 운세책의 실제 양력 생일로 전달한다', async () => {
  const fields = ['같은이름', '2023-02-01', '음력', '남', '묘시'];
  const rows = [2, 4].map(line => ({ line, fields }));
  const today = { y: 2026, m: 12, d: 2 };
  const order = { targetYear: 2027, tojeongYear: 2027 };
  const parsed = parseRosterRows(rows, new Map([[4, true], [2, false]]));
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.people.map(p => p.leap), [false, true]);
  const members = await buildMemberReports(order, parsed.people, today);
  assert.match(memberReports(members[0]).book, /양력 2023\.2\.20/);
  assert.match(memberReports(members[1]).book, /양력 2023\.3\.22/);
  const person = { ...parsed.people[0], leap: null };
  await assert.rejects(buildMemberReports(order, [person], today), /평달 또는 윤달/);
  const [automatic] = await buildMemberReports(order, [{ ...person, y: 1955, m: 3, d: 30 }], today);
  assert.match(memberReports(automatic).book, /양력 1955\.5\.21/);
});

test('명단 시진은 출생일의 구간으로 나누고 전날과 다음 날 일주를 구별한다', async () => {
  for (const [date,name,values,labels] of [
    ['1988-07-01','해시',['p11','11'],['이른 해시 · 00:00~00:30 (전날 일주)','늦은 해시 · 22:30~24:00']],
    ['1993-06-07','자시',['0','n0'],['이른 자시 · 00:00~01:30','늦은 자시 · 23:30~24:00 (다음 날 일주)']],
  ]) {
    const error = parseRoster(timedRoster([name],5,date).csv);
    assert.equal(error.people.length,0);
    assert.match(error.errors[0],/^2행 /);
    for (const label of labels) {
      const [input,range] = label.split(' · ');
      assert.ok(error.errors[0].includes(input) && error.errors[0].includes(range),error.errors[0]);
    }
    if (name === '해시') assert.doesNotMatch(error.errors[0],/자시/);
    const {csv,xlsx} = timedRoster(['이른 '+name,'늦은 '+name,'모름','이른 '+name],6,date);
    const result = parseRoster(csv);
    assert.deepEqual(parseRosterRows(readRosterFile(xlsx).rows),result);
    assert.deepEqual(result.errors,[]);
    assert.deepEqual(result.people.slice(0,2).map(p => p.timeBranch),values);
    assert.deepEqual(result.timeLabels,[...labels,'시간 모름',labels[0]]);
    assert.equal(result.people[2].noTime,true);
    assert.deepEqual(result.duplicates,[[2,5]]);
    for (const p of result.people) assert.ok(!('timeLabel' in p) && !('time' in p));
    const books = await buildMemberReports({targetYear:2027,tojeongYear:2026},result.people.slice(0,2),{y:2026,m:12,d:26});
    assert.notEqual(memberReports(books[0]).book,memberReports(books[1]).book);
  }
  const summer = parseRoster(timedRoster(['자시','이른 자시','이른 묘시','묘시','진시'],5,'1988-07-01').csv);
  assert.deepEqual(summer.sourceLines,[2,5,6]);
  assert.deepEqual(summer.timeLabels,['자시 · 00:30~02:30','묘시 · 06:30~08:30','진시 · 08:30~10:30']);
  assert.equal(summer.errors.length,2);
});

test('명단 숫자 시각은 하루의 모든 정분을 보존하고 다음 분으로 반올림하지 않는다', () => {
  const minutes = Array.from({ length:1440 }, (_, i) => i);
  const times = minutes.flatMap(i => [Number((i/1440).toPrecision(15)), (i*60+59)/86400]);
  const { rows } = readRosterFile(timedRoster(times).xlsx);
  const pad = v => String(v).padStart(2,'0');
  assert.equal(rows.length, times.length + 1);
  for (const i of minutes) {
    const expected = pad(Math.floor(i/60))+':'+pad(i%60);
    assert.equal(rows[1+i*2].fields.at(-1), expected, expected+' 정분');
    assert.equal(rows[2+i*2].fields.at(-1), expected, expected+' 59초');
  }
});

test('명단 숫자 시각과 텍스트는 같은 분·중복 행·가족 운세책을 만든다', async () => {
  const texts = ['00:00:00','00:59:59','01:29:45','01:30:00','14:30:32','23:59:59'];
  const serials = texts.map(text => text.split(':').reduce((n,v) => n*60+Number(v),0)/86400);
  for (const width of [5,6]) {
    const read = times => parseRosterRows(readRosterFile(timedRoster(times,width).xlsx).rows);
    const csv = parseRoster(timedRoster(texts,width).csv);
    const numeric = read(serials);
    assert.deepEqual(csv.people.map(p => p.time),texts.map(t => t.slice(0,5)));
    assert.deepEqual(numeric, csv);
    assert.deepEqual(read(texts), csv);
    assert.deepEqual(read(['23:59:59',serials.at(-1),0]).duplicates, [[2,3]]);
    assert.equal(read([1-Number.EPSILON]).people[0].time,'23:59');
    const bad = read([-0.1,1,'24:00','23:59:60']);
    assert.equal(bad.people.length,0);
    assert.equal(bad.errors.length,4);
    bad.errors.forEach((error,i) => assert.match(error, new RegExp(`^${i+2}행 .*HH:MM`)));
    const books = await buildMemberReports({targetYear:2027,tojeongYear:2026},
      [csv.people.at(-1),numeric.people.at(-1)],{y:2026,m:12,d:26});
    const book = memberReports(books[0]).book;
    assert.match(book,/23:59/);
    assert.equal(memberReports(books[1]).book,book);
  }
});

test('한국어 엑셀이 저장한 EUC-KR CSV도 읽는다', () => {
  // "홍길동,1990-05-17,양력,,남,모름"의 CP949 바이트
  const hex = 'c8abb1e6b5bf2c313939302d30352d31372cbee7b7c22c2cb3b22cb8f0b8a7';
  const bytes = Uint8Array.from(hex.match(/../g), h => parseInt(h, 16));
  const parsed = parseRoster(readRosterFile(bytes).text);
  assert.deepEqual(parsed.people.map(p => [p.name, p.gender, p.noTime]), [['홍길동', 'M', true]]);
});

test('6월에 구매한 선택권은 7월에 등록해도 2027년판과 선택한 토정비결을 유지한다', async () => {
  const june = { y: 2027, m: 6, d: 30 }, july = { y: 2027, m: 7, d: 1 };
  const input = { productId: 'bundle', quantity: 2, targetYear: 2027, tojeongYear: 2028 };
  const { report } = await buildOrderReport(input, june);
  await assert.rejects(buildOrderReport(input, july), /연도/);
  const people = parseRoster('첫째,1990-05-17,양력,여,모름').people;
  const [member] = await buildMemberReports({ ...report.normalized, createdAt: Date.parse('2027-06-30T23:59:59+09:00') }, people, july);
  const { book } = memberReports(member);
  assert.match(book, /<h2>2027년 운세<\/h2>/);
  assert.match(book, /2028년/);
});

test('2명 이상 묶음은 대상 없이 선택권 주문이 되고, 등록한 사람마다 구매 연도의 운세책을 만든다', async () => {
  const today = todayKST();
  const input = { productId: 'bundle', quantity: 20, targetYear: bundleYear(today), tojeongYear: today.y };
  const { report, price } = await buildOrderReport(input, today);
  assert.deepEqual([price.total, report.credits, report.normalized.quantity, report.normalized.tojeongYear], [15840, true, 20, today.y]);
  await assert.rejects(buildOrderReport({ ...input, quantity: BUNDLE_MAX_QUANTITY + 1 }, today), /1~100명/);
  await assert.rejects(buildOrderReport({ ...input, tojeongYear: today.y - 1 }, today), /토정비결/);
  const people = parseRoster('첫째,1990-05-17,양력,여,모름\n둘째,1993-06-21,양력,남,묘시').people;
  const order = { targetYear: bundleYear(today), tojeongYear: today.y, createdAt: Date.now() };
  const members = await buildMemberReports(order, people, today);
  for (const [i, m] of members.entries()) {
    const parts = memberReports(m);
    assert.deepEqual(Object.keys(parts), ['book']);
    assert.ok(parts.book.includes('<h1>' + people[i].name + '의 운세</h1>'));
    for (const id of ['part-1', 'part-2', 'part-3', 'part-4']) assert.ok(parts.book.includes(`id="${id}"`), id);
  }
  await assert.rejects(buildMemberReports(order, [{ ...people[0], name: '' }, people[1]], today), e => e.status === 400 && /^1번째 사람 · 이름/.test(e.message));
  // 해가 바뀐 뒤 등록해도 구매한 신년운세 연도로 만든다.
  const later = { y: today.y + 1, m: 1, d: 5 };
  const [kept] = await buildMemberReports(order, [people[0]], later);
  assert.match(memberReports(kept).book, new RegExp(`<h2>${bundleYear(today)}년 운세</h2>`));
});

async function creditFixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fortune-credits-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const config = { enabled: true, mode: 'sandbox', origin: 'https://fortune.example', clientId: 'S2_credit_test', secretKey: 'credit-key', directory: dir, methods: ['card'] };
  const payments = new Map();
  const gateway = {
    async lookup(tid) { return payments.get(tid); },
    async approve(tid) { const p = { ...payments.get(tid), status: 'paid' }; payments.set(tid, p); return p; },
    async netCancel() { return {}; },
  };
  const store = createOrderStore(dir);
  const service = createCommerceService({ config, store, gateway });
  async function pay(order, tid) {
    const p = { resultCode: '0000', tid, orderId: order.id, amount: order.amount, balanceAmt: order.amount, currency: 'KRW', ediDate: '2026-12-01T12:00:00+09:00', status: 'ready' };
    p.signature = sha256(`${p.tid}${p.amount}${p.ediDate}${config.secretKey}`);
    payments.set(tid, p);
    const auth = { orderId: order.id, tid, amount: String(order.amount), clientId: config.clientId, authToken: 'auth-' + tid, authResultCode: '0000' };
    auth.signature = sha256(`${auth.authToken}${auth.clientId}${auth.amount}${config.secretKey}`);
    await service.callback(auth, order.state);
  }
  return { config, store, service, gateway, pay };
}

test('선택권 주문: 결제 후 한 명씩·명단으로 등록할 때마다 선택권이 줄고 초과·타인·미결제 등록을 막는다', async t => {
  const { service, pay } = await creditFixture(t);
  const today = todayKST();
  const buy = { productId: 'bundle', quantity: 3, targetYear: bundleYear(today), tojeongYear: today.y + 1, purchaseConsent: true, people: [{ name: '무시' }] };
  const order = await service.create(buy, 'buyer');
  assert.deepEqual([order.amount, order.credits, order.quantity, order.members, order.reports], [2970, true, 3, undefined, undefined]);
  assert.equal((await service.create(buy, 'buyer')).id, order.id, '결제 전 중복 클릭은 같은 주문을 이어 쓴다');
  const people = parseRoster('하나,1990-05-17,양력,여,모름\n둘,1991-06-18,양력,남,14:30\n셋,1992-07-19,음력,,여,묘시').people;
  await assert.rejects(service.addMembers(order.id, 'buyer', { people: people.slice(0, 1), privacyConsent: true }), e => e.status === 402);
  await pay(order, 'CREDIT_TID_1');
  await assert.rejects(service.addMembers(order.id, 'other', { people: people.slice(0, 1), privacyConsent: true }), e => e.status === 404);
  await assert.rejects(service.addMembers(order.id, 'buyer', { people: people.slice(0, 1) }), /동의/);
  assert.match(parseRoster('첫째,1929-01-01,양력,여,모름').errors[0], /1930년/);
  assert.equal(parseRoster('첫째,1930-01-01,양력,여,모름').people.length, 1);
  await assert.rejects(service.addMembers(order.id, 'buyer', { people: [{ ...people[0], y: 1929 }], privacyConsent: true, firstIndex: 1 }),
    e => e.status === 400 && /1930년/.test(e.message));
  const first = await service.addMembers(order.id, 'buyer', { people: people.slice(0, 1), privacyConsent: true, firstIndex: 1 });
  assert.deepEqual(first, { added: [{ index: 1, name: '하나' }], quantity: 3, remaining: 2 });
  await assert.rejects(service.addMembers(order.id, 'buyer', { people: [...people, people[0]].slice(0, 3), privacyConsent: true, firstIndex: 2 }), e => e.status === 409 && /남은 선택권은 2개/.test(e.message));
  await assert.rejects(service.addMembers(order.id, 'buyer', { people: [{ ...people[1], d: 31, m: 2 }], privacyConsent: true, firstIndex: 2 }), /31일/);
  const rest = await service.addMembers(order.id, 'buyer', { people: people.slice(1), privacyConsent: true, firstIndex: 2 });
  assert.deepEqual(rest.added.map(m => m.index), [2, 3]);
  assert.equal(rest.remaining, 0);
  await assert.rejects(service.addMembers(order.id, 'buyer', { people: people.slice(0, 1), privacyConsent: true }), /남은 선택권이 없습니다/);
  const view = await service.get(order.id, 'buyer');
  assert.deepEqual([view.remaining, view.members.map(m => m.name)], [0, ['하나', '둘', '셋']]);
  const [listed] = await service.list('buyer');
  assert.deepEqual([listed.used, listed.remaining], [3, 0]);
  const full = await service.get(order.id, 'buyer', true);
  const second = await service.member(full, 2);
  assert.match(memberReports(second).book, /<h1>둘의 운세<\/h1>/);
  assert.deepEqual([second.targetYear, second.tojeongYear], [buy.targetYear, buy.tojeongYear]);
  const old = await service.member({ members:[{ name:second.name, content:second.content }] }, 1);
  assert.equal(old.content, second.content);
  assert.deepEqual([old.targetYear, old.tojeongYear], [undefined, undefined]);
  await assert.rejects(service.member(full, 4), e => e.status === 404);
  const next = await service.create(buy, 'buyer');
  assert.notEqual(next.id, order.id, '이미 결제한 선택권 주문을 새 구매로 재사용하지 않는다');
});

test('동시에 올린 두 명단은 남은 선택권을 넘겨 저장되지 않는다', async t => {
  const { service, pay } = await creditFixture(t);
  const order = await service.create({ productId: 'bundle', quantity: 2, targetYear: bundleYear(todayKST()), purchaseConsent: true }, 'buyer');
  await pay(order, 'CREDIT_TID_2');
  const person = parseRoster('동시,1990-05-17,양력,여,모름').people[0];
  const results = await Promise.allSettled([1, 2, 3].map(i => service.addMembers(order.id, 'buyer', { people: [{ ...person, name: '동시' + i }], privacyConsent: true, firstIndex: i })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 2);
  assert.deepEqual((await service.get(order.id, 'buyer')).members.map(m => m.index), [1, 2]);
});

test('같은 주문의 등록 시작 순번은 한 번만 소비하고 새로 확인한 동명이인은 허용한다', async t => {
  const { service, pay } = await creditFixture(t);
  const order = await service.create({ productId: 'bundle', quantity: 5, targetYear: bundleYear(todayKST()), purchaseConsent: true }, 'buyer');
  await pay(order, 'CREDIT_TID_REPLAY');
  const p = parseRoster('가상별,1993-06-07,양력,여,모름').people[0];
  const add = request => service.addMembers(order.id, 'buyer', request);
  const first = { people: [p], privacyConsent: true, firstIndex: 1 };
  await assert.rejects(add({ ...first, firstIndex: undefined }), e => e.status === 409);
  const attempts = await Promise.allSettled([add(first), add(first), add({ ...first, people: [{ ...p, name: '다른 탭' }] })]);
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter(a => a.reason?.status === 409).length, 2);
  await assert.rejects(add(first), e => e.status === 409);
  assert.equal((await service.get(order.id, 'buyer')).remaining, 4);
  const batch = { ...first, people: [p, { ...p, y: 1992 }], firstIndex: 2 };
  const warning = await add(batch).catch(e => e);
  assert.equal(warning.status, 409);
  assert.deepEqual(warning.repeatMembers.positions, [1]);
  const repeatConfirmation = warning.repeatMembers.confirmation;
  assert.equal((await service.get(order.id, 'buyer')).remaining, 4);
  await assert.rejects(add({ ...batch, people:[p], repeatConfirmation }), e => e.repeatMembers?.positions[0] === 1);
  await add({ ...batch, repeatConfirmation });
  await assert.rejects(add({ ...batch, repeatConfirmation }), e => e.status === 409);
  assert.equal((await service.get(order.id, 'buyer')).remaining, 2);
  const next = { ...first, firstIndex:4 };
  const again = await add({ ...next, repeatConfirmation }).catch(e => e);
  assert.notEqual(again.repeatMembers.confirmation, repeatConfirmation);
  assert.equal((await add({ ...next, repeatConfirmation: again.repeatMembers.confirmation })).remaining, 1);
});

test('같은 명단의 양력·음력 중복은 원본 행으로 알리고 직접 API에서도 확인 전에는 차감하지 않는다', async t => {
  const { service, pay } = await creditFixture(t);
  const order = await service.create({ productId:'bundle', quantity:4, targetYear:bundleYear(todayKST()), purchaseConsent:true }, 'buyer');
  await pay(order, 'CREDIT_SAME_BATCH');
  const parsed = parseRoster(['이름,생년월일,양력/음력,윤달,성별,태어난 시각',
    '가람,1990-05-17,양력,,여,모름', '', '가람,1990-04-23,음력,평달,여,모름',
    '가람,1990-04-23,음력,평달,여,12:00', '구름,1990-04-23,음력,평달,여,모름'].join('\n'));
  assert.deepEqual(parsed.duplicates, [[2, 4]]);
  const post = body => service.addMembers(order.id, 'buyer', { firstIndex:1, privacyConsent:true, people:parsed.people.slice(0,2), ...body });
  const warning = await post({}).catch(e => e);
  assert.equal(warning.status, 409);
  assert.deepEqual(warning.repeatMembers.positions, [1, 2]);
  assert.equal(warning.repeatMembers.withinBatch, true);
  await assert.rejects(post({ confirmedDuplicates:[[2, 4]] }), { status:409 });
  await assert.rejects(post({ people:parsed.people.slice(0,3), repeatConfirmation:warning.repeatMembers.confirmation }), { status:409 });
  assert.equal((await service.get(order.id, 'buyer')).remaining, 4);
  assert.equal((await post({ confirmedDuplicates:[[1, 2]] })).remaining, 2);
  await assert.rejects(post({ firstIndex:3, confirmedDuplicates:[[1, 2]] }), e => e.status === 409 && !e.repeatMembers.withinBatch);
  const mixed = await post({ firstIndex:3 }).catch(e => e);
  assert.equal((await post({ firstIndex:3, repeatConfirmation:mixed.repeatMembers.confirmation })).remaining, 0);
});

test('명단 등록 API는 최대 인원 명단을 한 번에 받고, 템플릿은 쿠키 없이 내려받는다', async t => {
  const { config, store, gateway, service, pay } = await creditFixture(t);
  const router = createCommerceRouter({ config, store, gateway });
  const server = router.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const xlsx = await fetch(url + '/roster-template.xlsx');
  assert.equal(xlsx.status, 200);
  assert.equal(xlsx.headers.get('set-cookie'), null);
  assert.match(xlsx.headers.get('content-disposition'), /xlsx/);
  assert.equal(readRosterFile(new Uint8Array(await xlsx.arrayBuffer())).rows.length, 1 + ROSTER_EXAMPLES.length);
  const token = 'a'.repeat(64), owner = sha256(token);
  const order = await service.create({ productId: 'bundle', quantity: 100, targetYear: bundleYear(todayKST()), purchaseConsent: true }, owner);
  await pay(order, 'CREDIT_TID_3');
  const people = Array.from({ length: 100 }, (_, i) => ({ name: `참가자${i + 1}`, calendar: 'solar', leap: false, y: 1990, m: 5, d: 1 + (i % 28), gender: i % 2 ? 'M' : 'F', timeMode: 'exact', time: '14:30', noTime: false }));
  const headers = { 'content-type': 'application/json', origin: config.origin, cookie: `fortune_buyer=${token}` };
  const body = JSON.stringify({ people, privacyConsent: true, firstIndex: 1 });
  const response = await fetch(`${url}/orders/${order.id}/members`, { method: 'POST', headers, body });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).remaining, 0);
  const bad = await fetch(`${url}/orders/${order.id}/pdf-zip?from=3&to=101`, { headers: { ...headers, accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } });
  assert.equal(bad.status, 404);
  assert.match(await bad.text(), /<!doctype html>.*PDF로 받을 사람/s);
});

test('선택권 조언 이력은 새로 등록한 동일인만 대조하고 대기 강화판의 원고를 갱신한다', async t => {
  const { service, store, config, pay } = await creditFixture(t);
  config.questions = true;
  const owner = 'family-buyer', today = todayKST();
  const person = { name:'가람', calendar:'solar', gender:'M', noTime:true, y:1990, m:5, d:17 };
  const request = { productId:'love', people:[person], privacyConsent:true, purchaseConsent:true, confirmedAmount:990, start:isoDate(today) };
  const pending = await service.create(request, owner);
  const group = await service.create({ productId:'bundle', quantity:3, targetYear:bundleYear(today), purchaseConsent:true }, owner);
  await pay(group, 'FAMILY');
  // 지문 없는 구판은 이름이 같아도 원고를 읽거나 대조에 넣지 않는다.
  await store.addMembers(group.id, 0, [{ name:person.name, content:'legacy' }], Date.now());
  assert.equal((await service.payment(pending.id, owner)).amount, 990);
  const added = await service.addMembers(group.id, owner, { firstIndex:2, privacyConsent:true, people:[{ ...person, name:'다름' }, person] });
  const visible = [added, await service.get(group.id, owner), await service.list(owner), await service.members(group)];
  assert.doesNotMatch(JSON.stringify(visible), /namedKey|memberKeys|adviceHistory/);
  await assert.rejects(service.payment(pending.id, owner), { status:409, refreshReading:true });
  const actual = store.member, reads = [];
  store.member = (id, index) => { reads.push(index); return actual(id, index); };
  const refreshed = await service.create(request, owner);
  assert.deepEqual(reads, [3]);
  assert.equal(refreshed.id, pending.id);
  assert.equal(refreshed.adviceHistory, sha256(JSON.stringify([group.id + ':3'])));
  const member = await actual(group.id, 3);
  assert.ok(!('namedKey' in member));
  const expected = renderReading(normalizeReading(request, today), today, undefined, false, [memberReports(member).book]);
  assert.equal(sha256(refreshed.reports.book), sha256(expected.reports.book));
  assert.equal((await service.payment(refreshed.id, owner)).amount, 990);
  const single = await service.create({ ...request, productId:'bundle', targetYear:bundleYear(today) }, owner);
  assert.equal(single.status, 'PENDING', '선택권은 개별 구매 권리를 바꾸지 않는다');
  assert.notEqual(single.id, group.id);
  assert.deepEqual(reads, [3, 3]);
});

test('부분환불은 유효한 결제 잔액이 충당하는 선택권만 열고 기존 책과 원결제 수량을 보존한다', async t => {
  const { service, pay, gateway, store } = await creditFixture(t);
  const input = { productId:'bundle', quantity:3, targetYear:bundleYear(todayKST()), purchaseConsent:true };
  const order = await service.create(input, 'buyer');
  await pay(order, 'CREDIT_PARTIAL');
  const { id } = order;
  const add = firstIndex => service.addMembers(id, 'buyer', { firstIndex, privacyConsent:true, people:[
    { name:'검증'+firstIndex, gender:'F', calendar:'solar', y:1990, m:5, d:17+firstIndex, noTime:true },
  ] });
  await add(1);
  const first = await service.member(order, 1);
  const payment = await gateway.lookup('CREDIT_PARTIAL');
  let balanceAmt = 1980;
  gateway.lookup = async () => ({ ...payment, status:'partialCancelled', balanceAmt });
  const detail = await service.get(id, 'buyer');
  assert.deepEqual([detail.status, detail.partialRefund, detail.balanceAmount, detail.quantity, detail.usableQuantity,
    detail.remaining], ['PAID', true, 1980, 3, 2, 1]);
  assert.deepEqual(await service.member(await service.get(id, 'buyer', true), 1), first);
  assert.equal((await service.list('buyer'))[0].remaining, 1);
  assert.equal((await add(2)).remaining, 0);
  await assert.rejects(add(3), /남은 선택권/);
  const totals = Object.values((await store.get(id)).settlement.days);
  assert.equal(totals.reduce((n,r)=>n+r.approved,0),2970);
  assert.equal(totals.reduce((n,r)=>n+r.refunded,0),990);
  for (balanceAmt of [1981, 1500, 990, -1, '990']) {
    const held = await service.get(id, 'buyer');
    assert.deepEqual([held.status,held.reason,held.canPay,held.remaining],['REVIEW','refund_review',false,undefined]);
    await assert.rejects(add(3), { status:402, reason:'refund_review' });
    await assert.rejects(service.get(id, 'buyer', true), { status:402, reason:'refund_review' });
    await assert.rejects(service.create(input,'buyer'), { status:409, creditOrder:id, reason:'refund_review' });
    assert.equal((await store.members(id)).length, 2);
  }
  gateway.lookup = async () => ({ ...payment, status:'partialCancelled', balanceAmt:1980, orderId:'other' });
  await assert.rejects(service.get(id, 'buyer', true), { status:409 });
  gateway.lookup = async () => ({ ...payment, status:'cancelled', balanceAmt:0 });
  assert.equal((await service.get(id, 'buyer')).status, 'CANCELLED');
  await assert.rejects(service.get(id, 'buyer', true), { status:402 });
});

test('검증하던 PG 금액이 달라지면 선택권 주문을 보류하고 같은 결제 재시도도 막는다', async t => {
  const { service, pay, gateway, store } = await creditFixture(t);
  const input = { productId:'bundle', quantity:2, targetYear:bundleYear(todayKST()), purchaseConsent:true };
  const order = await service.create(input, 'buyer');
  await pay(order, 'CREDIT_HELD');
  const original = await gateway.lookup('CREDIT_HELD');
  gateway.lookup = async () => ({ ...original, amount: 1 });
  await assert.rejects(service.get(order.id, 'buyer'), { status:409, reason:'payment_review' });
  const [held] = await service.list('buyer');
  assert.deepEqual([held.status, held.remaining, held.canPay], ['REVIEW', undefined, false]);
  await assert.rejects(service.create(input, 'buyer'), { status:409, creditOrder:order.id });
  await assert.rejects(service.payment(order.id, 'buyer'), { status:409, reason:'payment_review', creditOrder:order.id });
  gateway.lookup = async () => original;
  assert.equal((await service.get(order.id, 'buyer')).remaining, 2);
  const days = (await store.get(order.id)).settlement.days;
  assert.deepEqual(Object.values(days), [{ approved:1980, refunded:0 }]);
});
