const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {boot}=require('./monthly-browser.test.cjs');
const widths=[280,300,320,360,375,390,414,480,550,640,768,812,920,1024,1280,1440,1920];
const settle=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const state=p=>p.evaluate(()=>{const c=chatLoadConfig();return[c.factRecallMode,c.recall]});
async function menu(p){await p.locator('#chat-quick-fact-menu-toggle').click();}
async function choose(p,mode){await menu(p);await p.locator('#chat-quick-fact-menu [data-fact-mode="'+mode+'"]').click();}
(async()=>{
 const browser=await chromium.launch(),layouts=[];
 try{
  for(const dark of[false,true]){
   const p=await boot(browser,390,844,dark),toggle=p.locator('#chat-quick-fact-toggle'),arrow=p.locator('#chat-quick-fact-menu-toggle');
   await p.locator('#chat-input').fill('保留这份虚构草稿');
   const before=await p.evaluate(()=>{chatDraftFiles=[{id:'test-note',name:'茶园.txt',content:'虚构茶园观察',size:20}];return JSON.stringify([chatMessages,chatCurrentSession().transportMessages,chatLoadConfig().system,chatDraftFiles])});
   for(const mode of['a','b','c']){
    await choose(p,mode);assert.deepEqual(await state(p),[mode,true]);
    await toggle.click();assert.deepEqual(await state(p),[mode,false]);
    assert.equal(await toggle.getAttribute('aria-checked'),'false');
    assert.equal(await p.locator('#chat-quick-fact-letter').textContent(),mode.toUpperCase());
    await choose(p,mode);assert.deepEqual(await state(p),[mode,true]);
    await toggle.click();await toggle.click();assert.deepEqual(await state(p),[mode,true]);
   }
   await toggle.focus();await p.keyboard.press('Space');assert.deepEqual(await state(p),['c',false]);
   await p.keyboard.press('Enter');assert.deepEqual(await state(p),['c',true]);
   await arrow.focus();await p.keyboard.press('ArrowDown');
   assert.equal(await p.locator('#chat-quick-fact-menu').evaluate(e=>e.hidden),false);
   await p.keyboard.press('Home');assert.equal(await p.evaluate(()=>document.activeElement.dataset.factMode),'a');
   await p.keyboard.press('ArrowUp');assert.equal(await p.evaluate(()=>document.activeElement.dataset.factMode),'c');
   await p.keyboard.press('ArrowDown');assert.equal(await p.evaluate(()=>document.activeElement.dataset.factMode),'a');
   await p.keyboard.press('End');assert.equal(await p.evaluate(()=>document.activeElement.dataset.factMode),'c');
   assert.deepEqual(await state(p),['c',true]);
   await p.keyboard.press('Home');await p.keyboard.press('Space');assert.deepEqual(await state(p),['a',true]);
   assert.equal(await arrow.evaluate(e=>e===document.activeElement),true);
   await menu(p);await p.keyboard.press('Escape');assert.equal(await arrow.getAttribute('aria-expanded'),'false');
   assert.equal(await arrow.evaluate(e=>e===document.activeElement),true);
   await menu(p);await p.keyboard.press('Tab');assert.equal(await arrow.getAttribute('aria-expanded'),'false');
   await menu(p);await p.locator('#chat-input').click();assert.equal(await arrow.getAttribute('aria-expanded'),'false');
   await menu(p);await p.evaluate(()=>document.getElementById('chat-input').click());assert.equal(await arrow.getAttribute('aria-expanded'),'false');
   await p.evaluate(()=>chatSetRecallEnabled(false,true));assert.deepEqual(await state(p),['a',false]);
   assert.equal(await toggle.getAttribute('aria-checked'),'false');
   assert.equal(await p.evaluate(()=>JSON.stringify([chatMessages,chatCurrentSession().transportMessages,chatLoadConfig().system,chatDraftFiles])),before);
   assert.equal(await p.locator('#chat-input').inputValue(),'保留这份虚构草稿');
   assert.equal(await p.evaluate(()=>__fixtureRequests.filter(r=>r.path.endsWith('/chat')).length),0);
   await p.reload();await p.waitForFunction(()=>window.chatSessionsReady&&window.ckMonthly);
   await p.evaluate(dark=>document.body.classList.toggle('dark',dark),dark);
   assert.deepEqual(await state(p),['a',false]);assert.equal(await toggle.getAttribute('aria-checked'),'false');
   await menu(p);await p.evaluate(()=>chatSelectSession('ck-recovery-other'));assert.equal(await arrow.getAttribute('aria-expanded'),'false');
   await menu(p);await p.evaluate(()=>navTo('monthly'));assert.equal(await arrow.getAttribute('aria-expanded'),'false');
   await p.evaluate(()=>navTo('chat'));
   for(const width of widths){
    await p.setViewportSize({width,height:width===812?375:844});await settle(p);
    const result=await p.evaluate(()=>{
     document.getElementById('chat-wake-shortcut').hidden=false;
     document.getElementById('chat-quick-actions-toggle').hidden=false;
     const rect=e=>{const r=e.getBoundingClientRect();return{id:e.id||e.className,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
     const items=[...document.querySelectorAll('.chat-titlebar button')].filter(e=>e.getBoundingClientRect().width>0).map(rect);
     const clashes=[];for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i],b=items[j];if(a.left<b.right-.5&&b.left<a.right-.5&&a.top<b.bottom-.5&&b.top<a.bottom-.5)clashes.push([a.id,b.id])}
     return{width:innerWidth,dark:document.body.classList.contains('dark'),scroll:document.documentElement.scrollWidth,items,clashes,bg:getComputedStyle(document.querySelector('.chat-quick-fact-control')).backgroundColor};
    });
    assert.ok(result.scroll<=width,JSON.stringify(result));assert.deepEqual(result.clashes,[],JSON.stringify(result));
    assert.ok(result.items.every(r=>r.left>=-.5&&r.right<=width+.5),JSON.stringify(result));
    layouts.push(result);await menu(p);await settle(p);
    const bounds=await p.locator('#chat-quick-fact-menu').boundingBox();
    assert.ok(bounds.x>=7&&bounds.x+bounds.width<=width-7&&bounds.y>=0&&bounds.y+bounds.height<=(width===812?375:844),JSON.stringify(bounds));
    if(process.env.REPORT_DIR&&[320,390,1280].includes(width))await p.screenshot({path:path.join(process.env.REPORT_DIR,'recall-'+width+'-'+(dark?'dark':'light')+'.png')});
    await p.keyboard.press('Escape');
   }
   assert.deepEqual(await p.evaluate(()=>__fixtureErrors),[]);
   await p.close();console.log('PASS',dark?'dark':'light','native persistence, switch, menu, keyboard, draft, history, session and 17 widths');
  }
  const p=await boot(browser,320,568,false);
  await p.evaluate(()=>{HTMLElement.prototype.showPopover=undefined;HTMLElement.prototype.hidePopover=undefined});
  await menu(p);assert.equal(await p.locator('#chat-quick-fact-menu').evaluate(e=>e.hidden),false);
  await p.keyboard.press('Home');await p.keyboard.press('Enter');assert.deepEqual(await state(p),['a',true]);
  assert.deepEqual(await p.evaluate(()=>__fixtureErrors),[]);await p.close();
  if(process.env.REPORT_DIR)fs.writeFileSync(path.join(process.env.REPORT_DIR,'browser-results.json'),JSON.stringify({ok:true,layouts,model_calls:0,popover_fallback:true},null,2));
  console.log('PASS popover fallback; model calls 0');
 }finally{await browser.close()}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
