import { gzipSync, gunzipSync } from 'node:zlib';
import { setImmediate as yieldToServer } from 'node:timers/promises';
import { fortuneProduct, purchasePrice } from '../domain/fortune-products.js';
import { createFortuneReport, PurchaseError } from './fortune-report.js';

export async function buildOrderReport(input, today) {
  const price = purchasePrice(fortuneProduct(input.productId), input.quantity);
  if (!price) throw new PurchaseError('구매 수량을 확인해 주세요.');
  if (price.quantity === 1) return { report:createFortuneReport(input, today), price };
  if (!Array.isArray(input.people) || input.people.length !== price.quantity) throw new PurchaseError('구매 수량과 명단 인원이 일치해야 합니다.');
  const members = [], people = [];
  let report;
  for (const [index, person] of input.people.entries()) {
    try {
      if (typeof person?.name !== 'string' || !person.name.trim() || person.name.trim().length > 12) throw new PurchaseError('이름은 1~12자로 입력해 주세요.');
      report = createFortuneReport({ ...input, people:[person] }, today);
    } catch (error) {
      if (error instanceof PurchaseError) throw new PurchaseError(`${index + 1}번째 사람 · ${error.message}`, error.status);
      throw error;
    }
    people.push(report.normalized.people[0]);
    members.push({ name:people.at(-1).name, content:gzipSync(JSON.stringify(report.reports)).toString('base64') });
    await yieldToServer();
  }
  return { price, report:{ product:report.product, title:`내 운세 3종 묶음 · ${price.quantity}명`, normalized:{ ...report.normalized, people }, members } };
}

export function memberReports(member) {
  return JSON.parse(gunzipSync(Buffer.from(member.content, 'base64')).toString());
}
