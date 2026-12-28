const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(){
  const state={};
  const ctx={chatActiveSessionId:'fixture',Date,Math,Array,Number,String,chatRecoveryProgress:state,document:{getElementById(){return null}}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../chat-recovery.js'),'utf8'),ctx);
  return ctx;
}
test('memory waiting survives a reopened page and is not described as generating a zero character reply',()=>{
  const ctx=fixture(),reply={pending:true,state:'running',phase:'waiting_background',assistant_text:'',background_wait:{purpose:'memory',started_at:Date.now()/1000-180,waited_seconds:180}};
  const text=ctx.chatRecoveryStatus(reply,'fixture-turn',false);
  assert.match(text,/等待本次记忆调用结束/);assert.match(text,/你的消息尚未发送/);assert.match(text,/已等待 180秒/);
  assert.doesNotMatch(text,/仍在生成|正文 0 字/);
});
test('summary and wake queues have their actual waiting purpose',()=>{
  const ctx=fixture();
  for(const [purpose,name] of [['digest','总结'],['wake','缓存唤醒'],['background','后台']]){
    assert.match(ctx.chatRecoveryStatus({pending:true,phase:'waiting_background',background_wait:{purpose,waited_seconds:10}},purpose,false),new RegExp('等待本次'+name+'调用结束'));
  }
});
test('legacy zero output receipts report uncertainty while model output and finalization stay distinct',()=>{
  const ctx=fixture();
  assert.match(ctx.chatRecoveryStatus({pending:true,state:'running',assistant_text:''},'old',false),/尚未返回正文/);
  assert.doesNotMatch(ctx.chatRecoveryStatus({pending:true,state:'running',assistant_text:''},'old',false),/仍在生成/);
  assert.match(ctx.chatRecoveryStatus({pending:true,phase:'generating',assistant_text:'回复'},'model',false),/仍在生成.*2 字/);
  assert.match(ctx.chatRecoveryStatus({pending:true,state:'finalizing'},'done',false),/后台正在保存/);
});
test('the wait controls close when the recovered reply completes',()=>{
  const ctx=fixture(),box={hidden:true},note={textContent:''};
  ctx.document.getElementById=id=>id==='chat-wait-actions'?box:note;
  ctx.chatUpdateWaitActions('等待本次记忆调用结束');assert.equal(box.hidden,false);
  ctx.chatUpdateWaitActions('已补收完整回复');assert.equal(box.hidden,true);
});
test('memory-done handoff distinguishes memory ended, thinking, generating, and syncing without saying 补收',()=>{
  const ctx=fixture(),now=Date.now()/1000;
  const afterMem=ctx.chatRecoveryStatus({
    pending:true,state:'running',phase:'requesting',phase_started_at:now-5,
    assistant_text:'',background_wait_done:{purpose:'memory',ended_at:now-5,waited_seconds:42}
  },'handoff-turn',false);
  assert.doesNotMatch(afterMem,/调用已结束/);
  assert.match(afterMem,/消息已发送，后台请求尚未返回正文/);
  assert.doesNotMatch(afterMem,/补收/);

  const thinking=ctx.chatRecoveryStatus({
    pending:true,state:'running',phase:'generating',phase_started_at:now-3,
    assistant_text:'',assistant_thinking:'思考内容'
  },'handoff-turn',false);
  assert.match(thinking,/小克正在思考/);
  assert.match(thinking,/尚未输出正文/);
  assert.doesNotMatch(thinking,/补收/);

  const generating=ctx.chatRecoveryStatus({
    pending:true,state:'running',phase:'generating',phase_started_at:now-2,
    assistant_text:'你好',assistant_thinking:'思考'
  },'handoff-turn',false);
  assert.match(generating,/小克仍在生成回复/);
  assert.match(generating,/2 字/);
  assert.doesNotMatch(generating,/补收/);

  const syncing=ctx.chatRecoveryStatus({
    pending:true,state:'finalizing',phase:'finalizing',phase_started_at:now-1,
    assistant_text:'完整回复'
  },'handoff-turn',false);
  assert.match(syncing,/小克已回复，后台正在保存并同步/);
  assert.doesNotMatch(syncing,/补收/);
});
test('force checkReceipt keeps healthy live pending SSE connected and shows real phase instead of 补收',async()=>{
  const ctx=fixture();
  const statuses=[];
  let aborted=false;
  ctx.chatSetStatus=(text)=>statuses.push(String(text));
  ctx.chatReadDelivery=async()=>({
    turn_id:'t-live',pending:true,found:false,state:'running',phase:'requesting',
    phase_started_at:Date.now()/1000-4,assistant_text:'',assistant_thinking:'',
    background_wait_done:{purpose:'memory',ended_at:Date.now()/1000-4,waited_seconds:30}
  });
  ctx.setInterval=()=>1;ctx.clearInterval=()=>{};ctx.setTimeout=()=>1;ctx.clearTimeout=()=>{};ctx.chatActiveRequest=null;
  const request={turnId:'t-live',receivedTextChars:0,receivedThinkingChars:0,streamProgressSeq:0,controller:{abort(){aborted=true}}};
  ctx.chatSending=true;ctx.chatActiveRequest=request;const stop=ctx.chatStartReplyWatch(request,{gatewayUrl:'http://127.0.0.1',sessionId:'fixture'});
  await request.checkReceipt(true);
  stop();
  assert.equal(aborted,false,'healthy live SSE must not be aborted on manual check');
  assert.ok(statuses.some(s=>s.includes('后台请求尚未返回正文')&&!s.includes('调用已结束')),JSON.stringify(statuses));
  assert.ok(statuses.every(s=>!s.includes('补收')),JSON.stringify(statuses));
});
