// 실적 집계만 입력받아 첫 구매 캠페인과 가격 가설을 검토한다. 광고·결제 API와 연결하지 않는다.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const count = n => Number.isSafeInteger(n) && n >= 0;
const won = n => Math.round(n * 100) / 100;
function metrics(row) {
  const { visitors, first, approved, refunds, fees, fulfilment, spend } = row;
  if (![visitors, first, approved, refunds, fees, fulfilment, spend].every(count) ||
      !visitors || first > visitors || refunds > approved) throw new Error('Invalid totals');
  const income = approved - refunds - fees - fulfilment;
  const net = income - spend;
  return { visitors, first, rate:first / visitors, income, spend, net, perVisitor:won(net / visitors) };
}

export function reviewCampaign({ baseline, variant, minExtra, costLimit, targetMargin, dailyCap, days, settled }) {
  if (![minExtra,costLimit,targetMargin,dailyCap,days].every(count) || !days || !minExtra) throw new Error('Invalid limits');
  const a = metrics(baseline), b = metrics(variant);
  const scale = b.visitors / a.visitors;
  const extra = b.first - a.first * scale;
  const incrementalCost = b.spend - a.spend * scale;
  const incrementalProfit = b.net - a.net * scale;
  const cost = extra > 0 ? Math.max(0, incrementalCost) / extra : null;
  const maxCost = b.first ? Math.max(0, Math.min(costLimit, b.income / b.first - targetMargin)) : 0;
  const reasons = [];
  if (settled !== true) reasons.push('awaiting_refunds_or_attribution');
  if (extra < minExtra) reasons.push('too_few_incremental_buyers');
  if (b.spend > dailyCap * days || !count(variant.peakDailySpend) ||
      variant.peakDailySpend > dailyCap || variant.peakDailySpend > b.spend ||
      variant.peakDailySpend * days < b.spend) reasons.push('budget');
  if (cost === null || cost > maxCost || maxCost <= 0) reasons.push('acquisition_cost');
  if (incrementalProfit <= 0 || b.net < targetMargin * b.first) reasons.push('net_contribution');
  return { baseline:a, variant:b, extra:won(extra), cost:cost === null ? null : won(cost),
    maxCost:won(maxCost), incrementalProfit:won(incrementalProfit), reasons, review:reasons.length ? 'hold' : 'review_sample_and_controls' };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const input = JSON.parse(await readFile(process.argv[2], 'utf8'));
    console.log(JSON.stringify(reviewCampaign(input), null, 2));
  } catch {
    console.error('캠페인 집계와 한도를 확인하세요. docs/january-buyers.md 참고');
    process.exitCode = 1;
  }
}
