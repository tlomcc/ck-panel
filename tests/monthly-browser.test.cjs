const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),base='https://fixture.invalid';
async function boot(browser,width,height,dark){
 const p=await browser.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
 p.setDefaultTimeout(6500);
 await p.route('**/*',route=>{
  const u=new URL(route.request().url()),f=path.resolve(root,u.pathname.slice(1)||'index.html');
  return u.origin!==base||!f.startsWith(root+'/')||!fs.existsSync(f)?route.abort():route.fulfill({path:f});
 });
 await p.addInitScript({path:root+'/tests/fixtures/chat-recovery-boot.js'});
 await p.goto(base);await p.waitForFunction(()=>window.chatSessionsReady&&window.ckMonthly);
 await p.evaluate(dark=>{
  document.body.classList.toggle('dark',dark);window.reads=[];const original=fetch;
  window.fetch=async(input,opts)=>{
   const url=new URL(input,location.href);
   if(!url.pathname.endsWith('/ck/chat-monthly'))return original(input,opts);
   const month=url.searchParams.get('month');
   reads.push([month,opts.cache,!!opts.headers['x-api-key'],url.searchParams.has('key')]);
   if(window.offline||month&&month===window.failMonth)throw Error('offline');
   if(month===window.slow)await new Promise(resolve=>setTimeout(resolve,220));
   const months=window.empty?[]:Array.from({length:10},(_,i)=>'2026-'+String(i+3).padStart(2,'0'));
   return Response.json({ok:true,revision:window.revisionOverride||'one',...(month?{entry:{
    month,title:'山间小路与雨后茶园：把这一年的观察慢慢记录下来',overview:'观察新芽，比较不同的冲泡水温。',coverage_note:'仅依据留存记录整理。',
    reconstructed:month==='2026-03',unresolved:['采茶时间待定。'],
    sections:[{title:'山上的小路',text:'DEMO-'+month+'<img src=x onerror=alert(1)>\n\n'+'雨后，我们沿着石板路走到茶园。'.repeat(28),references:4,pasted:1}]
   }}:{months,covered_through:'2026-12-28'})});
  };
 },dark);return p;
}
async function open(p){await p.evaluate(()=>navTo('monthly'));await p.locator('#month-reading').waitFor();}
async function directory(p){if(await p.locator('#month-menu').isVisible()&&!await p.locator('#month-mobile-nav').evaluate(e=>e.open))await p.locator('#month-menu').click();}
async function choose(p,month){await directory(p);await p.locator('[data-month="2026-'+month+'"] .browse').click();await p.locator('#month-reading').waitFor();}
async function attach(p){await p.locator('#month-attach').click();await p.waitForFunction(()=>document.getElementById('month-draft').open&&!document.getElementById('month-send-draft').disabled);}
if(require.main===module)(async()=>{
 const b=await chromium.launch();
 try{
  for(const [width,height]of[[320,568],[390,844],[812,375],[1280,800]])for(const dark of[false,true]){
   const p=await boot(b,width,height,dark),q=s=>p.locator(s);
   assert.equal(await p.evaluate(()=>reads.length),0);
   const before=await p.evaluate(()=>JSON.stringify([chatMessages,chatCurrentSession().transportMessages,chatLoadConfig().system]));
   await q('#chat-input').fill('保留这个问题');await open(p);
   assert.equal(await q('#month-calendar .month-row').count(),10);assert.equal(await q('#month-sections img').count(),0);
   assert.deepEqual(await p.evaluate(()=>reads),[[null,'no-store',true,false],['2026-12','no-store',true,false]]);
   assert.equal(await q('#month-attach').isEnabled(),true);
   await choose(p,'03');assert.match(await q('#month-coverage').textContent(),/恢复/);await q('#month-toggle').click();
   await choose(p,'08');await q('#month-toggle').click();
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await q('#month-fold-all').click();assert.equal(await q('#month-sections details[open]').count(),0);
   await q('#month-fold-all').click();assert.equal(await q('#month-sections details[open]').count(),1);
   assert.equal(await p.evaluate(()=>Object.values(localStorage).some(text=>text.includes('DEMO-'))),false);
   if(process.env.REPORT_DIR)await p.screenshot({path:path.join(process.env.REPORT_DIR,width+'-'+dark+'.png'),fullPage:true});
   await attach(p);assert.equal(await q('#month-attachments .attachment').count(),2);
   assert.equal(await q('#month-message').inputValue(),'保留这个问题');
   assert.deepEqual(await p.evaluate(()=>chatDraftFiles.map(file=>file.id)),['month-2026-03','month-2026-08']);
   assert.equal(await p.evaluate(()=>JSON.stringify([chatMessages,chatCurrentSession().transportMessages,chatLoadConfig().system])),before);
   assert.equal(await p.evaluate(()=>__fixtureRequests.filter(x=>x.path.endsWith('/chat')).length),0);
   await q('#month-prompts button').first().click();await q('#month-prompts button').first().click();
   assert.equal((await q('#month-message').inputValue()).match(/请提炼/g).length,1);
   await q('#month-back').click();await attach(p);assert.equal(await q('#month-attachments .attachment').count(),2);
   await q('#month-attachments .remove').first().click();assert.equal(await p.evaluate(()=>chatDraftFiles.length),1);
   assert.match(await q('#month-attachments .preview').textContent(),/DEMO-2026-08/);
   if(width===390&&!dark){
    await p.evaluate(()=>{const send=document.getElementById('month-send-draft');send.click();send.click();});
    await p.waitForFunction(()=>__fixtureRequests.filter(r=>r.path.endsWith('/chat')).length===1);
    const body=await p.evaluate(()=>__fixtureRequests.find(r=>r.path.endsWith('/chat')).body),history=JSON.parse(before);
    assert.match(body.text,/保留这个问题/);assert.match(body.text,/请提炼主要进展/);assert.match(body.text,/DEMO-2026-08/);assert.doesNotMatch(body.text,/DEMO-2026-03/);
    assert.equal((body.text.match(/DEMO-/g)||[]).length,1);assert.deepEqual(body.transport_messages,history[1]);assert.equal(body.system||body.system_prompt,history[2]);
    await p.waitForFunction(()=>!chatSending);assert.equal(await p.evaluate(()=>chatDraftFiles.length),0);
    await q('#chat-input').fill('第二轮');await q('#chat-send-btn').click();await p.waitForFunction(()=>__fixtureRequests.filter(r=>r.path.endsWith('/chat')).length===2);
    assert.equal(await p.evaluate(()=>__fixtureRequests.filter(r=>r.path.endsWith('/chat'))[1].body.text),'第二轮');
   }else{
    await q('#month-back').click();await p.evaluate(()=>chatSelectSession('ck-recovery-other'));assert.equal(await p.evaluate(()=>chatDraftFiles.length),0);await open(p);
    await p.evaluate(()=>{window.slow='2026-03';document.querySelector('[data-month="2026-03"] .browse').click();document.querySelector('[data-month="2026-05"] .browse').click();});
    await p.waitForTimeout(300);assert.match(await q('#month-sections').textContent(),/DEMO-2026-05/);
    if(width===1280&&!dark){await p.evaluate(async()=>{window.revisionOverride='two';await ckMonthly.refreshStatus();});assert.match(await q('#month-status').textContent(),/更新/);assert.ok(await q('#month-attach').isDisabled());}
    await p.evaluate(()=>{window.offline=true;});await q('#month-refresh').click();await p.waitForFunction(()=>document.getElementById('month-status').textContent.includes('暂时无法读取'));assert.equal(await q('#month-reading').isVisible(),false);
   }
   assert.deepEqual(await p.evaluate(()=>__fixtureErrors),[]);console.log('PASS',width,dark?'dark':'light');await p.close();
  }
  const p=await boot(b,390,844,false),q=s=>p.locator(s);await open(p);await attach(p);await q('#month-back').click();
  await directory(p);await q('#month-recent').click();await q('#month-done').click();await p.evaluate(()=>{window.failMonth='2026-11';});await q('#month-attach').click();
  await p.waitForFunction(()=>document.getElementById('month-status').textContent.includes('原草稿已保留'));assert.deepEqual(await p.evaluate(()=>chatDraftFiles.map(f=>f.id)),['month-2026-12']);
  await p.evaluate(()=>{window.failMonth='';});await attach(p);assert.deepEqual(await p.evaluate(()=>chatDraftFiles.map(f=>f.id)),['month-2026-10','month-2026-11','month-2026-12']);
  await p.evaluate(()=>__fixturePlans.push({failure:true}));await q('#month-send-draft').click();await p.waitForFunction(()=>!chatSending&&chatMessages.some(m=>m.sendFailed));
  const failed=await p.evaluate(()=>chatMessages.filter(m=>m.sendFailed).map(m=>m.text).join('\n'));
  for(const month of['10','11','12'])assert.match(failed,new RegExp('DEMO-2026-'+month));assert.equal(await p.evaluate(()=>__fixtureRequests.filter(r=>r.path.endsWith('/chat')).length),1);
  console.log('PASS atomic attachment and failed send preservation');await p.close();
  const s=await boot(b,390,844,false);await open(s);await attach(s);
  await s.evaluate(()=>chatSelectSession('ck-recovery-other'));
  assert.equal(await s.locator('#month-draft').evaluate(el=>el.open),false);
  assert.equal(await s.evaluate(()=>chatDraftFiles.length),0);
  assert.doesNotMatch(await s.locator('#tab-monthly').textContent(),/DEMO-/);
  await open(s);await directory(s);await s.locator('#month-all').click();
  assert.equal(await s.locator('#month-calendar .toggle[aria-pressed=true]').count(),10);
  await s.locator('#month-all').click();assert.equal(await s.locator('#month-calendar .toggle[aria-pressed=true]').count(),0);
  await s.locator('#month-calendar .browse').first().focus();await s.keyboard.press('End');
  assert.equal(await s.evaluate(()=>document.activeElement.closest('.month-row').dataset.month),'2026-03');
  await s.keyboard.press('Escape');assert.equal(await s.locator('#month-mobile-nav').evaluate(el=>el.open),false);
  await s.locator('#month-theme').click();assert.equal(await s.evaluate(()=>document.body.classList.contains('dark')),true);
  await s.evaluate(()=>{window.empty=true;});await s.locator('#month-refresh').click();await s.locator('#month-empty').waitFor();
  assert.match(await s.locator('#month-empty').textContent(),/还没有/);assert.equal(await s.locator('#month-reading').isVisible(),false);
  assert.deepEqual(await s.evaluate(()=>__fixtureErrors),[]);await s.close();console.log('PASS session boundary, keyboard, theme and empty state');
 }finally{await b.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={boot,open,directory,choose,attach};
