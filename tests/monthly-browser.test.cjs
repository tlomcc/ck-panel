const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const base='https://fixture.invalid';
async function boot(browser,width,height,dark){
  const pg=await browser.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  pg.setDefaultTimeout(4500);
  await pg.route('**/*',r=>{
    const u=new URL(r.request().url()),f=path.resolve(root,u.pathname.slice(1)||'index.html');
    if(u.origin!==base||!f.startsWith(root+'/')||!fs.existsSync(f))return r.abort();
    return r.fulfill({path:f});
  });
  await pg.addInitScript({path:root+'/tests/fixtures/chat-recovery-boot.js'});
  await pg.goto(base);
  await pg.waitForFunction(()=>window.chatSessionsReady&&window.ckMonthly);
  await pg.evaluate(dark=>{
    document.body.classList.toggle('dark',dark);
    const original=fetch;
    window.reads=[];
    window.fetch=async(input,opts)=>{
      const url=new URL(input,location.href);
      if(!url.pathname.endsWith('/ck/chat-monthly'))return original(input,opts);
      const month=url.searchParams.get('month');
      reads.push([month,opts.cache,!!opts.headers['x-api-key'],url.searchParams.has('key')]);
      const months=Array.from({length:10},(_,i)=>'2026-'+String(i+3).padStart(2,'0'));
      if(window.offline)throw Error();
      if(month===window.slow)await new Promise(r=>setTimeout(r,350));
      return Response.json({ok:true,revision:window.revisionOverride||'one',...(month?{entry:{
        month, title:'茶园里的第四种香气',overview:'观察茶树的新芽，比较不同的冲泡水温。',coverage_note:'仅依据留存记录整理。',
        reconstructed:month==='2026-03',unresolved:['采茶时间待定。'],
        sections:[{title:'山上的小路',text:'DEMO-'+month+'<img src=x onerror=alert(1)>\n\n'+'雨后，我们沿着石板路走到茶园。'.repeat(28),references:4,pasted:1}]
      }}:{months,covered_through:'2026-12-28'})});
    };
  },dark);
  return pg;
}
(async()=>{
 const browser=await chromium.launch();
 try{
  for(const [width,height] of [[320,568],[390,844],[812,375],[1280,800]]){
   for(const dark of [false,true]){
    const p=await boot(browser,width,height,dark);
    const q=sel=>p.locator(sel),click=sel=>q(sel).click(),open=async()=>{
      await p.evaluate(()=>navTo('monthly'));
      await q('#month-reading').waitFor();
    };
    const pick=async id=>{await click('[data-month="2026-'+id+'"]'); await q('#month-reading').waitFor();};
    assert.equal(await p.evaluate(()=>reads.length),0);
    const before=await p.evaluate(()=>JSON.stringify([chatMessages,chatCurrentSession().transportMessages,chatLoadConfig().system]));
    await open();
    assert.equal(await q('#month-calendar button').count(),10);
    assert.equal(await q('#month-reading img').count(),0);
    assert.deepEqual(await p.evaluate(()=>reads),[[null,'no-store',true,false],['2026-12','no-store',true,false]]);
    assert.ok(await q('#month-attach').isDisabled());
    await pick('03');
    assert.match(await q('#month-reading').textContent(),/恢复/);
    await click('#month-toggle');
    await pick('08');
    await click('#month-toggle');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await p.evaluate(()=>Object.values(localStorage).some(t=>t.includes('DEMO-'))),false);
    if(width===1280&&!dark){
      await p.evaluate(async()=>{window.revisionOverride='two';await ckMonthly.refreshStatus();});
      assert.match(await q('#month-status').textContent(),/更新/);
      assert.ok(await q('#month-attach').isDisabled());
      await click('#month-refresh');
      await q('#month-reading').waitFor();
      await pick('03');
      await click('#month-toggle');
      await pick('08');
      await click('#month-toggle');
    }
    if(process.env.REPORT_DIR)await p.screenshot({path:path.resolve(process.env.REPORT_DIR,width+'-'+dark+'.png')});
    await click('#month-attach');
    assert.equal(await p.evaluate(()=>currentPanelTab),'chat');
    assert.equal(await p.evaluate(()=>document.getElementById('month-reading').textContent),'');
    assert.equal(await q('.chat-draft-file').count(),2);
    assert.equal(await p.evaluate(()=>JSON.stringify([chatMessages,chatCurrentSession().transportMessages,chatLoadConfig().system])),before);
    assert.equal(await p.evaluate(()=>__fixtureRequests.filter(x=>x.path.endsWith('/chat')).length),0);
    await q('.chat-draft-file-remove').first().click();
    assert.equal(await q('.chat-draft-file').count(),1);
    if(width===390&&!dark){
      await q('#chat-input').fill('一起看这份月总结');
      await click('#chat-send-btn');
      await p.waitForFunction(()=>__fixtureRequests.some(r=>r.path.endsWith('/chat')));
      const body=await p.evaluate(()=>__fixtureRequests.find(r=>r.path.endsWith('/chat')).body);
      assert.match(body.text,/DEMO-2026-08/);
      assert.equal((body.text.match(/DEMO-/g)||[]).length,1);
      assert.doesNotMatch(body.text,/引用 4 条|DEMO-2026-03/);
      const history=JSON.parse(before);
      assert.deepEqual(body.transport_messages,history[1]);
      assert.equal((body.system||body.system_prompt),history[2]);
      await p.waitForFunction(()=>!chatSending);
      assert.equal(await q('.chat-draft-file').count(),0);
      await q('#chat-input').fill('第二轮');
      await click('#chat-send-btn');
      await p.waitForFunction(()=>__fixtureRequests.filter(r=>r.path.endsWith('/chat')).length===2);
      assert.equal(await p.evaluate(()=>__fixtureRequests.filter(r=>r.path.endsWith('/chat'))[1].body.text),'第二轮');
    }else{
      await p.evaluate(()=>chatSelectSession('ck-recovery-other'));
      assert.equal(await q('.chat-draft-file').count(),0);
      await open();
      await p.evaluate(()=>{window.slow='2026-03';document.querySelector('[data-month="2026-03"]').click();document.querySelector('[data-month="2026-05"]').click();});
      await p.waitForTimeout(420);
      assert.match(await q('#month-reading').textContent(),/DEMO-2026-05/);
      await p.evaluate(()=>{window.offline=true;});
      await click('#month-refresh');
      assert.equal(await q('#month-reading').isVisible(),false);
      assert.match(await q('#month-status').textContent(),/暂时无法读取/);
      await p.evaluate(()=>{window.offline=false;});
      await click('#month-refresh');
      await q('#month-reading').waitFor();
    }
    assert.deepEqual(await p.evaluate(()=>__fixtureErrors),[]);
    console.log('PASS',width,dark?'dark':'light');
    await p.close();
   }
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
