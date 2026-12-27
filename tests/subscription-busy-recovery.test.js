const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../script.js'),'utf8');
function extract(name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,name);
  const brace=source.indexOf('{',start);let depth=0;
  for(let i=brace;i<source.length;i++){
    if(source[i]==='{')depth++;
    if(source[i]==='}'&&--depth===0)return (source.slice(start-6,start)==='async '?'async ':'')+source.slice(start,i+1);
  }
  throw new Error(name);
}
function fixture(messages,receipt){
  const session={id:'fixture',messages,transportMessages:[],transportUpdated:0};
  const calls={reads:[],saved:0,scheduled:[],statuses:[]};
  const ctx={Date,Math,Number,String,Array,JSON,console,chatMessages:messages,chatActiveSessionId:'fixture',
    chatSending:false,chatRecoverInFlightBusy:false,chatActiveRequest:null,CHAT_MAX_TRANSPORT_MESSAGES:1000,
    chatCurrentSession:()=>session,chatLoadConfig:()=>({sessionId:'fixture',splitAssistantReplies:false}),
    chatMessageHasContent:m=>!!(m&&m.text),chatSaveLocalMessages:()=>calls.saved++,
    chatRenderMessages:()=>{},chatRenderPendingBar:()=>{},chatMarkMessageFresh:()=>{},
    chatEnsurePendingMessageId:m=>m.pendingId||(m.pendingId='fixture-pending'),
    chatSetStatus:s=>calls.statuses.push(s),chatLimitArray:(a,n)=>a.slice(-n),
    chatDigestConfirmSync:()=>{},chatCaptureCacheLifecycle:()=>{},chatExpireNativeThinking:()=>{},
    chatRefreshSubscriptionStatusSoon:()=>{},chatMarkSubscriptionFailure:()=>null,
    chatAppendAssistantReplies:async(text,recall,tools,opts)=>messages.push({role:'assistant',text,turnId:opts.turnId}),
    document:{getElementById:()=>null},setTimeout:()=>1,clearTimeout:()=>{},setInterval:()=>1,clearInterval:()=>{}};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(require.resolve('../chat-recovery.js'),'utf8'),ctx);
  ['chatClearInFlightMarks','chatInterruptedInFlightMessages','chatMarkInterruptedAsFailed','chatHasPreviousDelivery',
    'chatRecoverBeforeSending','chatRecoverInterruptedTurns','chatFinalizeStoppedRequest'].forEach(name=>vm.runInContext(extract(name),ctx));
  ctx.chatScheduleRecovery=delay=>calls.scheduled.push(delay);
  ctx.chatReadDelivery=async(cfg,turn)=>{calls.reads.push(turn);if(receipt instanceof Error)throw receipt;return typeof receipt==='function'?receipt(turn):receipt};
  return {ctx,session,calls};
}
function message(){return {role:'user',text:'原消息',turnId:'original',ts:Date.now(),inFlight:true,inFlightAt:Date.now(),inFlightTurnId:'original'}}
test('a stopped submitted request retains the original delivery identity',()=>{
  const original=message(),{ctx}=fixture([original]);
  ctx.chatFinalizeStoppedRequest({pendingMessages:[original],submitTs:original.ts,streamStarted:true});
  assert.equal(original.role,'pending_user');assert.equal(original.inFlight,undefined);
  assert.equal(original.deliveryPendingTurnId,'original');assert.equal(ctx.chatHasPreviousDelivery(),true);
});
test('stopping before a POST has started keeps a normal unsent draft',()=>{
  const original={role:'pending_user',text:'草稿',ts:Date.now()}, {ctx}=fixture([original]);
  ctx.chatFinalizeStoppedRequest({pendingMessages:[original],submitTs:original.ts});
  assert.equal(original.deliveryPendingTurnId,undefined);assert.equal(ctx.chatHasPreviousDelivery(),false);
});
test('stopping recovery keeps the identity without scheduling another poll',()=>{
  const original=message(),{ctx,calls}=fixture([original]);
  ctx.chatStopWaiting();
  assert.equal(original.sendFailed,true);assert.equal(original.inFlight,undefined);
  assert.equal(original.deliveryPendingTurnId,'original');assert.deepEqual(calls.scheduled,[]);
});
test('retrying a stopped request waits on its existing pending receipt',async()=>{
  const original=message(),draft={role:'pending_user',text:'下一条消息',pendingId:'next'};
  const {ctx,calls}=fixture([original,draft],{turn_id:'original',pending:true,state:'running',phase:'requesting'});
  ctx.chatStopWaiting();assert.equal(await ctx.chatRecoverBeforeSending(),false);
  assert.deepEqual(calls.reads,['original']);assert.equal(original.inFlight,true);
  assert.equal(original.inFlightTurnId,'original');assert.equal(original.sendFailed,undefined);
  assert.equal(draft.role,'pending_user');assert.equal(draft.text,'下一条消息');
});
test('completed original replies are recovered once and the attempted send ends there',async()=>{
  const original=message(),draft={role:'pending_user',text:'下一条消息'};
  const transport=[{role:'assistant',content:[{type:'thinking',thinking:'思考',signature:'synthetic-signature'},{type:'text',text:'完整回复'}]}];
  const {ctx,session}=fixture([original,draft],{turn_id:'original',found:true,turn_matched:true,state:'complete',assistant_text:'完整回复',transport_messages:transport});
  ctx.chatStopWaiting();assert.equal(await ctx.chatRecoverBeforeSending(),false);
  assert.equal(ctx.chatMessages.filter(m=>m.role==='assistant'&&m.turnId==='original').length,1);
  assert.equal(original.inFlight,undefined);assert.equal(original.sendFailed,undefined);
  assert.equal(session.transportMessages[0].content[0].signature,'synthetic-signature');
  assert.equal(draft.role,'pending_user');assert.equal(ctx.chatHasPreviousDelivery(),false);
});
test('a confirmed failed receipt allows the normal retry path',async()=>{
  const original=message(),{ctx}=fixture([original],{turn_id:'original',found:false,pending:false,state:'error'});
  ctx.chatStopWaiting();assert.equal(await ctx.chatRecoverBeforeSending(),true);
  assert.equal(original.sendFailed,true);assert.equal(ctx.chatHasPreviousDelivery(),false);
});
test('a lost receipt connection preserves the original request for recovery',async()=>{
  const original=message(),{ctx,calls}=fixture([original],new Error('synthetic offline'));
  ctx.chatStopWaiting();assert.equal(await ctx.chatRecoverBeforeSending(),false);
  assert.equal(original.inFlight,true);assert.equal(original.inFlightTurnId,'original');
  assert.equal(calls.scheduled.length,1);
});
test('another turn reply does not hide an unfinished original turn',()=>{
  const original=message(),{ctx}=fixture([original,{role:'assistant',text:'另一轮回复',turnId:'different'}]);
  assert.equal(ctx.chatInterruptedInFlightMessages().length,1);
});
test('a live sender cannot be replaced by the recovery guard',async()=>{
  const original=message(),{ctx,calls}=fixture([original]);ctx.chatSending=true;
  assert.equal(await ctx.chatRecoverBeforeSending(),false);assert.deepEqual(calls.reads,[]);
});
