import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { reviewCampaign } from '../scripts/campaign-review.mjs';

const example = JSON.parse(readFileSync(new URL('../docs/campaign-example.json', import.meta.url), 'utf8'));
test('광고·제휴비는 추가 첫 구매자로 나누며 대조군 규모를 보정한다', () => {
  const report = reviewCampaign(example);
  assert.deepEqual([report.extra,report.cost,report.incrementalProfit],[10,500,3500]);
  assert.deepEqual(report.reasons,['awaiting_refunds_or_attribution']);
  const doubled = Object.fromEntries(Object.entries(example.baseline).map(([k,v])=>[k,v*2]));
  assert.equal(reviewCampaign({ ...example, baseline:doubled }).cost,500);
  assert.equal(reviewCampaign({ ...example, settled:true }).review,'review_sample_and_controls');
});
test('전면 할인에 따른 손실과 한도 초과, 추가 고객이 없는 광고는 보류한다', () => {
  const run = variant => reviewCampaign({ ...example, settled:true, variant:{ ...example.variant,...variant } });
  assert.ok(run({ approved:15000 }).reasons.includes('net_contribution'));
  assert.ok(run({ peakDailySpend:1200 }).reasons.includes('budget'));
  assert.equal(run({ first:20 }).cost,null);
  assert.throws(()=>run({ refunds:50000 }));
  assert.throws(()=>run({ visitors:0 }));
});
