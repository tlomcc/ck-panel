'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=process.env.CK_PROVIDER_QA_OUT,any='75c76315-eb66-4fa0-ab6d-f0d2b9ef344e';
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,new URL(req.url,'http://local').pathname.slice(1)||'index.html');
 if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
 const report={ok:false,flows:[],layouts:0,errors:[],model_calls:0};
 async function fixture(width=1280){
  const context=await browser.newContext({viewport:{width,height:980},isMobile:width<600,hasTouch:width<600,serviceWorkers:'block'});
  await context.addInitScript(()=>{localStorage.setItem('ck_codex_access','fixture-access');localStorage.setItem('ck_codex_endpoint','https://codex.test/codex');localStorage.setItem('ck_claude_endpoint','https://claude.test/claude-tasks');window.fixtureClip='';window.fixtureDenied=false;Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>{if(window.fixtureDenied)throw Error('denied');return window.fixtureClip},writeText:async()=>{}}});});
  const page=await context.newPage(),calls=[],errors=[];page.on('pageerror',e=>errors.push(e.message));let counter=1,fault=null;
  const config={profiles:[{id:'p',name:'Fixture Alpha',base_url:'https://alpha.example.test/v1',model:'fixture-model-a',effort:'high',has_key:true,revision:'r1'},{id:'q',name:'Fixture Beta',base_url:'https://beta.example.test/v1',model:'fixture-model-b',effort:'medium',has_key:true,revision:'r2'},{id:any,name:'Fixture Any',base_url:'https://parallel.example.test/v1',model:'fixture-model-a',effort:'max',has_key:true,revision:'r3'}],default_profile:'p',efforts:['none','minimal','low','medium','high','xhigh','max','ultra'],workspace:'/fixture',any_retry_controls:true,any_retry_profile:any,any_retry_mode:'off',any_retry_limit:3,any_parallel_enabled:false,any_parallel_count:2,any_parallel_max:8};
  const windows=[{id:'w',title:'Fixture task',profile:'p',status:'idle',seq:0,updated:1}];
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.hostname==='127.0.0.1')return route.continue();if(!['codex.test','claude.test'].includes(u.hostname))return route.abort();
   const endpoint=u.pathname.replace(/^\/(codex|claude-tasks)/,''),body=req.postData()?req.postDataJSON():null;calls.push({endpoint,body});let result={};
   if(endpoint==='/config')result=u.hostname==='claude.test'?{...config,shared_providers:true}:config;
   else if(endpoint==='/threads')result={windows};else if(endpoint==='/threads/w')result={window:windows[0],cursor:0,items:[]};
   else if(endpoint==='/models')result={models:['fixture-model-a','fixture-model-b','fixture-model-c']};
   else if(endpoint==='/profiles/save'){
    if(fault&&fault!=='committed-malformed'){const f=fault;fault=null;return route.fulfill({status:f,json:{error:'fixture rejection'}})}
    const raw=body.profile,old=config.profiles.find(p=>p.id===raw.id);if(old&&body.expected_revision!==old.revision)return route.fulfill({status:409,json:{error:'fixture conflict'}});
    const saved={...old,...raw,has_key:!!raw.api_key||!!old?.has_key,revision:'saved-'+counter++};delete saved.api_key;config.profiles=config.profiles.filter(p=>p.id!==saved.id).concat(saved);if(body.make_default)config.default_profile=saved.id;
    if(fault==='committed-malformed'){fault=null;return route.fulfill({status:200,contentType:'application/json',body:'{'})}result=config;
   }else if(endpoint==='/profiles/delete'){config.profiles=config.profiles.filter(p=>p.id!==body.profile.id);result=config;}
   else if(endpoint==='/profiles/any-retry'){config.any_retry_mode=body.mode;result=config;}
   else if(endpoint==='/profiles/any-parallel'){config.any_parallel_enabled=body.enabled;config.any_parallel_count=body.count;result=config;}
   else return route.fulfill({status:404,json:{error:'fixture endpoint'}});return route.fulfill({json:result});
  });
  await context.addInitScript(()=>{window.fixtureTextFocus=[];document.addEventListener('focusin',event=>{if(event.target.matches('.cx-providers input:not([type=radio]),.cx-providers textarea'))fixtureTextFocus.push(event.target.id);});});
  await page.goto('http://127.0.0.1:'+server.address().port+'/#codex-api');await page.locator('#cp-library').waitFor();
  const hit=locator=>width<600?locator.tap():locator.click();
  const navigation=async(action,view)=>{
   const count=await page.evaluate(()=>fixtureTextFocus.length);await action();await page.locator(view==='saved'?'#cp-library':'.cp-editor').waitFor();
   assert.equal(await page.locator('#cp-library').isVisible(),view==='saved');
   assert.equal(await page.locator('.cp-editor').isVisible(),view!=='saved');assert.equal(await page.locator('.cx-providers form:visible').count(),view==='saved'?0:1);
   assert.equal(await page.evaluate(()=>document.activeElement.matches('input:not([type=radio]),textarea')),false);assert.equal(await page.evaluate(()=>fixtureTextFocus.length),count);
   if(view==='saved'){assert(await page.locator('#cp-address').isDisabled());assert.equal(await page.locator('[data-provider-extras]').textContent(),'');}
  };
  const choose=async text=>{if(!await page.locator('#cp-library').isVisible())await navigation(()=>hit(page.locator('.cp-toggle')),'saved');await navigation(()=>hit(page.locator('.cp-row').filter({hasText:text})),'edit');};
  return {page,context,config,calls,windows,errors,choose,navigation,hit,submit:()=>page.locator('.cp-primary').click(),wait:text=>page.locator('.cp-status').filter({hasText:text}).waitFor(),fault:v=>fault=v};
 }
 try{
  for(const width of [390,1280]){
   const f=await fixture(width),p=f.page;
   assert.equal(await p.locator('.cx-providers form:visible').count(),0);assert(await p.locator('#cp-address').isDisabled());assert.deepEqual(await p.evaluate(()=>fixtureTextFocus),[]);
   await f.navigation(()=>f.hit(p.locator('[data-new]')),'new');await p.locator('#cp-name').fill('Fixture Draft');await f.navigation(()=>f.hit(p.locator('[data-new]')),'new');assert.equal(await p.locator('#cp-name').inputValue(),'Fixture Draft');
   await f.hit(p.locator('.cp-toggle'));await p.locator('dialog[open]').waitFor();await f.navigation(()=>p.locator('dialog [data-cancel]').click(),'new');assert.equal(await p.locator('#cp-name').inputValue(),'Fixture Draft');
   await p.locator('[data-reset]').click();await f.navigation(()=>p.locator('dialog [data-confirm]').click(),'new');
   assert.deepEqual(await p.locator('#cp-address,#cp-entry,#cp-name,#cp-model').evaluateAll(es=>es.map(e=>e.value)),['','','','']);assert.equal(await p.locator('#cp-entry').getAttribute('type'),'text');assert.equal(await p.locator('.cp-levels input:checked').inputValue(),'max');
   await p.evaluate(()=>window.fixtureClip='https://new.example.test/gateway');await p.locator('[data-paste=address]').click();await p.evaluate(()=>window.fixtureClip='fixture-input-only');await p.locator('[data-paste=entry]').click();await f.submit();await f.wait('已保存供应商');
   let saves=f.calls.filter(x=>x.endpoint==='/profiles/save');assert.equal(saves.length,1);assert.equal(saves[0].body.profile.base_url,'https://new.example.test/gateway/v1');assert.equal(saves[0].body.profile.effort,'max');assert.equal(saves[0].body.profile.model,'fixture-model-a');assert.equal(f.config.default_profile,'p');assert.equal(await p.locator('#cp-entry').inputValue(),'');
   const added=f.config.profiles.find(x=>x.name==='new.example.test');assert(added);await p.locator('#cp-name').fill('Fixture Added');await f.submit();await f.wait('已保存供应商');saves=f.calls.filter(x=>x.endpoint==='/profiles/save');assert(!Object.hasOwn(saves.at(-1).body.profile,'api_key'));assert.equal(saves.at(-1).body.expected_revision,'saved-1');
   await p.locator('[data-pick]').click();await p.locator('#cp-models:not([hidden])').waitFor();assert.equal(f.calls.filter(x=>x.endpoint==='/models').at(-1).body.base_url,'https://new.example.test/gateway/v1');await p.locator('#cp-model').press('ArrowDown');await p.locator('#cp-model').press('Enter');assert.equal(await p.locator('#cp-model').inputValue(),'fixture-model-b');await f.submit();await f.wait('已保存供应商');
   await f.choose('Fixture Beta');await p.locator('[data-use]').click();await f.wait('新窗口默认');assert.equal(f.config.default_profile,'q');assert.equal(f.windows[0].profile,'p');
   await f.choose('Fixture Alpha');await p.locator('[data-remove]').click();await p.locator('dialog [data-confirm]').click();await f.wait('仍有窗口');assert.equal(f.calls.filter(x=>x.endpoint==='/profiles/delete').length,0);
   await p.locator('#cp-address').fill('https://changed.example.test');await f.submit();assert.equal(await p.locator('#cp-entry').getAttribute('aria-invalid'),'true');
   await p.locator('[data-new]').click();await p.locator('dialog [data-confirm]').click();await p.locator('#cp-entry').fill('fixture-sensitive-draft');await p.locator('[data-reset]').click();await p.locator('dialog [data-confirm]').click();assert.equal(await p.locator('#cp-entry').inputValue(),'');
   await p.evaluate(()=>window.fixtureDenied=true);await p.locator('[data-paste=entry]').click();await p.locator('#cp-entry-note').filter({hasText:'长按输入框粘贴'}).waitFor();
   await f.choose('Fixture Added');await p.locator('[data-remove]').click();await p.locator('dialog [data-cancel]').click();assert(f.config.profiles.some(x=>x.id===added.id));await p.locator('[data-remove]').click();await p.locator('dialog [data-confirm]').click();await f.wait('已删除供应商');assert(!f.config.profiles.some(x=>x.id===added.id));
   await f.choose('Fixture Any');await p.locator('.cx-any-actions button[data-mode=limited]').click();await p.locator('.cx-any-retry').filter({hasText:'自动重试 · 最多'}).waitFor();await p.getByRole('button',{name:'开启多开 / 保存个数',exact:true}).click();await p.locator('.cx-any-retry').filter({hasText:'多开请求窗口 · 2 个'}).waitFor();
   await p.locator('#cp-entry').fill('fixture-sensitive-draft');if(!await p.locator('#cx-tab-info').isVisible())await p.locator('#cx-window-toggle').click();await p.locator('#cx-tab-info').click();assert.equal(await p.locator('#cp-entry').inputValue(),'');await p.evaluate(()=>location.hash='#claude-api');await p.locator('.cx-profile-card').first().waitFor();assert.equal(await p.locator('.cx-providers').count(),0);await p.locator('#cx-add-profile').click();await p.locator('#cp-address').waitFor();assert.equal(await p.locator('#cp-entry').inputValue(),'');assert.deepEqual(f.errors,[]);report.flows.push({width,crud:true,clipboard:true,models:true,max:true,default_preserves_windows:true,any_controls:true,secret_cleanup:true,shared_engine:true,keyboard_models:true});await f.context.close();
  }
  for(const fault of [400,403,409,'committed-malformed']){
   const f=await fixture();await f.choose('Fixture Beta');await f.page.locator('#cp-name').fill('Fixture Changed');f.fault(fault);await f.submit();
   if(fault===400){await f.wait('fixture rejection');assert(await f.page.locator('.cp-primary').isEnabled());}else{await f.wait(fault===403?'操作受限':'结果未知');assert(await f.page.locator('.cp-primary').isDisabled());assert.equal(await f.page.locator('#cp-entry').inputValue(),'');}
   assert.equal(f.calls.filter(x=>x.endpoint==='/profiles/save').length,1);assert.deepEqual(f.errors,[]);report.errors.push({fault,blocked:fault!==400});await f.context.close();
  }
  const f=await fixture();await f.choose('Fixture Beta');await f.page.locator('#cp-name').fill('Fixture Draft');f.config.profiles.find(x=>x.id==='q').revision='concurrent-change';await f.submit();await f.wait('结果未知');assert.equal(f.calls.filter(x=>x.endpoint==='/profiles/save').length,0);report.concurrent_conflict=true;await f.context.close();
  const empty=await fixture(390);empty.config.profiles=[];empty.config.default_profile=null;await empty.page.reload();await empty.page.locator('#cp-library').waitFor();assert.equal(await empty.page.locator('.cp-list p').textContent(),'暂无已保存的供应商');assert.equal(await empty.page.locator('.cx-providers form:visible').count(),0);await empty.navigation(()=>empty.hit(empty.page.locator('[data-new]')),'new');assert.equal(await empty.page.locator('.cp-levels input:checked').inputValue(),'max');await empty.context.close();report.empty_list=true;
  const layout=await fixture();for(const width of [280,320,343,360,375,390,430,568,640,730,768,880,1000,1280,1440,1920])for(const dark of [false,true]){
   await layout.page.setViewportSize({width,height:980});await layout.page.evaluate(d=>document.body.classList.toggle('dark',d),dark);
   for(const view of ['saved','edit','new']){
    if(view==='saved')await layout.navigation(()=>layout.page.locator('.cp-toggle').click(),'saved');else if(view==='edit')await layout.choose('Fixture Beta');else await layout.navigation(()=>layout.page.locator('[data-new]').click(),'new');
    const dims=await layout.page.evaluate(()=>{const e=document.querySelector('#cx-api');const labels=[...document.querySelectorAll('.cp-levels label span')].every(e=>e.offsetHeight<=22);return {labels,overflow:e.scrollWidth>e.clientWidth+1,inputs:[...document.querySelectorAll('.cp-form input')].filter(e=>e.type!=='radio').every(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1})}});assert.equal(dims.overflow,false,'API overflow '+width+' dark '+dark+' '+view);assert(dims.inputs,'field outside viewport '+width);assert(dims.labels,'effort text wrapped '+width);report.layouts++;
   }
  }
  if(out)await layout.page.screenshot({path:path.join(out,'providers-production-fixture.png')});assert.deepEqual(layout.errors,[]);await layout.context.close();report.ok=true;if(out)fs.writeFileSync(path.join(out,'provider-browser-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
