const {chromium}=require(process.env.CK_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const root=path.resolve(process.env.CK_RECOVERY_PANEL_ROOT||path.join(__dirname,'..'));
const out=process.env.CK_RECOVERY_TEST_OUTPUT||fs.mkdtempSync(path.join(os.tmpdir(),'ck-recovery-'));
fs.mkdirSync(out,{recursive:true});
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
  const page=await context.newPage();await page.goto(base+'/#chat');
  await page.waitForFunction(()=>chatSessionsReady&&chatInitialized);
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
    await run('subscription sends only the new turn and never labels initial silence as thinking',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(()=>{
          const original=fetch,base=chatCurrentSession().transportMessages;
          window.__delta={base:JSON.stringify(base),posts:0,checks:0};
          window.fetch=async function(input,opts={}){
            const url=new URL(typeof input==='string'?input:input.url,location.href);
            if(url.pathname.endsWith('/ck/subscription/status')&&url.searchParams.has('sync_session')){
              __delta.checks++;
              return fixtureJson({ready:true,chat_sync:{version:1,session:url.searchParams.get('sync_session'),parts:{
                transport_messages:{count:base.length,sha256:await chatContentHash(chatRecoveryCanonical(base))}
              }}});
            }
            if(!url.pathname.endsWith('/ck/chat')||opts.method!=='POST')return original(input,opts);
            const wire=JSON.parse(opts.body),b=wire.ck_changes_v1;
            __delta.posts++;
            __delta.reused=!!(b&&wire.refs.transport_messages&&b.transport_messages.length===0&&b.text==='增量测试');
            if(!__delta.reused)return fixtureJson({},400);
            const encoder=new TextEncoder();
            return new Response(new ReadableStream({start(controller){
              function emit(ev,data){controller.enqueue(encoder.encode('event: '+ev+'\ndata: '+JSON.stringify(data)+'\n\n'))}
              __delta.send=()=>{
                emit('delta',{text:'收到'});
                emit('transport',{session_id:b.session_id,base_count:base.length,count:base.length+2,
                    append_messages:[{role:'user',content:b.text},{role:'assistant',content:'收到'}]});
                emit('done',{usage:{output_tokens:2}});controller.close();
              };
              emit('background_wait',{state:'waiting',purpose:'digest',waited_seconds:0});
              emit('background_wait',{state:'ready',purpose:'digest',waited_seconds:0.7});
              emit('memory',{memory_chars:0});
            }}),{headers:{'Content-Type':'text/event-stream'}});
          };
        });
        await page.fill('#chat-input','增量测试');await page.click('#chat-send-btn');
        await page.waitForFunction(()=>__delta.posts===1);
        assert.equal(await page.evaluate(()=>__delta.reused),true);
        await page.waitForFunction(()=>chatStreamProgress&&chatStreamProgress.stage==='等待回复');
        await page.evaluate(()=>{chatStreamProgress.startTs=Date.now()-100000;chatStreamProgressRender()});
        assert.match(await page.locator('#chat-head-progress').textContent(),/^等待回复 10[01]s$/);
        assert(await page.locator('#chat-wait-actions').isHidden());
        await page.screenshot({path:path.join(out,'normal-wait.png')});
        await page.evaluate(()=>__delta.send());
        await page.waitForFunction(()=>!chatSending&&!chatRecoverInFlightBusy);
        const result=await page.evaluate(()=>{
          const rows=chatCurrentSession().transportMessages;
          return {posts:__delta.posts,checks:__delta.checks,prefix:JSON.stringify(rows.slice(0,-2))===__delta.base,
            last:rows.at(-1).content,errors:__fixtureErrors};
        });
        assert.deepEqual(result,{posts:1,checks:1,prefix:true,last:'收到',errors:[]});
        return result;
      }finally{await context.close()}
    });
    await run('reopened waiting receipt shows the actual phase and completes without a model POST',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(()=>{
          const turn='fixture-memory-wait',session=chatCurrentSession(),now=Date.now();
          chatMessages.push({role:'user',text:'等记忆结束后回复我',turnId:turn,ts:now-180000,inFlight:true,inFlightAt:now-180000,inFlightTurnId:turn});
          sessionStorage.setItem('__recovery_receipt_'+turn,JSON.stringify({ok:true,found:false,pending:true,state:'running',phase:'waiting_background',turn_id:turn,assistant_text:'',background_wait:{purpose:'memory',started_at:now/1000-180,waited_seconds:180}}));
          chatSaveLocalMessages();
        });
        await page.reload();await page.waitForFunction(()=>chatSessionsReady&&chatInitialized);
        await page.waitForFunction(()=>document.getElementById('chat-wait-note').textContent.includes('等待本次记忆调用结束'));
        const waiting=await page.locator('#chat-wait-note').textContent();
        assert.match(waiting,/你的消息尚未发送/);assert.doesNotMatch(waiting,/仍在生成|正文 0 字/);
        assert(await page.locator('#chat-wait-actions').isVisible());
        await page.screenshot({path:path.join(out,'reopened-memory-wait.png')});
        await page.evaluate(()=>{
          const turn='fixture-memory-wait',key='__recovery_receipt_'+turn,value=JSON.parse(sessionStorage.getItem(key));
          value.phase='requesting';delete value.background_wait;sessionStorage.setItem(key,JSON.stringify(value));
        });
        await page.locator('#chat-wait-actions button').first().click();
        await page.waitForFunction(()=>document.getElementById('chat-wait-note').textContent.includes('后台请求尚未返回正文'));
        await page.evaluate(()=>{
          const turn='fixture-memory-wait',key='__recovery_receipt_'+turn,value=JSON.parse(sessionStorage.getItem(key));
          value.phase='generating';value.assistant_text='我在';sessionStorage.setItem(key,JSON.stringify(value));
        });
        await page.locator('#chat-wait-actions button').first().click();
        await page.waitForFunction(()=>document.getElementById('chat-wait-note').textContent.includes('正文 2 字'));
        await page.evaluate(()=>{
          const turn='fixture-memory-wait',key='__recovery_receipt_'+turn,value=JSON.parse(sessionStorage.getItem(key));
          Object.assign(value,{found:true,pending:false,state:'complete',phase:'complete',turn_matched:true,assistant_text:'我在，已经完成。',created_at:Date.now()/1000});
          sessionStorage.setItem(key,JSON.stringify(value));
        });
        await page.locator('#chat-wait-actions button').first().click();
        await page.waitForFunction(()=>!chatInterruptedInFlightMessages().length&&!chatRecoverInFlightBusy);
        const evidence=await page.evaluate(()=>({posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,
          completeOnce:chatMessages.filter(m=>m.role==='assistant'&&m.turnId==='fixture-memory-wait').length===1,
          waitingCleared:document.getElementById('chat-wait-actions').hidden,errors:__fixtureErrors,
          status:document.getElementById('chat-wait-note').textContent,messages:chatMessages.map(m=>({role:m.role,text:m.text,turnId:m.turnId}))}));
        fs.writeFileSync(path.join(out,'reopened-evidence.json'),JSON.stringify(evidence,null,2));
        assert.equal(evidence.posts,0);assert(evidence.completeOnce&&evidence.waitingCleared,JSON.stringify(evidence));assert.deepEqual(evidence.errors,[]);
        return {...evidence,waiting};
      }finally{await context.close()}
    });
    await run('foreground reply keeps receiving a fragmented 2 MB history without recovery or replay',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(()=>{
          const originalFetch=fetch,originalStatus=chatSetStatus;
          window.__recoveryCase={posts:0,receipts:0,aborts:0,statuses:[],bytes:0,started:0};
          chatSetStatus=function(text){__recoveryCase.statuses.push(String(text));return originalStatus(text)};
          window.fetch=async function(input,options){
            const url=new URL(typeof input==='string'?input:input.url,location.href),opts=options||{};
            if(url.pathname.endsWith('/ck/chat/last')){__recoveryCase.receipts++;return fixtureJson(__recoveryCase.receipt)}
            if(!url.pathname.endsWith('/ck/chat')||opts.method!=='POST')return originalFetch(input,options);
            __recoveryCase.posts++;__recoveryCase.started=Date.now();
            const body=JSON.parse(opts.body),reply='回复已经生成，历史正在正常分块传输。';
            const transport=[{role:'user',content:'合成历史🙂'.repeat(150000)},
              {role:'assistant',content:[{type:'thinking',thinking:'保留完整思考',signature:'synthetic-signature+/=='},{type:'text',text:reply}]}];
            __recoveryCase.transport=transport;
            __recoveryCase.receipt={ok:true,found:true,pending:false,state:'complete',turn_matched:true,turn_id:body.turn_id,created_at:Date.now()/1000,assistant_text:reply,assistant_thinking:'',transport_messages:transport};
            const encoder=new TextEncoder(),encode=(event,data)=>encoder.encode('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n');
            const raw=encode('transport',{messages:transport});__recoveryCase.bytes=raw.byteLength;
            let closed=false,timer=0,offset=0;
            return new Response(new ReadableStream({start(controller){
              if(opts.signal)opts.signal.addEventListener('abort',()=>{if(!closed){__recoveryCase.aborts++;closed=true;clearTimeout(timer);controller.error(new DOMException('Aborted','AbortError'))}});
              controller.enqueue(encode('delta',{text:reply}));controller.enqueue(encode('reply_complete',{usage:{output_tokens:20}}));
              function next(){
                if(closed)return;
                if(offset<raw.length){controller.enqueue(raw.slice(offset,offset+131072));offset+=131072;timer=setTimeout(next,600)}
                else{controller.enqueue(encode('done',{usage:{output_tokens:20}}));closed=true;controller.close()}
              }
              next();
            },cancel(){closed=true;clearTimeout(timer)}}),{headers:{'Content-Type':'text/event-stream'}});
          };
        });
        await page.fill('#chat-input','检查前台正常分块传输');await page.click('#chat-send-btn');
        await page.waitForFunction(()=>__recoveryCase.posts===1);
        await page.waitForFunction(()=>!chatSending&&!chatRecoverInFlightBusy&&!chatInterruptedInFlightMessages().length,{},{timeout:20000});
        const evidence=await page.evaluate(()=>({posts:__recoveryCase.posts,receipts:__recoveryCase.receipts,aborts:__recoveryCase.aborts,
          recoveryStatuses:__recoveryCase.statuses.filter(s=>/补收|连接恢复/.test(s)),bytes:__recoveryCase.bytes,elapsed:Date.now()-__recoveryCase.started,
          contextExact:JSON.stringify(chatCurrentSession().transportMessages)===JSON.stringify(__recoveryCase.transport),
          replies:chatMessages.filter(m=>m.role==='assistant'&&m.text==='回复已经生成，历史正在正常分块传输。').length,
          foreground:!document.hidden,progressHidden:document.getElementById('chat-head-progress').hidden,errors:__fixtureErrors}));
        fs.writeFileSync(path.join(out,'foreground-evidence.json'),JSON.stringify(evidence,null,2));
        assert.equal(evidence.posts,1);assert.equal(evidence.aborts,0,JSON.stringify(evidence));assert.equal(evidence.receipts,0);
        assert(evidence.elapsed>8000,'the transfer must outlast the recovery threshold');
        assert.deepEqual(evidence.recoveryStatuses,[]);assert(evidence.contextExact);assert.equal(evidence.replies,1);
        assert(evidence.foreground&&evidence.progressHidden);assert.deepEqual(evidence.errors,[]);
        await page.screenshot({path:path.join(out,'foreground-complete.png')});return evidence;
      }finally{await context.close()}
    });
    await run('memory-ended handoff never flashes 补收, never duplicates banners, and distinguishes every stage',async()=>{
      const {context,page}=await boot();try{
        const nowSec=Date.now()/1000;
        const stages=[
          {found:false,pending:true,state:'running',phase:'waiting_background',phase_started_at:nowSec-40,assistant_text:'',background_wait:{purpose:'memory',started_at:nowSec-40,waited_seconds:40}},
          {found:false,pending:true,state:'running',phase:'requesting',phase_started_at:nowSec-3,assistant_text:'',background_wait_done:{purpose:'memory',ended_at:nowSec-3,waited_seconds:42}},
          {found:false,pending:true,state:'running',phase:'generating',phase_started_at:nowSec-2,assistant_text:'',assistant_thinking:'先想想怎么回复你'},
          {found:false,pending:true,state:'running',phase:'generating',phase_started_at:nowSec-1,assistant_text:'正在回复正文',assistant_thinking:'先想想怎么回复你'},
          {found:false,pending:true,state:'finalizing',phase:'finalizing',phase_started_at:nowSec,assistant_text:'记忆结束了，这是给你的完整回复。'},
          {found:true,pending:false,state:'complete',phase:'complete',turn_matched:true,assistant_text:'记忆结束了，这是给你的完整回复。',created_at:nowSec+1}
        ];
        await page.evaluate(stages=>{
          const turn='fixture-memory-handoff';
          const session=chatCurrentSession();
          session.messages=[{role:'user',text:'主动记忆期间发来的消息',ts:Date.now()-45000,inFlight:true,inFlightTurnId:turn}];
          chatMessages=session.messages;chatSaveLocalMessages();chatRenderMessages();
          window.__handoff={idx:0,statuses:[],snapshots:[]};
          const origStatus=chatSetStatus;
          chatSetStatus=function(text,startTs){
            __handoff.statuses.push(String(text));
            const res=origStatus(text,startTs);
            const waitBox=document.getElementById('chat-wait-actions');
            const bgBox=document.getElementById('chat-background-wait');
            const statusEl=document.getElementById('chat-status');
            const headEl=document.getElementById('chat-head-progress');
            __handoff.snapshots.push({
              text:String(text),
              dualBanners:!(waitBox&&waitBox.hidden)&&!(bgBox&&bgBox.hidden),
              headerStatus:statusEl?statusEl.textContent.trim():'',
              headProgress:headEl&&!headEl.hidden?headEl.textContent.trim():''
            });
            return res;
          };
          const origFetch=window.fetch;
          window.fetch=async function(input,options){
            const url=new URL(typeof input==='string'?input:input.url,location.href);
            if(url.pathname.endsWith('/ck/chat/last')){
              const s=stages[Math.min(__handoff.idx,stages.length-1)];
              __handoff.idx++;
              return fixtureJson(Object.assign({ok:true,turn_id:turn},s));
            }
            return origFetch(input,options);
          };
        },stages);

        const stageResults=[];
        for(let i=0;i<stages.length;i++){
          await page.evaluate(()=>chatRecoverInterruptedTurns({silent:true}));
          const snap=await page.evaluate(()=>({
            note:document.getElementById('chat-wait-note').textContent,
            waitVisible:!document.getElementById('chat-wait-actions').hidden,
            bgVisible:!document.getElementById('chat-background-wait').hidden,
            headerStatus:document.getElementById('chat-status').textContent.trim(),
            headProgress:document.getElementById('chat-head-progress').hidden?'':document.getElementById('chat-head-progress').textContent.trim(),
            replies:chatMessages.filter(m=>m.role==='assistant'&&m.turnId==='fixture-memory-handoff').length
          }));
          stageResults.push(snap);
        }

        const summary=await page.evaluate(()=>({
          statuses:__handoff.statuses,
          dualBannerCount:__handoff.snapshots.filter(s=>s.dualBanners).length,
          flashedRecover:__handoff.statuses.filter(s=>/正在补收回复|补收中/.test(s)),
          posts:__fixtureRequests.filter(r=>r.method==='POST'&&r.path.endsWith('/chat')).length,
          errors:__fixtureErrors
        }));

        assert.equal(summary.posts,0);
        assert.equal(summary.dualBannerCount,0,'wait banners must never overlap');
        assert.deepEqual(summary.flashedRecover,[],'silent recovery ticks must never flash 正在补收回复');
        assert.deepEqual(summary.errors,[]);

        assert.match(stageResults[0].note,/等待本次记忆调用结束/);
        assert.match(stageResults[0].headerStatus,/等待本次记忆结束/);
        assert.doesNotMatch(stageResults[0].headerStatus,/在线/);
        assert.match(stageResults[1].note,/消息已发送，后台请求尚未返回正文/);
        assert.match(stageResults[1].headerStatus,/对方正在输入/);
        assert.doesNotMatch(stageResults[1].headerStatus,/在线/);
        assert.match(stageResults[2].note,/小克正在思考/);
        assert.match(stageResults[2].headerStatus,/对方正在输入/);
        assert.match(stageResults[3].note,/小克仍在生成回复.*6 字/);
        assert.match(stageResults[3].headerStatus,/对方正在输入/);
        assert.match(stageResults[4].note,/小克已回复，后台正在保存并同步/);
        assert.match(stageResults[4].headerStatus,/正在同步回复/);
        assert.equal(stageResults[5].replies,1);
        assert.equal(stageResults[5].waitVisible,false);
        assert.match(stageResults[5].headerStatus,/在线/);

        return {stageResults,summary};
      }finally{await context.close()}
    });
    for(const fixture of ['stream-recovery','stream-completion'])await run(fixture+' retains its protocol guarantees',async()=>{
      const {context,page}=await boot();try{
        await page.evaluate(source=>window.__streamSource=source,fs.readFileSync(path.join(root,'script.js'),'utf8'));
        const result=await page.evaluate(fs.readFileSync(path.join(root,'tests/fixtures',fixture+'.js'),'utf8'));
        assert.deepEqual(await page.evaluate(()=>__fixtureErrors),[]);return result;
      }finally{await context.close()}
    });
  }finally{
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
    if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1});
