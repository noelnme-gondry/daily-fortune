// db4655f · 2026 fixed inputs and unmodified overlap definitions.
// Retain the per-group acceptance checks in check-readings separately.
const baseline = [
  ['일간 14일 scene',57,153300], ['일간 14일 action',57,153300],
  ['일간 14일 similar',795,153300], ['일간 14일 basis',3,153300],
  ['일간 근거 문장 exact',1514,153300], ['일간 근거 문장 intent',1514,153300],
  ['일간 근거',89563,153300],
  ['주간 도입·행동 조합',20,21840],
  ['주간 해석',5462,20160], ['월간 해석',5051,8820],
  ['주간 해석 문장 exact',221,20160], ['주간 해석 문장 intent',221,20160],
  ['주간 해석 문장 calendar',1742,20160],
  ['월간 해석 문장 exact',215,8820], ['월간 해석 문장 intent',1626,8820],
  ['월간 해석 문장 calendar',1348,8820],
];
export function compareReadings(totals,samples,review) {
  return baseline.map(([key,limit,n])=>{
    const row=totals.get(key) ?? samples.get(key) ?? review.get(key);
    const comparable=row?.n===n && Number.isInteger(row.hits) && row.hits>=0;
    const label=review.has(key) ? key+' 절 앞 9음절' : key;
    return {key,label,limit,n,hits:row?.hits,actualN:row?.n,
      status:!comparable?'MISSING':row.hits>limit?'REGRESSION':'OK'};
  });
}
