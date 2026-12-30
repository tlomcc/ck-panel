const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {boot}=require('./monthly-browser.test.cjs');
const widths=[320,328,350,359,360,361,374,375,390,393,410,430,480,540,619,620,640,641,760,761,768,1024,1280,1440];
async function main(){
 const browser=await chromium.launch();
 const results=[];
 try{
  const page=await boot(browser,375,752,false);
  for(const width of widths){
   await page.setViewportSize({width,height:width>=540?320:752});
   const stats=await page.evaluate(()=>{
    const el=s=>document.querySelector(s),rect=e=>e.getBoundingClientRect(),box=s=>rect(el(s));
    let cases=0,minTarget=Infinity;
    for(const dark of[false,true])for(const left of[false,true])for(const right of[false,true])
    for(const title of['小克','小克的一段对话'.repeat(10)])for(const status of['在线','对方正在输入…'.repeat(10)]){
     document.body.classList.toggle('dark',dark);
     el('#chat-quick-actions-toggle').hidden=!left;
     el('#chat-wake-shortcut').hidden=!right;
     el('#chat-head-progress').hidden=!right;
     el('#chat-head-progress').textContent='记忆 1234 字 · 思考 137s';
     el('#chat-title').textContent=title;el('#chat-status').textContent=status;
     const check=(ok,issue)=>{if(!ok)throw Error(JSON.stringify({width:innerWidth,dark,left,right,title:title.length,status:status.length,issue}))};
     const head=box('.chat-titlebar'),center=box('.chat-title-center');
     check(Math.abs(center.x+center.width/2-head.x-head.width/2)<.1,'title off center');
     check([48,52].includes(head.height),'header wrapped '+head.height);
     if(title==='小克')check(el('#chat-title').scrollWidth<=el('#chat-title').clientWidth,'小克 clipped');
     if(status==='在线')check(el('#chat-status').scrollWidth<=el('#chat-status').clientWidth,'在线 clipped');
     const buttons=[...document.querySelectorAll('.chat-titlebar .chat-icon-btn,.cr-toggle,.cr-more')].filter(e=>rect(e).width);
     check(buttons.length===6+left+right,'existing action disappeared');
     const boxes=[...buttons.map(rect),center].sort((a,b)=>a.left-b.left);
     check(boxes[0].left>=head.left&&boxes.at(-1).right<=head.right,'header overflow');
     for(let i=1;i<boxes.length;i++)check(boxes[i].left>=boxes[i-1].right-.1,'header overlap');
     for(const button of buttons){
      const r=rect(button);minTarget=Math.min(minTarget,r.width);
      check(r.width>=28&&r.height>=44,'small target');
      check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered action');
     }
     chatOpenQuickFactMenu();
     const menu=el('.cr-menu'),m=rect(menu);
     check(m.left>=8&&m.right<=innerWidth-8&&m.top>=head.bottom&&m.bottom<=innerHeight,'menu bounds');
     check(menu.scrollWidth<=menu.clientWidth,'menu horizontal overflow');
     for(const option of menu.querySelectorAll('button')){
      const r=rect(option);check(option.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered menu choice');
     }
     chatCloseQuickFactMenu(false);cases++;
    }
    return{width:innerWidth,cases,minTarget};
   });
   results.push(stats);
  }
  assert.equal(results.reduce((n,r)=>n+r.cases,0),768);
  assert.deepEqual(await page.evaluate(()=>__fixtureErrors),[]);
  await page.close();
  for(const fallback of[false,true]){
   const p=await boot(browser,568,212,true);
   if(fallback)await p.evaluate(()=>{HTMLElement.prototype.showPopover=undefined;HTMLElement.prototype.hidePopover=undefined});
   await p.locator('#chat-quick-fact-menu-toggle').click();
   for(const key of['End','Home','End']){
    await p.keyboard.press(key);
    assert.ok(await p.evaluate(()=>{
     const b=document.activeElement.getBoundingClientRect(),m=document.getElementById('chat-quick-fact-menu').getBoundingClientRect();
     return b.top>=m.top&&b.bottom<=m.bottom&&m.bottom<=innerHeight;
    }),key+' scrolls the focused choice into the short menu');
   }
   await p.keyboard.press('Enter');
   assert.equal(await p.locator('#chat-quick-fact-toggle').getAttribute('data-fact-mode'),'c');
   await p.close();
  }
  for(const dark of[false,true]){
   const p=await boot(browser,375,752,dark);
   await p.evaluate(()=>{document.getElementById('chat-title').textContent='小克';document.getElementById('chat-status').textContent='在线';chatChooseQuickFactMode('a')});
   const solid=await p.locator('#chat-quick-fact-letter').evaluate(e=>getComputedStyle(e,'::before').maskImage);
   assert.ok(solid.includes('svg'));
   if(process.env.REPORT_DIR)await p.screenshot({path:path.join(process.env.REPORT_DIR,'header-375-'+(dark?'dark':'light')+'.png')});
   await p.locator('#chat-quick-fact-toggle').click();
   const outline=await p.locator('#chat-quick-fact-letter').evaluate(e=>getComputedStyle(e,'::before').maskImage);
   assert.notEqual(solid,outline);
   await p.close();
  }
  if(process.env.REPORT_DIR)fs.writeFileSync(path.join(process.env.REPORT_DIR,'header-browser-results.json'),JSON.stringify({ok:true,layout_cases:768,widths:results,short_viewport_popover:true,short_viewport_fallback:true,bookmark_fill_and_outline:true,model_calls:0},null,2));
  console.log('PASS 768 native header layouts, centered complete title, existing actions, popover and fallback menus, short-screen focus and bookmark states; model calls 0');
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error.stack);process.exitCode=1});
