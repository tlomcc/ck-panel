'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');

function contrast(fg,bg){
  function luminance(rgb){
    const [r,g,b]=rgb.match(/[\d.]+/g).slice(0,3).map(v=>v/255)
      .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  const a=luminance(fg),b=luminance(bg);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const origin='https://panel.test';
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const file=path.resolve(root,url.pathname.slice(1)||'index.html');
      if(url.origin!==origin||!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    await page.addInitScript({path:path.join(root,'tests/fixtures/chat-recovery-boot.js')});
    const ready=()=>page.waitForFunction(()=>document.querySelector('#loading-wrap.done')&&chatSessionsReady);
    await page.goto(origin);
    await ready();
    assert.equal(await page.locator('body.dark').count(),0);
    await page.locator('.chat-panel-nav').click();
    await page.locator('#side-drawer .side-scenery').click();
    assert.equal(await page.evaluate(()=>localStorage.getItem('theme')),'dark');
    // A stored choice should survive even without the legacy palette revision.
    await page.evaluate(()=>localStorage.removeItem('themePalette'));
    let resume;
    const paused=new Promise(resolve=>{resume=resolve});
    await page.route('**/script.js*',async route=>{await paused;await route.fallback()});
    await page.reload({waitUntil:'commit'});
    try{
      await page.waitForSelector('html.dark body.dark #loading-wrap',{state:'attached',timeout:5000});
      assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#ffffff');
      assert.equal(await page.locator('#loading-wrap').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
      assert.equal(await page.locator('html.ck-starting').count(),1);
    }finally{resume()}
    await ready();
    await page.waitForFunction(()=>typeof toggleTheme==='function');
    assert.equal(await page.locator('html.ck-starting').count(),0);
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#111821');
    await page.evaluate(()=>{ckConfirmDialog('确认操作？',{danger:true})});
    for(const selector of ['.chat-bubble.assistant','.chat-bubble.user','#chat-send-btn','#ck-action-confirm']){
      const pair=await page.locator(selector).first().evaluate(el=>{
        const s=getComputedStyle(el);
        return [s.color,s.backgroundColor];
      });
      assert(contrast(...pair)>=4.5,selector+' text contrast');
    }
    await page.evaluate(()=>{ckDialogCancel();toggleTheme()});
    await page.reload();
    await ready();
    assert.equal(await page.locator('html.dark, body.dark').count(),0);
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#f7f7f7');
    console.log('PASS white startup, saved night theme, controls, text contrast and light mode');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
