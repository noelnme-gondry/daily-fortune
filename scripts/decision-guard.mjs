// FOR-027 paired synthetic panels. Do not compare different populations
// against a fixed count. The per-person 14-day limit also covers new seeds.
const prior={
  fixed:{day:[564,3920],week:[191,1572],month:[80,1679],calendar:[24,891]},
  reserve:{day:[508,3920],week:[228,1569],month:[67,1680],calendar:[14,916]},
};
export function decisionFailures(stats,worst,panel) {
  const failures=[];
  for (const k of ['14day-person','14day-zodiac']) {
    if (!worst[k]?.n || worst[k].hits/worst[k].n>0.05) failures.push(k);
  }
  const cap=(name,[hits,n])=>{
    const row=stats[name];
    if (!row?.n || row.hits*n>hits*row.n) failures.push(name);
  };
  const baseline=prior[panel];
  for (const kind of ['day','week','month']) {
    for (const key of ['inconsistent','generic']) {
      const name=kind+' '+key;
      if (stats[name]?.hits) failures.push(name);
    }
    if (!baseline) continue;
    cap(kind+' different evidence same decision',baseline[kind]);
    cap(kind+' same decision calendar action',kind==='week'?baseline.calendar:[0,1]);
  }
  return failures;
}
