const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const out=process.env.CK_BROWSER_OUTPUT||'';
if(out)fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://local').pathname.slice(1)||'index.html',file=path.resolve(root,name);
 if(!file.startsWith(root+'/')||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 let data=fs.readFileSync(file);
 if(name==='index.html')data=Buffer.from(data.toString().replace(/<script src="(?:pwa|script-extra)\.js[^>]+><\/script>/g,''));
 if(name==='script.js')data=Buffer.from(data.toString().replace(/^init\(\);\s*$/m,''));
 res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':name.endsWith('.png')?'image/png':'text/html');res.end(data);
});
const fixture=async()=>{
 const assert=(x,m)=>{if(!x)throw Error(m)};
 const wait=async(fn,label)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}throw Error('condition timeout: '+label)};
 const $=id=>document.getElementById(id),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 localStorage.clear();$('loading-wrap').remove();
 document.body.classList.add('chat-active');$('tab-chat').classList.add('active');currentPanelTab='chat';
 CKBackendRoute.current.execution='claude_code_subscription';
 window.storedPanelKey=()=> 'fixture-panel';
 chatSessionsReady=true;apiProvidersLoaded=true;apiProviders={};
 // No background timers: every request below is caused by the step under test.
 chatMaybeAutoTrimAtIdleBoundary=()=>{};chatMaybeAutoClean=()=>{};chatMaybeRollDigestAtDayBoundary=()=>{};chatRefreshPreparedDigest=async()=>false;
 chatScheduleNightlySync=()=>{};chatAutoDigestSchedule=()=>{};chatStartReplyWatch=()=>()=>{};chatEnsureSessionsReady=()=>Promise.resolve();
 const notices=[];toast=text=>notices.push(String(text));
 const lockText='小克正在自动生成和复核截断总结，暂时不能发送';

 // Gateway double: the queue endpoint with the auto-window actions, and a chat endpoint that can refuse.
 const requests=[],srv={window:{state:'none',locked:false,run_id:'',stop_requested:false},run:null,chat:'locked',fail:false};
 const json=(data,status)=>new Response(JSON.stringify(data),{status:status||200,headers:{'Content-Type':'application/json'}});
 window.fetch=async(url,init)=>{
  url=String(url);init=init||{};
  if(url.split('&session_id=')[0]===chatNightlyEndpoint(chatLoadConfig())){
   const body=init.body?JSON.parse(init.body):null;requests.push({kind:body?(body.action||'sync'):'read',body});
   if(srv.fail)throw Error('offline');
   if(!body)return json({ok:true,sessions:[{session_id:'auto-1',revision:0,status:'idle',auto_window:srv.window,model_run:srv.run,snapshot:srv.snapshot}]});
   if(body.action==='server_trim_sync')return json({ok:true,recorded:true,receipt_id:body.check.receipt_id});
   if(body.action==='auto_window_arm'){
    if(!['running','paused'].includes(srv.window.state))srv.window={state:'armed',locked:false,run_id:body.model_run.id,stop_requested:false,context_tokens:body.auto_window.context_tokens};
    return json({ok:true,auto_window:srv.window});
   }
   if(body.action==='auto_window_disarm'){if(srv.window.state==='armed')srv.window={state:'none',locked:false,run_id:''};return json({ok:true});}
   if(body.action==='auto_window_config'){if(!body.enabled&&srv.window.state==='armed')srv.window={state:'none',locked:false,run_id:''};return json({ok:true,enabled:body.enabled});}
   if(body.action==='auto_window_stop'){srv.window=Object.assign({},srv.window,{stop_requested:true});return json({ok:true,auto_window:srv.window});}
   if(body.model_run){
    srv.run={id:body.model_run.id,state:'running',purpose:body.model_run.purpose};
    if(srv.window.state==='armed')srv.window={state:'none',locked:false,run_id:''};
   }
   if(body.cancel_model_run)srv.run=null;
   return json({ok:true,accepted_keys:[],status:'idle',auto_window:srv.window,model_run:srv.run});
  }
  if(init.method==='POST'&&url===chatEndpoint(chatLoadConfig())){
   requests.push({kind:'chat',body:JSON.parse(init.body)});
   return json({error:'自动整理进行中',code:'auto_digest_locked'},409);
  }
  return json({ok:true,enabled:false,ready:true});
 };

 const turn=(i,extra)=>[{role:'user',text:'第 '+i+' 轮提问',ts:1700000000000+i*60000,turnId:'t'+i},Object.assign({role:'assistant',text:'第 '+i+' 轮回答',ts:1700000000000+i*60000+1000,turnId:'t'+i},extra||{})];
 const last=size=>({apiCostStatus:'subscription',tkCtx:size});
 chatMessages=[].concat(turn(1),turn(2),turn(3),turn(4),turn(5,last(100000)));
 const session={id:'auto-1',title:'auto',messages:chatMessages,transportMessages:[],firstUserText:'',firstUserTs:0,created:Date.now(),updated:Date.now(),
  trimOverrideEnabled:true,trimConfig:{enabled:false,keep:2,minimum:1,roundLimitEnabled:false}};
 chatSessions=[session];chatActiveSessionId='auto-1';
 const base=chatLoadConfig();base.panelKey='fixture-panel';base.sessionId='auto-1';base.digestCurrentModel=true;base.dailyDigestEnabled=true;base.digestManualModel='claude-haiku-4-5';base.digestModelPolicy='sonnet55-adaptive-medium-v2';chatSaveConfigObject(base);
 const cfg=()=>chatLoadConfig();
 chatWriteForm(cfg());chatRenderDailyDigest(cfg());
 assert(cfg().digestAutoWindow===true&&$('chat-digest-auto-window'),'the switch exists and defaults on');
 assert(chatCurrentSession()===session&&chatPlanAutoTrimForPendingBatch(cfg(),[],{force:true,trigger:'manual_trim'}).trimmed,'fixture has rounds to cut');
 const kinds=()=>requests.filter(r=>r.kind!=='server_trim_sync').map(r=>r.kind).join(',');
 const sync=options=>chatSyncNightlyDigest(cfg(),Object.assign({session,force:true},options));

 // A. Below 150k nothing is sent at all.
 assert(await chatAutoDigestEvaluate()===false&&requests.length===0&&!session.digestAutoArm,'100k does not arm or even ask');
 chatMessages[chatMessages.length-1].tkCtx=149999;
 assert(await chatAutoDigestEvaluate()===false&&requests.length===0,'149999 does not arm');

 // A2. Prepare the cut before an incoming reply crosses the context threshold.
 // The arriving turn occupies the final retained slot, so the cut is exactly
 // what a manual trim would choose after that turn finishes.
 const prepared=chatAutoDigestPrepareChat(cfg(),session,[]);
 assert(prepared&&prepared.seed.enabled&&prepared.attempt.trim.keep===2&&prepared.attempt.trim.dropRounds===4,'pre-chat cut reserves the incoming retained turn');
 assert(prepared.seed.body.model_run.id===prepared.attempt.runId&&!prepared.seed.body.memory_cadence&&!prepared.seed.body.auto_window,'chat handoff carries the cut without overriding independent memory or claiming context');
 const beforeReply=chatMessages.slice();chatMessages.push(...turn(6,last(150000)));
 const afterReply=chatPlanAutoTrimForPendingBatch(cfg(),[],{force:true,trigger:'manual_trim'});
 assert(same(prepared.attempt.trim.keys,chatDigestMessageGroups(afterReply.droppedMessages).map(g=>g.key)),'pre-chat and completed-reply cuts retain exactly the same two turns');
 chatMessages=beforeReply;session.messages=chatMessages;
 const toTransport=m=>({role:m.role,content:[{type:'text',text:m.text}]});
 session.transportMessages=beforeReply.map(toTransport);
 const transportPrepared=chatAutoDigestPrepareChat(cfg(),session,[]);
 const incoming=turn(6,last(150000));chatMessages.push(...incoming);session.transportMessages.push(...incoming.map(toTransport));
 const transportAfterReply=chatPlanAutoTrimForPendingBatch(cfg(),[],{force:true,trigger:'manual_trim'});
 assert(transportPrepared&&transportPrepared.attempt.trim.dropRounds===4&&transportAfterReply.canonicalTransport&&transportAfterReply.transportDropped===4&&
   same(transportPrepared.attempt.trim.keys,chatDigestMessageGroups(transportAfterReply.droppedMessages).map(g=>g.key)),'canonical transport and local sources retain the same two completed turns');
 chatMessages=beforeReply.slice(0,-2);session.messages=chatMessages;session.transportMessages=[];
 const originalBusy=chatDigestReplyActive;chatDigestReplyActive=()=>true;
 session.digestAutoArmTry=prepared.attempt;
 assert(await chatAutoDigestEvaluate()===false&&requests.length===0&&session.digestAutoArmTry===prepared.attempt,'in-flight first-threshold reply does not revoke its pre-chat handoff');
 assert(chatAutoDigestReconcile(cfg(),session,{auto_window:{state:'none'}})===false&&session.digestAutoArmTry===prepared.attempt,'status reads preserve an in-flight handoff');
 chatDigestReplyActive=originalBusy;delete session.digestAutoArmTry;
 const recovered={role:'assistant',text:'recovered',apiCostStatus:'subscription'};
 chatAttachAssistantCost(recovered,{input_tokens_total:150000,context_input_tokens:150000,execution_backend:'claude_code_subscription',billing_status:'subscription'});
 assert(recovered.tkCtx===150000,'offline receipt retains the actual context for automatic admission');
 assert(chatUsageContextInput({usage:{input_tokens_total:300000,context_input_tokens:150000},upstream_rounds:2})===150000,'replayed receipt preserves the verified last request instead of aggregate tool input');

 // B. At 150k the arm carries a complete manual-start body and leaves no local request behind.
 chatMessages[chatMessages.length-1].tkCtx=150000;
 assert(await chatAutoDigestEvaluate()===true,'150k arms: '+kinds()+' '+notices.join('|'));
 assert(requests[requests.length-1].kind==='auto_window_arm'&&requests.slice(0,-1).every(r=>r.kind==='sync'||r.kind==='read'),'baseline first, then the arm: '+kinds());
 const armBody=requests[requests.length-1].body,arm=session.digestAutoArm;
 assert(arm&&arm.runId===armBody.model_run.id&&arm.contextTokens===150000&&arm.trim.immediate===true&&arm.trim.dropRounds===3&&arm.trim.keys.length===3,'the confirmed arm is stored');
 assert(!session.digestManualTrim&&!session.digestModelRun&&!session.digestAutoArmTry,'no manual request or run is left on the window');
 assert(armBody.auto_window.context_tokens===150000&&armBody.model_run.auto_window===true&&armBody.model_run.purpose==='trim'&&armBody.model_run.auto_resume_quota===true,'arm marks the run');
 assert(armBody.manual_request===String(arm.trim.requestedAt)&&same(armBody.candidate_keys,arm.trim.keys)&&armBody.session_id==='auto-1'&&armBody.memory_cadence&&armBody.base&&armBody.config.current_model===true,'arm body is the manual start body');
 assert(notices.length===0,'arming is silent: '+notices.join('|'));
 assert(chatDigestSyncView(session,cfg()).note.includes('已预约自动整理：额度快刷新时闲置 15 分钟、刚刷新后闲置 30 分钟才开始'),'armed note');
 assert(chatDigestPollingDelay(session,cfg())===60000,'armed windows are read once a minute');
 assert($('chat-auto-digest-bar').hidden&&$('chat-trim-cancel-manual').hidden!==false,'armed looks like nothing is pending');
 requests.length=0;
 assert(await chatAutoDigestEvaluate()===true&&!requests.some(r=>r.kind==='auto_window_arm')&&session.digestAutoArm===arm,'an unchanged window is not armed twice');

 // C. With an arm outstanding an upload is preceded by a read; a still-armed server then gets the ordinary body.
 requests.length=0;session.title='auto renamed';
 assert(await sync()===true&&kinds()==='read,sync','read first, then the ordinary upload: '+kinds());
 assert(requests[1].body.manual_request===''&&!requests[1].body.model_run&&!requests[1].body.action&&session.digestAutoArm===arm,'ordinary sync is unchanged while armed');

 // G. Failed preparation keeps the reservation; the accepted manual run supersedes it.
 requests.length=0;srv.fail=true;
 assert(await chatStartCurrentModelDigest('trim')===false,'failed preparation is not a started manual run');
 assert(requests.every(r=>r.kind!=='auto_window_disarm')&&session.digestAutoArm===arm,'failed preparation preserves the automatic reservation');
 srv.fail=false;
 requests.length=0;
 assert(await chatStartCurrentModelDigest('trim')===true,'manual start works: '+notices.join('|'));
 assert(requests.every(r=>r.kind!=='auto_window_disarm')&&!session.digestAutoArm,'accepted run replaces the arm without early withdrawal: '+kinds());
 const manualBody=requests[requests.length-1].body;
 assert(manualBody.model_run&&manualBody.model_run.auto_window===undefined&&!manualBody.action,'manual run is not marked automatic');
 const strip=b=>{const c=Object.assign({},b);delete c.action;delete c.auto_window;return Object.keys(c).sort()};
 assert(same(strip(armBody),strip(manualBody))&&same(armBody.candidate_keys,manualBody.candidate_keys)&&same(armBody.groups,manualBody.groups)&&same(armBody.config,manualBody.config)&&
  same(Object.keys(armBody.model_run).filter(k=>k!=='auto_window').sort(),Object.keys(manualBody.model_run).sort())&&same(armBody.model_run.route,manualBody.model_run.route),'arm and manual bodies have the same shape');
 // Back to an idle window for the rest.
 delete session.digestManualTrim;delete session.digestModelRun;srv.run=null;notices.length=0;
 await sync({readOnly:true});

 // An unanswered arm is remembered, so a run started from it can still be adopted.
 requests.length=0;srv.fail=true;chatMessages[chatMessages.length-1].tkCtx=230000;
 delete chatNightlySynced[chatNightlyScope(cfg())+':auto-1'];
 assert(await chatAutoDigestEvaluate()===false&&!session.digestAutoArm,'no confirmation, no arm');
 srv.fail=false;delete chatNightlySynced[chatNightlyScope(cfg())+':auto-1'];
 assert(await chatAutoDigestEvaluate()===true&&session.digestAutoArm&&session.digestAutoArm.contextTokens===230000&&!session.digestAutoArmTry,'armed again after the gateway answers: '+kinds());
 const arm2=session.digestAutoArm;

 // B2. Switching the feature off withdraws the arm.
 requests.length=0;$('chat-digest-auto-window').checked=false;await chatAutoDigestSaveSetting();
 assert(cfg().digestAutoWindow===false&&await chatAutoDigestEvaluate()===false&&kinds()==='auto_window_config'&&!session.digestAutoArm&&!session.digestAutoSetting,'explicit switch is acknowledged by the server: '+kinds());
 assert(chatSaveConfig(true).digestAutoWindow===false,'the form save keeps the switch');
 $('chat-digest-auto-window').checked=true;await chatAutoDigestSaveSetting();
 assert(await chatAutoDigestEvaluate()===true&&session.digestAutoArm&&session.digestAutoArm.runId!==arm2.runId,'switch on arms again');
 const arm3=session.digestAutoArm;

 // Missing local accounting and a temporary route selection cannot cancel a server arm.
 requests.length=0;chatMessages[chatMessages.length-1].tkCtx=0;
 assert(await chatAutoDigestEvaluate()===false&&requests.length===0&&session.digestAutoArm===arm3,'missing local context leaves the server task alone');
 CKBackendRoute.current.execution='direct_api';
 assert(await chatAutoDigestEvaluate()===false&&requests.length===0&&session.digestAutoArm===arm3,'route selection does not cancel');
 CKBackendRoute.current.execution='claude_code_subscription';chatMessages[chatMessages.length-1].tkCtx=230000;

 // C2. The server started the run: the upload is withheld and the run is adopted into the manual flow.
 srv.run={id:arm3.runId,state:'running',purpose:'trim'};srv.window={state:'running',locked:true,run_id:arm3.runId,stop_requested:false};
 requests.length=0;session.title='auto renamed again';
 await sync();
 assert(requests.length>0&&requests.every(r=>r.kind==='read'),'nothing is uploaded once the run started: '+kinds());
 assert(same(session.digestManualTrim,arm3.trim)&&same(session.digestModelRun,{id:arm3.runId,purpose:'trim',label:arm3.label,auto:true})&&!session.digestAutoArm,'the run is adopted');
 assert(chatDigestPollingDelay(session,cfg())===5000,'a running job is read every 5 seconds');
 requests.length=0;session.title='auto renamed while running';await sync();
 assert(kinds()==='read','still read-only while it runs: '+kinds());
 assert(chatDigestSyncView(session,cfg()).status==='自动整理进行中'&&!$('chat-trim-cancel-manual').hidden,'running shows as a job that can be cancelled');

 // E. Locked: the composer keeps the text and nothing is posted.
 const bar=$('chat-auto-digest-bar'),stop=$('chat-auto-digest-stop'),input=$('chat-input');
 assert(!bar.hidden&&$('chat-auto-digest-text').textContent==='小克正在自动生成和复核截断总结，暂不能发送'&&stop.textContent==='中止并解锁'&&!stop.disabled,'lock bar');
 requests.length=0;notices.length=0;input.value='先别发';const count=chatMessages.length;
 await chatSendMessage();
 assert(input.value==='先别发'&&chatMessages.length===count&&!requests.some(r=>r.kind==='chat')&&notices.includes(lockText),'send is held and the text stays: '+kinds());
 window.__barBox=()=>{const b=bar.getBoundingClientRect(),s=stop.getBoundingClientRect(),c=getComputedStyle(bar);return {hidden:bar.hidden,left:b.left,right:b.right,scroll:bar.scrollWidth,client:bar.clientWidth,button:s.height,buttonRight:s.right,inside:s.right<=b.right+0.5&&s.left>=b.left,color:c.color,background:c.backgroundColor,text:$('chat-auto-digest-text').textContent,disabled:stop.disabled}};
 window.__locked=window.__barBox();

 // Stop: one request, then the bar waits for the current step.
 requests.length=0;stop.click();await wait(()=>requests.length&&!chatAutoDigestStopBusy,'stop request');
 assert(kinds()==='auto_window_stop'&&same(requests[0].body,{action:'auto_window_stop',session_id:'auto-1'}),'stop sends the action: '+kinds());
 assert(!bar.hidden&&$('chat-auto-digest-text').textContent==='已请求中止：等当前这一步跑完后解锁'&&stop.disabled,'stop is acknowledged and the button is off');
 window.__stopping=window.__barBox();
 input.value='还是不能发';await chatSendMessage();assert(input.value==='还是不能发','still locked until the server unlocks');

 // Paused: unlocked again, note explains, polled every 30 seconds.
 srv.run.state='blocked';srv.window={state:'paused',locked:false,run_id:arm3.runId,stop_requested:false};
 await sync({readOnly:true});
 assert(bar.hidden&&!chatAutoDigestLocked(session)&&chatDigestSyncView(session,cfg()).note.includes('自动整理已暂停（额度保留/已中止），条件合适时自动继续'),'paused unlocks and says so');
 assert(chatDigestPollingDelay(session,cfg())===30000,'a paused job is read every 30 seconds');

 // E2. The gateway refuses a chat request this page thought was allowed: keep the text as a failed turn and refresh.
 delete session.digestManualTrim;delete session.digestModelRun;srv.run=null;srv.window={state:'none',locked:false,run_id:''};
 await sync({readOnly:true});assert(!chatAutoDigestLocked(session),'unlocked before the refused send');
 srv.window={state:'running',locked:true,run_id:'other-device',stop_requested:false};
 requests.length=0;notices.length=0;input.value='被网关拦下的话';
 await chatSendMessage();await wait(()=>notices.includes(lockText)&&!chatSending,'409 notice: '+notices.join('|')+' '+kinds());
 const kept=chatMessages.filter(m=>m.text==='被网关拦下的话');
 assert(requests.filter(r=>r.kind==='chat').length===1&&kept.length===1&&kept[0].role==='user'&&kept[0].sendFailed===true,'the refused text is kept as a failed turn');
 const posted=requests.find(r=>r.kind==='chat').body;
 assert(posted.auto_digest_seed&&posted.auto_digest_seed.enabled===true&&posted.auto_digest_seed.body.session_id===session.id&&
   posted.auto_digest_seed.body.model_run.id.startsWith('auto-chat-')&&posted.auto_digest_seed.body.candidate_keys.length>0,'ordinary send carries the full handoff through chatLockGatewayBody');
 assert(!posted.messages&&!posted.history&&!posted.auto_digest_seed.body.memory_cadence,'ordinary chat retains its cache restrictions and independent memory settings');
 await wait(()=>requests.some(r=>r.kind==='read')&&!bar.hidden,'status refresh after 409');
 assert(chatCurrentSession()===session&&chatAutoDigestLocked(session)&&requests.every(r=>r.kind!=='sync'),'the lock is shown and nothing is uploaded over the job: '+kinds());
 await sync({readOnly:true});requests.length=0;session.title='another name';await sync();
 assert(kinds()==='read','a job armed elsewhere is only read: '+kinds());
 // A lost manual submission must remain unconfirmed after an ordinary read of the old job.
 srv.window={state:'none',locked:false,run_id:''};srv.run={id:'old-manual',state:'cancelled'};
 delete session.digestAutoArm;delete session.digestAutoArmTry;
 session.digestModelRun={id:'unconfirmed-manual',purpose:'trim',label:'Sonnet',startState:'unconfirmed'};
 session.digestManualTrim={scope:chatDigestActiveScope(cfg()),requestedAt:Date.now(),dropRounds:3,keep:2,keys:[],immediate:true};
 await sync({readOnly:true});chatRenderNightlyStatus(session);
 const pendingView=chatDigestSyncView(session,cfg());
 assert(pendingView.status==='启动未确认'&&$('chat-trim-next').textContent.includes('启动未确认'),'old successful status read cannot restore the false wait');
 const pendingProgress=CKDigestProgress.view(session,{model_run:srv.run,status:'manual_only'},pendingView);
 assert(pendingProgress.stage==='启动未确认'&&!pendingProgress.running&&pendingProgress.elapsed==='—','unconfirmed run does not keep a waiting timer');
 assert(chatNormalizeSession(session).digestModelRun.startState==='unconfirmed','unconfirmed intent survives saved session normalization');

 // Server receipt is adopted without a cleanup upload or another model start.
 delete session.digestManualTrim;delete session.digestModelRun;delete session.digestAutoArm;delete session.digestAutoArmTry;
 srv.window={state:'none',locked:false,run_id:''};srv.run=null;
 chatMessages=[].concat(turn(1),turn(2),turn(3),turn(4),turn(5,last(170000)));session.messages=chatMessages;
 session.transportMessages=chatMessages.map(toTransport);
 const originalRows=chatMessages.slice(),originalTransport=session.transportMessages.slice();
 const sourceKeys=chatDigestMessageGroups(originalRows.slice(0,6)).map(g=>g.key);
 const sourceStamps=CKChatHistory.transportTurnGroups(originalTransport).slice(0,3).map(t=>chatDigestStamp(chatDigestTransportRows(originalTransport.slice(t.startIndex,t.endIndex))));
 const snapshot={revision:20,config:chatNightlyConfig(cfg()),base:{entries:[{id:'cycle-fixture',kind:'cycle',sequence:1,active:true,dayKey:chatDailyDigestDayKey(Date.now()),text:'已核对的前三轮总结。',covered:sourceKeys,brief:null,createdAt:Date.now()}],rollup:null,omitted:[]},
   server_trim:{id:'server-'+'a'.repeat(24),run_id:'server-fixture',session_id:session.id,drop_rounds:3,keep:2,before_rounds:5,after_rounds:2,
     keys:sourceKeys,turn_stamps:sourceStamps,local_turn_stamps:sourceStamps,completed_at:Date.now()/1000,transport_messages:originalTransport.slice(6)}};
 const oldPack=chatDigestPackReady;chatDigestPackReady=()=>false;
 const pending=[{key:sourceKeys[0],messages:[{role:'user',text:'未移除的来源',ts:1}]}];
 session.digestPending=pending;localStorage.setItem(chatNightlyOutboxKey(session),JSON.stringify(pending));
 const oldOutbox=localStorage.getItem(chatNightlyOutboxKey(session));requests.length=0;
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='conflict'&&session.digestPending===pending&&localStorage.getItem(chatNightlyOutboxKey(session))===oldOutbox&&same(chatMessages,originalRows),'an unready pack leaves history and durable sources untouched');
 chatDigestPackReady=oldPack;
 chatMessages[0]=Object.assign({},chatMessages[0],{text:'本机修改了提问'});session.messages=chatMessages;
 // One differing turn no longer blocks the receipt: the proven turns leave
 // and the edited turn stays displayed in front of the retained turns.
 const beforeEdit=JSON.stringify({d:session.dailyDigests||null,t:session.digestServerTrim||null,s:session.digestLastSync||null});
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='applied'&&chatMessages[0].text==='本机修改了提问'&&CKChatHistory.localTurnGroups(chatMessages).length===3&&
   same(chatMessages.slice(2),originalRows.slice(6))&&same(session.transportMessages,snapshot.server_trim.transport_messages)&&requests.length===0,'same source key with edited text never loses the edit');
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='current'&&chatMessages[0].text==='本机修改了提问'&&CKChatHistory.localTurnGroups(chatMessages).length===3,'a kept edited turn does not disturb the next check');
 (function(saved){session.dailyDigests=saved.d||undefined;session.digestServerTrim=saved.t||undefined;session.digestLastSync=saved.s||undefined;})(JSON.parse(beforeEdit));
 delete session.digestServerTrimCheck;session.transportMessages=originalTransport.slice();
 session.digestPending=pending;localStorage.setItem(chatNightlyOutboxKey(session),oldOutbox);
 chatMessages=originalRows.slice();session.messages=chatMessages;
 const signed={type:'thinking',thinking:'保留的签名块',signature:'fixture-signature'};
 snapshot.server_trim.transport_messages[3].content.unshift(signed);
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='applied'&&CKChatHistory.localTurnGroups(chatMessages).length===2&&same(session.transportMessages,snapshot.server_trim.transport_messages),'server receipt trims exactly three local and canonical turns');
 assert(session.transportMessages[3].content[0].signature==='fixture-signature'&&session.dailyDigests[0].text==='已核对的前三轮总结。'&&requests.length===0,'server result and signed retained blocks survive with no business request');
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='current'&&requests.length===0,'same receipt is idempotent');
 assert(chatNormalizeSession(session).digestServerTrim.id===snapshot.server_trim.id&&chatAutoDigestContext(session)===0,'the saved receipt fences old context after reopening');

 // The same marker is insufficient if a late local restore brought the old
 // prefix back. A sync click must read and reapply the existing receipt.
 chatMessages=originalRows.slice();session.messages=chatMessages;session.transportMessages=originalTransport.slice();
 session.digestManualTrim={scope:chatNightlyScope(cfg()),keys:sourceKeys.slice(),keep:2,dropRounds:3,immediate:true,requestedAt:snapshot.server_trim.completed_at*1000-3600000};
 session.digestModelRun={id:'old-unconfirmed-manual',purpose:'trim',startState:'unconfirmed'};
 session.digestLastSync={id:'old-zero-round-sync',scope:chatNightlyScope(cfg()),at:1,rounds:0,status:'pending'};
 srv.snapshot=snapshot;srv.run={id:snapshot.server_trim.run_id,state:'succeeded'};srv.window={state:'completed',locked:false};requests.length=0;
 assert(await chatDigestSyncNow()===true&&kinds()==='read','explicit sync reads the completed receipt instead of uploading the old history');
 assert(CKChatHistory.localTurnGroups(chatMessages).length===2&&CKChatHistory.transportTurnGroups(session.transportMessages).length===2,'a restored prefix is cut despite a matching saved receipt ID');
 assert(!session.digestManualTrim&&!session.digestModelRun&&chatDigestSyncView(session,cfg()).status==='同步完成'&&session.digestLastSync.rounds===3,'the older unconfirmed manual intent retires into the actual server result');
 session.digestLastSync={id:'older-sync-after-local-cut',scope:chatNightlyScope(cfg()),at:1,rounds:0,status:'pending'};requests.length=0;
 assert(await chatDigestSyncNow()===true&&kinds()==='read'&&session.digestLastSync.rounds===3,'a validated current receipt also retires an older pending zero-round sync');
 for(const restoredPrefix of [true,false]){
  chatMessages=originalRows.slice(restoredPrefix?0:6);session.messages=chatMessages;
  session.transportMessages=originalTransport.slice(restoredPrefix?0:6);
  session.digestManualTrim={scope:chatNightlyScope(cfg()),keys:sourceKeys.slice(),keep:2,dropRounds:3,immediate:true,requestedAt:snapshot.server_trim.completed_at*1000-3600000};
  session.digestModelRun={id:'manual-legacy-before-v436',purpose:'trim',label:'Sonnet'};
  delete session.digestLastSync;
  assert(chatNormalizeSession(session).digestModelRun.startState===undefined,'legacy persisted runs genuinely have no confirmation field');
  assert(chatDigestSyncView(session,cfg()).status==='启动未确认','a legacy run starts with the reported unconfirmed state');
  requests.length=0;
  assert(await chatDigestSyncNow()===true&&kinds()==='read','a legacy manual intent reads the receipt even when local preparation looks ready');
  assert(!session.digestManualTrim&&!session.digestModelRun&&chatDigestSyncView(session,cfg()).status==='同步完成'&&session.digestLastSync.rounds===3,'both restored and already-cut legacy histories retire the obsolete intent');
  const observation=requests.find(r=>r.kind==='server_trim_sync');
  assert(observation&&observation.body.check.synced===true&&observation.body.check.local_after===2&&observation.body.check.transport_after===2,'the actual click reports the completed local and protocol cut');
  assert(!JSON.stringify(observation.body).includes('第 1 轮提问'),'sync observations contain fingerprints instead of conversation text');
 }
 const later={scope:chatNightlyScope(cfg()),keys:sourceKeys,keep:2,dropRounds:3,requestedAt:snapshot.server_trim.completed_at*1000+1000};
 session.digestManualTrim=later;session.digestModelRun={id:'newer-manual',purpose:'trim',startState:'unconfirmed'};
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='current'&&session.digestManualTrim===later&&session.digestModelRun.id==='newer-manual','a newer manual request survives an older completed receipt');
 delete session.digestModelRun.startState;
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='current'&&session.digestManualTrim===later&&session.digestModelRun.id==='newer-manual','a newer legacy request also survives the old receipt');
 session.digestManualTrim=Object.assign({},later,{requestedAt:snapshot.server_trim.completed_at*1000-1000});session.digestModelRun.startState='accepted';
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='current'&&session.digestModelRun.startState==='accepted','an accepted different run is not treated as an unconfirmed legacy intent');
 delete session.digestManualTrim;delete session.digestModelRun;

 // Established visible history can merge an unanswered user input with the
 // next turn. Canonical source proof still accounts for all four source turns.
 const mergedCanonical=[].concat(turn(11),turn(12),turn(13),turn(14),turn(15),turn(16)).map(toTransport);
 mergedCanonical.splice(1,1);
 const signedExpired={type:'thinking',thinking:'已到期的思考',signature:'expired-fixture'};
 const oldImage={type:'image',source:{type:'base64',media_type:'image/png',data:'fixture'}};
 mergedCanonical[7].content.push(oldImage);mergedCanonical[10].content.unshift(signedExpired);
 const cleanedCanonical=mergedCanonical.map(m=>Object.assign({},m,{content:m.content.filter(b=>!['image','thinking'].includes(b.type))}));
 const mergedRows=chatDigestTransportRows(cleanedCanonical).map((m,i)=>Object.assign({ts:1700000000000+i*1000},m));
 chatMessages=mergedRows;session.messages=chatMessages;session.transportMessages=cleanedCanonical;
 const canonicalTurns=CKChatHistory.transportTurnGroups(cleanedCanonical),prefixEnd=canonicalTurns[4].startIndex;
 const receiptKeys=['canonical-11','canonical-12','canonical-13','canonical-14'];
 const mergedStamps=canonicalTurns.slice(0,4).map(t=>chatDigestStamp(chatDigestTransportRows(cleanedCanonical.slice(t.startIndex,t.endIndex))));
 const mergedSnapshot={revision:21,config:chatNightlyConfig(cfg()),base:{entries:[{id:'merged-cycle',kind:'cycle',sequence:2,active:true,dayKey:chatDailyDigestDayKey(Date.now()),text:'已核对的四轮总结。',covered:receiptKeys,brief:null,createdAt:Date.now()}],rollup:null,omitted:[]},
   server_trim:{id:'server-'+'b'.repeat(24),run_id:'merged-server-fixture',session_id:session.id,drop_rounds:4,keep:2,before_rounds:6,after_rounds:2,
     keys:receiptKeys,turn_stamps:mergedStamps,local_turn_stamps:mergedStamps,completed_at:Date.now()/1000,transport_messages:mergedCanonical.slice(prefixEnd)}};
 const visibleGroups=CKChatHistory.localTurnGroups(mergedRows),visibleSource=mergedRows.slice(0,visibleGroups[3].startIndex);
 session.digestManualTrim={scope:chatNightlyScope(cfg()),keys:chatDigestMessageGroups(visibleSource).map(g=>g.key),keep:2,dropRounds:3,immediate:true,requestedAt:mergedSnapshot.server_trim.completed_at*1000-3600000};
 session.digestModelRun={id:'merged-old-manual',purpose:'trim',startState:'unconfirmed'};
 assert(visibleGroups.length===5&&chatAutoDigestApplyServerTrim(cfg(),session,mergedSnapshot)==='applied','ordered canonical proof safely aligns five visible groups with six protocol rounds');
 assert(CKChatHistory.localTurnGroups(chatMessages).length===2&&CKChatHistory.transportTurnGroups(session.transportMessages).length===2&&!session.digestManualTrim&&!session.digestModelRun,'the covered older request retires after the merged source is removed');
 assert(session.transportMessages.every(m=>m.content.every(b=>!['image','thinking'].includes(b.type))),'receipt adoption preserves existing image and thinking expiry');
 assert(chatAutoDigestApplyServerTrim(cfg(),session,mergedSnapshot)==='current','a cleaned merged receipt remains idempotent');
 // The phone may retain an older image after the server cleaned its copy.
 // Recognition must leave the retained local image and original text intact.
 const phoneImageTransport=mergedCanonical.map(m=>Object.assign({},m,{content:m.content.filter(b=>b.type!=='thinking')}));
 const phoneImageRows=chatDigestTransportRows(phoneImageTransport).map((m,i)=>Object.assign({ts:1700000000000+i*1000},m));
 const cleanedImageSnapshot=Object.assign({},mergedSnapshot,{server_trim:Object.assign({},mergedSnapshot.server_trim,{transport_messages:cleanedCanonical.slice(prefixEnd)})});
 chatMessages=phoneImageRows;session.messages=chatMessages;session.transportMessages=phoneImageTransport;
 delete session.digestServerTrim;
 assert(chatAutoDigestApplyServerTrim(cfg(),session,cleanedImageSnapshot)==='applied','a retained phone image does not block an otherwise proven server cut');
 assert(CKChatHistory.localTurnGroups(chatMessages).length===2&&CKChatHistory.transportTurnGroups(session.transportMessages).length===2&&session.transportMessages[0].content.includes(oldImage),'the retained phone image survives boundary recognition');
 assert(chatAutoDigestApplyServerTrim(cfg(),session,cleanedImageSnapshot)==='current','a retained phone image remains idempotent after the cut');
 chatMessages=phoneImageRows.map(m=>Object.assign({},m));session.messages=chatMessages;
 const editedImageTransport=phoneImageTransport.map(m=>Object.assign({},m,{content:m.content.map(b=>Object.assign({},b))}));
 editedImageTransport[prefixEnd].content[0].text='保留区的新编辑';session.transportMessages=editedImageTransport;
 const editedImageRows=chatMessages.slice(),editedImagePending=localStorage.getItem(chatNightlyOutboxKey(session));
 assert(chatAutoDigestApplyServerTrim(cfg(),session,cleanedImageSnapshot)==='conflict'&&same(chatMessages,editedImageRows)&&localStorage.getItem(chatNightlyOutboxKey(session))===editedImagePending,'image cleanup cannot hide edited retained text or consume its durable sources');
 const sourceImageTransport=phoneImageTransport.map(m=>Object.assign({},m,{content:m.content.slice()}));
 sourceImageTransport[0].content.push(oldImage);session.transportMessages=sourceImageTransport;
 assert(chatAutoDigestApplyServerTrim(cfg(),session,cleanedImageSnapshot)==='conflict'&&same(chatMessages,editedImageRows),'retained-image recognition does not relax original source prefix fingerprints');
 // Recovery can already have replaced the hidden history with the retained
 // tail. The removed source manifest still proves the older visible merge.
 const manifestRows=chatDigestTransportRows(cleanedCanonical.slice(0,prefixEnd));
 const displayManifest=[{role:'user',first:0,last:1,stamp:chatDigestStamp({role:'user',text:manifestRows[0].text+'\n\n'+manifestRows[1].text})},
   {role:'assistant',first:1,last:1,stamp:chatDigestStamp(manifestRows[2])}].concat(manifestRows.slice(3).map((m,i)=>({role:m.role,first:2+Math.floor(i/2),last:2+Math.floor(i/2),stamp:chatDigestStamp(m)})));
 const manifestSnapshot=Object.assign({},cleanedImageSnapshot,{server_trim:Object.assign({},cleanedImageSnapshot.server_trim,{display_source:displayManifest})});
 chatMessages=mergedRows.slice();session.messages=chatMessages;session.transportMessages=cleanedCanonical.slice(prefixEnd);
 session.digestManualTrim={scope:chatNightlyScope(cfg()),keys:chatDigestMessageGroups(visibleSource).map(g=>g.key),keep:2,dropRounds:3,requestedAt:manifestSnapshot.server_trim.completed_at*1000-1000};
 session.digestModelRun={id:'legacy-visible-merge',purpose:'trim'};delete session.digestServerTrim;
 assert(chatAutoDigestApplyServerTrim(cfg(),session,manifestSnapshot)==='applied'&&session.digestServerTrimCheck.source_manifest_used,'source fingerprints align an old visible merge after hidden history recovery');
 assert(CKChatHistory.localTurnGroups(chatMessages).length===2&&CKChatHistory.transportTurnGroups(session.transportMessages).length===2&&!session.digestManualTrim&&!session.digestModelRun,'source manifest retires only the proven old visible request');
 chatMessages=mergedRows.map(m=>Object.assign({},m));chatMessages[0].text='旧记录中的新编辑';session.messages=chatMessages;
 const manifestEdited=chatMessages.slice();
 const manifestResult=chatAutoDigestApplyServerTrim(cfg(),session,manifestSnapshot);
 assert(['applied','current','conflict'].includes(manifestResult)&&chatMessages[0]===manifestEdited[0]&&chatMessages[0].text==='旧记录中的新编辑','an old source manifest cannot remove newly edited visible text');
 const repeatedTransport=originalTransport.map(m=>Object.assign({},m,{content:m.content.map(b=>Object.assign({},b))}));
 repeatedTransport[6].content[0].text=repeatedTransport[0].content[0].text;repeatedTransport[7].content[0].text=repeatedTransport[1].content[0].text;
 const repeatedRows=chatDigestTransportRows(repeatedTransport.slice(6)).map((m,i)=>Object.assign({ts:1700009990000+i*1000,turnId:'retained-'+Math.floor(i/2)},m));
 chatMessages=repeatedRows;session.messages=chatMessages;session.transportMessages=repeatedTransport.slice(6);delete session.digestServerTrim;
 const repeatedSnapshot=Object.assign({},snapshot,{server_trim:Object.assign({},snapshot.server_trim,{transport_messages:repeatedTransport.slice(6)})});
 assert(chatAutoDigestApplyServerTrim(cfg(),session,repeatedSnapshot)==='applied'&&same(chatMessages,repeatedRows)&&session.digestServerTrimCheck.local_drop===0,'retained repeated text is not mistaken for an old covered source');
 // Empty original user text can leave an assistant-only display record that
 // localTurnGroups filters out. Its complete source span still needs proof.
 const orphanCanonical=JSON.parse(JSON.stringify(originalTransport));orphanCanonical[4].content[0].text='';
 const orphanRows=originalRows.filter((m,i)=>i!==4),orphanVisible=chatDigestTransportRows(orphanCanonical.slice(0,6));
 const orphanStamps=CKChatHistory.transportTurnGroups(orphanCanonical).slice(0,3).map(t=>chatDigestStamp(chatDigestTransportRows(orphanCanonical.slice(t.startIndex,t.endIndex))));
 const orphanManifest=orphanVisible.slice(0,3).map((m,i)=>({role:m.role,stamp:chatDigestStamp(m),first:Math.floor(i/2),last:Math.floor(i/2)}));
 orphanManifest.push({role:'assistant',first:1,last:2,stamp:chatDigestStamp({role:'assistant',text:orphanVisible[3].text+'\n\n'+orphanVisible[4].text})});
 const orphanSnapshot=Object.assign({},snapshot,{server_trim:Object.assign({},snapshot.server_trim,{turn_stamps:orphanStamps,local_turn_stamps:orphanStamps,display_source:orphanManifest,transport_messages:orphanCanonical.slice(6)})});
 for(const recoveredHidden of [false,true]){
  chatMessages=orphanRows.map(m=>Object.assign({},m));session.messages=chatMessages;session.transportMessages=orphanCanonical.slice(recoveredHidden?6:0);delete session.digestServerTrim;
  assert(CKChatHistory.localTurnGroups(chatMessages).length===4&&chatAutoDigestApplyServerTrim(cfg(),session,orphanSnapshot)==='applied','an unchanged assistant-only source is verified across the complete removed span');
  assert(CKChatHistory.localTurnGroups(chatMessages).length===2&&CKChatHistory.transportTurnGroups(session.transportMessages).length===2,'complete source span proof retains both canonical and visible tails');
  chatMessages=orphanRows.map(m=>Object.assign({},m));chatMessages[4].text+=' 本机新增的修改';session.messages=chatMessages;session.transportMessages=orphanCanonical.slice(recoveredHidden?6:0);
  const orphanEdited=chatMessages.slice(),orphanOutbox=localStorage.getItem(chatNightlyOutboxKey(session));
  assert(chatAutoDigestApplyServerTrim(cfg(),session,orphanSnapshot)==='conflict'&&same(chatMessages,orphanEdited)&&localStorage.getItem(chatNightlyOutboxKey(session))===orphanOutbox,'a filtered assistant-only edit survives both original and recovered hidden histories');
  chatMessages=orphanRows.map(m=>Object.assign({},m));chatMessages[4].ts=orphanSnapshot.server_trim.completed_at*1000+60000;session.messages=chatMessages;
  const laterOrphan=chatMessages.slice();
  assert(chatAutoDigestApplyServerTrim(cfg(),session,orphanSnapshot)==='conflict'&&same(chatMessages,laterOrphan),'a newly dated assistant-only record cannot be consumed by an older receipt');
 }
 // Phone observation 2026-11-24: some displayed turns differ slightly from
 // the canonical text and one canonical turn is not displayed at all. The
 // proven turns leave, the differing turn stays and the old request retires.
 chatMessages=originalRows.map(m=>Object.assign({},m));chatMessages[1].text+=' 显示差异';chatMessages[3].text+='\n';chatMessages.splice(4,2);
 session.messages=chatMessages;session.transportMessages=originalTransport.slice();delete session.digestServerTrim;
 session.digestManualTrim={scope:chatNightlyScope(cfg()),keys:chatDigestMessageGroups(originalRows.slice(0,6)).map(g=>g.key).concat('lk:not-displayed'),keep:2,dropRounds:3,immediate:true,requestedAt:snapshot.server_trim.completed_at*1000-3600000};
 session.digestModelRun={id:'legacy-phone-request',purpose:'trim'};
 const phoneDiffer=chatMessages[1];
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='applied'&&chatMessages[1]===phoneDiffer&&CKChatHistory.localTurnGroups(chatMessages).length===3&&
   same(chatMessages.slice(2),originalRows.slice(6))&&same(session.transportMessages,snapshot.server_trim.transport_messages),'differing and undisplayed source turns do not block the proven turns');
 assert(!session.digestManualTrim&&!session.digestModelRun&&session.digestServerTrimCheck.synced===true&&session.digestServerTrimCheck.local_after===3,'a proven canonical prefix retires the old request whose keys are no longer displayed');
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='current'&&CKChatHistory.localTurnGroups(chatMessages).length===3,'the kept differing turn stays idempotent');
 session.digestServerTrim={id:snapshot.server_trim.id,scope:chatNightlyScope(cfg()),at:snapshot.server_trim.completed_at*1000,localKeys:sourceKeys};
 session.dailyDigests=snapshot.base.entries;
 chatMessages=originalRows.map(m=>Object.assign({},m));chatMessages[0].text='恢复后编辑的原问题';session.messages=chatMessages;
 session.transportMessages=originalTransport.slice();
 assert(chatAutoDigestApplyServerTrim(cfg(),session,snapshot)==='applied'&&chatMessages[0].text==='恢复后编辑的原问题'&&CKChatHistory.localTurnGroups(chatMessages).length===3,'a matching receipt marker cannot erase newly edited source text');
 chatMessages=originalRows.slice(6);session.messages=chatMessages;session.transportMessages=originalTransport.slice(6);
 const ack=chatLockGatewayBody({session_id:session.id});
 assert(ack.server_trim_id===snapshot.server_trim.id&&!chatLockGatewayBody({session_id:'another'}).server_trim_id,'chat acknowledges only the current session and scope receipt');

 // A phone can retain one unmatched display turn while losing its protocol.
 // Recover every completed server turn, keeping display edits and live cache blocks.
 const extra=turn(99).map(m=>Object.assign({},m,{text:'保留的本机内容 '+m.role})),newer=turn(6);
 const canonical=originalTransport.slice(6).concat(newer.map(toTransport));
 canonical[canonical.length-1].content.unshift({type:'thinking',thinking:'仍有效的缓存块',signature:'fixture-current-cache'});
 const recoverySnapshot=Object.assign({},snapshot,{server_trim:Object.assign({},snapshot.server_trim,{
  current_transport_messages:canonical,current_transport_updated:Date.now()/1000})});
 chatMessages=extra.concat(originalRows.slice(6),newer);session.messages=chatMessages;
 const displayBefore=JSON.stringify(chatMessages);
 session.transportMessages=[];session.cacheRebuildPending=false;delete session.digestServerTrim;
 assert(chatAutoDigestApplyServerTrim(cfg(),session,recoverySnapshot)==='applied','missing protocol does not block a committed server recovery');
 assert(JSON.stringify(chatMessages)===displayBefore&&same(session.transportMessages,canonical),'unmatched local records and newer canonical replies survive recovery');
 assert(session.cacheRebuildPending===false&&canonical[canonical.length-1].content[0].type==='thinking','protocol recovery keeps live signed blocks without forcing cache rebuilding');
 session.transportMessages=[];session.cacheRebuildPending=false;
 assert(chatAutoDigestApplyServerTrim(cfg(),session,recoverySnapshot)==='current'&&same(session.transportMessages,canonical),'reopening recovers the same complete canonical history idempotently');
 assert(JSON.stringify(chatMessages)===displayBefore&&session.cacheRebuildPending===false,'repeat recovery leaves display edits and cache state unchanged');
 srv.snapshot=null;srv.run=null;srv.window={state:'none',locked:false};

 // A reviewed manual run can cover separate display and transport groups.
 const extraDisplay=turn(42),expandedRows=originalRows.slice(0,6).concat(extraDisplay);
 const displayKeys=chatDigestMessageGroups(expandedRows).map(g=>g.key);
 const ordered=['tr:1','tr:2',sourceKeys[2]],coverage=ordered.concat(displayKeys.filter(k=>!ordered.includes(k)));
 const extended=JSON.parse(JSON.stringify(snapshot));
 extended.base.entries[0].covered=coverage;
 Object.assign(extended.server_trim,{id:'server-'+'d'.repeat(24),run_id:'manual-covered',keys:coverage,canonical_source_keys:ordered});
 const suffix=originalRows.slice(6).concat(turn(60,last(149000)));
 const resetExpanded=()=>{
  delete session.digestServerTrim;delete session.digestLastSync;
  chatMessages=expandedRows.concat(suffix);session.messages=chatMessages;
  session.transportMessages=suffix.map(toTransport);
  session.digestManualTrim={scope:chatNightlyScope(cfg()),keys:displayKeys,keep:1,dropRounds:3,requestedAt:extended.server_trim.completed_at*1000-1000};
  session.digestModelRun={id:'manual-covered',purpose:'trim',startState:'accepted'};
 };
 resetExpanded();
 for(const canonical of [undefined,ordered.slice(1),ordered.slice().reverse()]){
  const invalid={...extended,server_trim:{...extended.server_trim,canonical_source_keys:canonical}};
  assert(chatAutoDigestApplyServerTrim(cfg(),session,invalid)==='conflict'&&session.digestServerTrimCheck.reason==='invalid_receipt'&&chatMessages.length===expandedRows.length+suffix.length,'an oversized source list needs a complete verified turn list');
 }
 const incomplete=JSON.parse(JSON.stringify(extended));incomplete.base.entries[0].covered.pop();
 assert(chatAutoDigestApplyServerTrim(cfg(),session,incomplete)==='conflict'&&session.digestServerTrimCheck.reason==='source_coverage'&&session.digestModelRun,'even the extra display groups require saved coverage');
 assert(chatAutoDigestApplyServerTrim(cfg(),session,extended)==='applied'&&same(chatMessages,suffix)&&!session.digestManualTrim&&!session.digestModelRun,'the same accepted run is retired with its extra retained turns and newer replies intact');
 assert(chatAutoDigestApplyServerTrim(cfg(),session,extended)==='current'&&same(chatMessages,suffix)&&session.digestServerTrimCheck.local_drop===0,'extended receipts do not remove a second prefix');
 resetExpanded();session.digestModelRun.id='other-accepted';
 chatMessages[0]={...chatMessages[0],text:'保留本机编辑'};
 chatMessages[2]={...chatMessages[2],versions:[{ts:extended.server_trim.completed_at*1000+1000}]};
 chatMessages[4]={...chatMessages[4],inFlight:true};
 assert(chatAutoDigestApplyServerTrim(cfg(),session,extended)==='conflict'&&session.digestServerTrimCheck.reason==='reply_active'&&chatMessages.length===expandedRows.length+suffix.length,'wait for any in-flight turn without changing history');
 chatMessages[4]={...chatMessages[4],inFlight:false,sendFailed:true};
 assert(chatAutoDigestApplyServerTrim(cfg(),session,extended)==='applied'&&chatMessages[0].text==='保留本机编辑'&&chatMessages.length===6+suffix.length&&same(chatMessages.slice(6),suffix)&&session.digestModelRun.id==='other-accepted','preserve local edits, newer versions, unsent turns and other accepted runs');
 resetExpanded();session.transportMessages=originalTransport.slice(0,6).concat(suffix.map(toTransport));
 assert(chatAutoDigestApplyServerTrim(cfg(),session,extended)==='applied'&&same(chatMessages,suffix)&&same(session.transportMessages,suffix.map(toTransport)),'the original uncut transport loses exactly its proven prefix');

 // An offline switch remains visibly pending across local reload, then retries only the setting.
 requests.length=0;srv.fail=true;$('chat-digest-auto-window').checked=false;
 assert(await chatAutoDigestSaveSetting()===false&&session.digestAutoSetting.failed&&chatNormalizeSession(session).digestAutoSetting.id===session.digestAutoSetting.id,'offline control is durable');
 assert(chatDigestSyncView(session,cfg()).note.includes('尚未送达服务器'),'offline setting does not claim server success');
 srv.fail=false;session.digestAutoSetting.retryAt=0;
 assert(await chatAutoDigestFlushSettings(cfg())===true&&!session.digestAutoSetting&&requests.every(r=>r.kind==='auto_window_config'),'reconnect acknowledges the same setting without generating a summary');
 return true;
};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
 try{for(const [width,dark] of [[320,false],[390,false],[390,true],[1280,false]]){
  const page=await browser.newPage({viewport:{width,height:800}}),errors=[];
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.waitForFunction(()=>typeof chatRenderMessages==='function'&&typeof CKChatHistory==='object'&&typeof chatAutoDigestEvaluate==='function');
  await page.evaluate(d=>document.body.classList.toggle('dark',d),dark);
  assert.equal(await page.evaluate(fixture),true);
  const label=' at '+width+(dark?' dark':'');
  for(const name of ['__locked','__stopping']){
   const box=await page.evaluate(n=>window[n],name);
   assert(!box.hidden&&box.left>=0&&box.right<=width&&box.scroll<=box.client+1&&box.inside,'the bar fits the viewport: '+name+label+JSON.stringify(box));
   assert(box.button>=44,'the button is a full touch target: '+name+label);
   const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number),lum=c=>{const [r,g,b]=rgb(c).map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*r+0.7152*g+0.0722*b};
   const a=lum(box.color),b=lum(box.background),ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
   assert(ratio>=4.5,'text is readable: '+name+label+' '+ratio.toFixed(2));
  }
  assert.deepEqual(errors,[]);
  console.log(width+' '+dark+': auto digest window PASS');
  await page.close();
 }}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
