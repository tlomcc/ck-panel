const test=require('node:test'),assert=require('node:assert/strict');
const usage=require('../token-usage.js');
function sample(calls,input,cache,date='2026-11-04'){
  const totals={...usage.empty(),calls,input_tokens:input,cache_read_tokens:cache,output_tokens:calls*5,input_known_calls:calls,output_known_calls:calls,cache_known_calls:calls,cache_rate_input_tokens:input,cache_rate_read_tokens:cache,cache_rate_calls:calls};
  return {ok:true,timezone:'Asia/Shanghai',tracking_since:Date.parse('2026-11-04T00:00:00+08:00')/1000,period:{mode:'month',month:'2026-11'},totals,daily:[{date,...totals}],breakdown:[{kind:'chat',...totals},{kind:'keepalive',...usage.empty()}]};
}
test('combined cache rate is weighted by input tokens',()=>{
  const value=usage.combine([{id:'us',data:sample(1,100,100)},{id:'cn',data:sample(9,900,0)}]);
  assert.equal(value.totals.calls,10);assert.equal(usage.metric(value.totals,'cache_rate'),'10.00%');assert.equal(value.daily[0].calls,10);
});
test('missing values stay distinct from reported zero and no history',()=>{
  const value={...usage.empty(),calls:2};
  assert.equal(usage.metric(value,'input_tokens'),'—');value.input_known_calls=2;
  assert.equal(usage.metric(value,'input_tokens'),'0');assert.equal(usage.metric(value,'calls',false),'—');
  assert.equal(usage.metric(usage.empty(),'input_tokens'),'0');assert.equal(usage.metric(usage.empty(),'cache_rate'),'—');
});
test('an unavailable server adds no invented zero record',()=>{
  const value=usage.combine([{id:'us',data:sample(3,300,100)},{id:'cn',error:'unavailable'}]);
  assert.equal(value.totals.calls,3);assert.equal(value.covered,true);
  assert.equal(usage.combine([{id:'cn',error:'unavailable'}]).covered,false);
});
test('daily rows are merged by day and ordered newest first',()=>{
  const value=usage.combine([{data:sample(1,100,20,'2026-11-03')},{data:sample(2,200,80,'2026-11-04')}]);
  assert.deepEqual(value.daily.map(d=>d.date),['2026-11-04','2026-11-03']);
  assert.equal(value.daily.reduce((n,d)=>n+d.input_tokens,0),value.totals.input_tokens);
});
test('keepalive calls are included once in the total and exposed separately',()=>{
  const data=sample(10,1000,900);data.breakdown[0].calls=7;data.breakdown[1].calls=3;
  const value=usage.combine([{data}]);assert.equal(value.totals.calls,10);assert.equal(value.keepalive,3);
});
test('invalid or incomplete payloads cannot look like a valid empty period',()=>{
  assert.equal(usage.valid({ok:true}),false);const data=sample(1,100,50);delete data.totals.output_tokens;
  assert.equal(usage.valid(data),false);const bad=sample(1,100,50);bad.totals.calls=-1;assert.equal(usage.valid(bad),false);
});
test('date boundaries are always in Shanghai regardless of device timezone',()=>{
  assert.equal(usage.day(new Date('2026-12-31T16:01:00Z')),'2027-01-01');
  assert.equal(usage.day(new Date('2026-10-31T15:59:00Z')),'2026-10-31');
});
test('month helpers format, step across year boundaries, list descending, and clamp',()=>{
  assert.equal(usage.formatMonth('2026-12'),'2026年12月');
  assert.equal(usage.formatMonth('2026-01'),'2026年01月');
  assert.equal(usage.shiftMonth('2026-12',-1),'2026-11');
  assert.equal(usage.shiftMonth('2026-01',-1),'2025-12');
  assert.equal(usage.shiftMonth('2026-12',1),'2027-01');
  assert.deepEqual(usage.monthList('2026-11','2026-12'),['2026-12','2026-11']);
  assert.deepEqual(usage.monthList('2025-11','2026-02'),['2026-02','2026-01','2025-12','2025-11']);
  assert.deepEqual(usage.monthList('2027-05','2026-12'),['2026-12']);
  assert.equal(usage.monthList('1970-01','2026-12').length,240);
  assert.equal(usage.clampMonth('2026-10','2026-11','2026-12'),'2026-11');
  assert.equal(usage.clampMonth('2027-01','2026-11','2026-12'),'2026-12');
  assert.equal(usage.clampMonth('bad','2026-11','2026-12'),'2026-12');
  assert.equal(usage.clampMonth('2026-11','2026-11','2026-12'),'2026-11');
});
test('daily bars stack the two routes, while rates stay weighted',()=>{
  const sources=[{id:'us',data:sample(2,100,75)},{id:'cn',data:sample(5,200,75)}];
  const data=usage.combine(sources);
  for(const key of ['calls','input_tokens','output_tokens','cache_read_tokens']){
    const chart=usage.trendData(data,sources,key,'');
    const day=chart.days[0];
    assert.equal(day.value,day.us+day.cn);
    assert.equal(chart.selected,0);
    assert.ok(chart.scale.top>day.value);
  }
  const chart=usage.trendData(data,sources,'cache_rate','');
  assert.equal(chart.days[0].value,50);
  assert.equal(chart.scale.top,100);
});
test('a new series picks its highest day unless a date was selected',()=>{
  const us=sample(7,600,100),cn=sample(1,1000,300,'2026-11-03');
  const sources=[{id:'us',data:us},{id:'cn',data:cn}],data=usage.combine(sources);
  const chart=usage.trendData(data,sources,'calls','');
  assert.deepEqual(chart.days.map(d=>d.date),['2026-11-03','2026-11-04']);
  assert.equal(chart.days[0].us,null);
  assert.equal(chart.selected,1);
  const next=usage.trendData(data,sources,'input_tokens','2026-11-04');
  assert.equal(next.peak,0);
  assert.equal(next.selected,1);
});
test('missing, empty and zero trends have no artificial peak or range',()=>{
  const empty=usage.trendData(usage.combine([]),[],'calls','');
  assert.equal(empty.selected,-1);
  const us=sample(3,0,0);us.daily[0].output_known_calls=0;
  const sources=[{id:'us',data:us}],data=usage.combine(sources);
  for(const key of ['input_tokens','output_tokens','cache_rate']){
    const chart=usage.trendData(data,sources,key,'');
    assert.equal(chart.days[0].value,key==='input_tokens'?0:null);
    assert.equal(chart.peak,-1);
    assert.equal(chart.scale.top,0);
  }
});
test('tick intervals for counts are integers, including one call and large totals',()=>{
  for(const n of [1,2,3,4,7,11,100,135,632,89931,14402034,1000000000]){
    const scale=usage.chartScale(n,false);
    assert.ok(scale.top>n);
    assert.ok(scale.steps>=2&&scale.steps<=5);
    assert.ok(Number.isInteger(scale.top/scale.steps));
  }
});
