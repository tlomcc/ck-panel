const {chromium}=require(process.env.CK_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.env.CK_RECOVERY_PANEL_ROOT||path.join(__dirname,'..'));
const out=process.env.CK_RECOVERY_TEST_OUTPUT;
const server=http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html',file=path.resolve(root,name);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  let body=fs.readFileSync(file);
  if(name==='index.html')body=Buffer.from(body.toString().replace('</head>','<script src="/tests/fixtures/chat-recovery-boot.js"></script></head>').replace(/<script src="pwa\.js[^>]+><\/script>/g,''));
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');
  res.setHeader('Content-Security-Policy',"connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; frame-src 'none'; worker-src 'none'");res.end(body);
});
let browser,base;const results=[];
async function boot(){
  const context=await browser.newContext({viewport:{width:390,height:844},locale:'zh-CN',serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const page=await context.newPage();await page.goto(base+'/#chat');await page.waitForFunction(()=>chatSessionsReady&&chatInitialized);
  await page.evaluate(()=>{chatScheduleRecovery=()=>{};chatMaybeAutoTrimAtIdleBoundary=()=>{};chatMaybeAutoClean=()=>{}});
  return {context,page};
}
async function run(name,fn){
  try{const evidence=await fn();results.push({name,passed:true,evidence});console.log('PASS '+name)}
  catch(error){results.push({name,passed:false,error:String(error)});throw error}
}
(async()=>{
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    await run('a failed newer message cannot bypass an unfinished original reply',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(()=>{
          const session=chatCurrentSession(),now=Date.now();
          chatMessages=session.messages=[
            {role:'user',text:'原消息正在回复',turnId:'original',ts:now-30000,inFlight:true,inFlightAt:now-30000,inFlightTurnId:'original'},
            {role:'user',text:'后续消息',turnId:'failed-newer',ts:now-10000,sendFailed:true,sendFailureCode:'subscription_busy'}
          ];
          sessionStorage.setItem('__recovery_receipt_original',JSON.stringify({ok:true,found:false,pending:true,state:'running',phase:'requesting',turn_id:'original',assistant_text:''}));
          chatSaveLocalMessages();chatRenderMessages();
        });
        await page.evaluate(()=>chatRetryFailedUser(1));
        let evidence=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,
          originalPending:chatMessages[0].inFlight===true,newerPreserved:chatMessages[1].sendFailed===true,errors:__fixtureErrors}));
        assert.equal(evidence.posts,0,JSON.stringify(evidence));assert(evidence.originalPending&&evidence.newerPreserved,JSON.stringify(evidence));
        await page.evaluate(()=>{
          const history=[{role:'assistant',content:[{type:'thinking',thinking:'合成思考',signature:'synthetic-signature'},{type:'text',text:'原消息完整回复'}]}];
          sessionStorage.setItem('__recovery_receipt_original',JSON.stringify({ok:true,found:true,pending:false,state:'complete',turn_matched:true,turn_id:'original',created_at:Date.now()/1000,assistant_text:'原消息完整回复',transport_messages:history}));
        });
        await page.evaluate(()=>chatRetryFailedUser(1));
        evidence=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,
          originalReplies:chatMessages.filter(m=>m.role==='assistant'&&m.turnId==='original').length,
          newerPreserved:chatMessages[1].sendFailed===true,signature:chatCurrentSession().transportMessages[0].content[0].signature}));
        assert.equal(evidence.posts,0);assert.equal(evidence.originalReplies,1);assert(evidence.newerPreserved);assert.equal(evidence.signature,'synthetic-signature');
        await page.evaluate(()=>chatRetryFailedUser(chatMessages.findIndex(m=>m.sendFailed===true)));
        const final=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).map(r=>({turn:r.body.turn_id,text:r.body.text})),
          originalReplies:chatMessages.filter(m=>m.role==='assistant'&&m.turnId==='original').length,errors:__fixtureErrors}));
        assert.equal(final.posts.length,1);assert.notEqual(final.posts[0].turn,'original');assert.equal(final.posts[0].text,'后续消息');
        assert.equal(final.originalReplies,1);assert.deepEqual(final.errors,[]);return final;
      }finally{await context.close()}
    });
    await run('stopped recovery survives reload and recovers the original without another POST',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(()=>{
          const session=chatCurrentSession(),now=Date.now();
          chatMessages=session.messages=[{role:'user',text:'停止等待的原消息',turnId:'stopped',ts:now-30000,inFlight:true,inFlightAt:now-30000,inFlightTurnId:'stopped'}];
          sessionStorage.setItem('__recovery_receipt_stopped',JSON.stringify({ok:true,found:false,pending:true,state:'running',phase:'requesting',turn_id:'stopped'}));
          chatStopWaiting();
        });
        await page.waitForTimeout(150);await page.reload();await page.waitForFunction(()=>chatSessionsReady&&chatInitialized);
        const restored=await page.evaluate(()=>chatMessages[0].deliveryPendingTurnId);assert.equal(restored,'stopped');
        await page.evaluate(()=>{chatScheduleRecovery=()=>{};return chatSendMessage()});
        let evidence=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,turn:chatMessages[0].inFlightTurnId}));
        assert.equal(evidence.posts,0);assert.equal(evidence.turn,'stopped');
        await page.evaluate(()=>{
          sessionStorage.setItem('__recovery_receipt_stopped',JSON.stringify({ok:true,found:true,pending:false,state:'complete',turn_matched:true,turn_id:'stopped',created_at:Date.now()/1000,assistant_text:'停止等待后保留的完整回复',transport_messages:[]}));
          return chatSendMessage();
        });
        evidence=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,
          replies:chatMessages.filter(m=>m.role==='assistant'&&m.turnId==='stopped').length,pending:chatHasPreviousDelivery(),errors:__fixtureErrors}));
        assert.equal(evidence.posts,0);assert.equal(evidence.replies,1);assert.equal(evidence.pending,false);assert.deepEqual(evidence.errors,[]);return evidence;
      }finally{await context.close()}
    });
    await run('stopping a submitted POST and retrying keeps the same original request',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(()=>__fixturePlans.push({startDelay:60000,delay:60000,durableReceipt:true,receiptReadyDelay:60000,reply:'原请求最终回复'}));
        await page.fill('#chat-input','停止正在提交的消息');await page.click('#chat-send-btn');
        await page.waitForFunction(()=>__fixtureRequests.some(r=>r.method==='POST'&&r.path.endsWith('/chat')));
        const turn=await page.evaluate(()=>chatActiveRequest.turnId);
        await page.evaluate(()=>chatStopMessage());await page.waitForFunction(()=>!chatSending);
        await page.evaluate(()=>chatSendMessage());
        let evidence=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,turn:chatMessages.find(m=>m.inFlight).inFlightTurnId}));
        assert.equal(evidence.posts,1);assert.equal(evidence.turn,turn);
        await page.evaluate(turn=>{
          const key='__recovery_receipt_'+turn,receipt=JSON.parse(sessionStorage.getItem(key));delete receipt.fixtureReadyAt;receipt.state='complete';sessionStorage.setItem(key,JSON.stringify(receipt));
          return chatSendMessage();
        },turn);
        evidence=await page.evaluate(turn=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,
          replies:chatMessages.filter(m=>m.role==='assistant'&&m.turnId===turn).length,pending:chatHasPreviousDelivery(),errors:__fixtureErrors}),turn);
        assert.equal(evidence.posts,1);assert.equal(evidence.replies,1);assert.equal(evidence.pending,false);assert.deepEqual(evidence.errors,[]);return evidence;
      }finally{await context.close()}
    });
    await run('a confirmed failed original allows a fresh request',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(()=>{
          const session=chatCurrentSession();chatMessages=session.messages=[{role:'user',text:'原请求已确认失败',turnId:'failed-original',ts:Date.now(),inFlight:true,inFlightAt:Date.now(),inFlightTurnId:'failed-original'}];
          sessionStorage.setItem('__recovery_receipt_failed-original',JSON.stringify({ok:true,found:false,pending:false,state:'error',turn_id:'failed-original',error:'合成确认失败'}));
          chatStopWaiting();return chatSendMessage();
        });
        const evidence=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).map(r=>r.body.turn_id),errors:__fixtureErrors}));
        assert.equal(evidence.posts.length,1);assert.notEqual(evidence.posts[0],'failed-original');assert.deepEqual(evidence.errors,[]);return evidence;
      }finally{await context.close()}
    });
  }catch(error){console.error(String(error));process.exitCode=1}
  finally{if(out){fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results},null,2)+'\n')}if(browser)await browser.close();server.close()}
})();
