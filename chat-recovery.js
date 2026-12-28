/* Delivery receipts survive a suspended tab. Polling never starts a model call. */
var chatRecoveryTimer=0,chatRecoveryReceiptTimer=0,chatRecoveryProgress={};
function chatUpdateWaitActions(message){
  var box=document.getElementById('chat-wait-actions');if(!box)return;
  var text=String(message||'');
  var show=!/^(?:已补收完整回复|已停止等待)/.test(text)&&/等待本次|消息已发送|小克仍在生成|小克正在思考|小克已回复|补收|后台仍在生成|后台请求|后台正在保存|正在确认这一轮|正在检查回复状态|网络暂时中断|长时间没有/.test(text);
  box.hidden=!show;
  if(show){
    var note=document.getElementById('chat-wait-note');if(note)note.textContent=message;
    var bgWait=document.getElementById('chat-background-wait');if(bgWait)bgWait.hidden=true;
  }
}
async function chatCheckReplyNow(){
  var request=chatActiveRequest;
  if(chatSending&&request&&request.checkReceipt)return request.checkReceipt(true);
  return chatRecoverInterruptedTurns({silent:false});
}
function chatStopWaiting(){
  if(chatSending&&chatActiveRequest)chatStopMessage();
  else{
    clearTimeout(chatRecoveryTimer);chatRecoveryTimer=0;
    var interrupted=chatInterruptedInFlightMessages();
    var turns=interrupted.map(function(message){return message.inFlightTurnId||message.turnId||''});
    chatMarkInterruptedAsFailed(interrupted);
    interrupted.forEach(function(message,index){if(turns[index])message.deliveryPendingTurnId=turns[index]});
    var session=chatCurrentSession();if(session.replyDraft)session.replyDraft.state='interrupted';
    chatSaveLocalMessages();chatRenderMessages({respectUserScroll:true});
  }
  chatSetStatus('已停止等待，收到的内容已保留');
}
function chatNoteReplyProgress(request,event,data){
  if(!request)return;
  request.streamProgressAt=Date.now();
  request.streamProgressSeq=(request.streamProgressSeq||0)+1;
  if(event==='reply_complete')request.replyCompleteAt=Date.now();
  var text=String(typeof data==='string'?data:data&&data.text||data&&data.thinking||'');
  if(event==='delta'&&text){request.receivedTextChars=(request.receivedTextChars||0)+text.length;request.modelProgressAt=Date.now();}
  if(event==='thinking'&&text){request.receivedThinkingChars=(request.receivedThinkingChars||0)+text.length;request.modelProgressAt=Date.now();}
  if(event==='tool')request.modelProgressAt=Date.now();
}
function chatStartReplyWatch(request,cfg){
  if(!request)return function(){};
  request.modelProgressAt=Date.now();var timer=0,checking=false,closed=false;
  function active(){return !closed&&request===chatActiveRequest&&chatSending&&!request.stopped&&!request.finished&&!request.recovering&&cfg.sessionId===chatActiveSessionId}
  function progressAt(){return Math.max(request.replyCompleteAt||0,request.modelProgressAt||0,request.streamProgressAt||0)}
  async function check(force){
    if(!active()||checking)return;
    var last=progressAt(),sequence=request.streamProgressSeq||0;
    if(!force&&Date.now()-last<8000)return;
    checking=true;
    if(force)chatSetStatus('正在检查回复状态…');
    try{
      var receipt=await chatReadDelivery(cfg,request.turnId);
      if(!active()||(!force&&(progressAt()!==last||(request.streamProgressSeq||0)!==sequence)))return;
      // Never abandon an unacknowledged POST or start a second model call.
      var ahead=receipt&&(String(receipt.assistant_text||'').length>(request.receivedTextChars||0)||String(receipt.assistant_thinking||'').length>(request.receivedThinkingChars||0));
      var finished=receipt&&(receipt.found||['complete','error','interrupted'].includes(receipt.state));
      if(receipt&&receipt.turn_id===request.turnId&&(finished||receipt.pending&&ahead)){
        chatSetStatus(finished&&receipt.found?'小克已回复，正在同步到页面…':'正在检查回复状态…');
        request.recovering=true;if(request.checkpointReply)request.checkpointReply();request.controller.abort();
      }else if(force&&receipt&&receipt.turn_id===request.turnId&&receipt.pending){
        var phaseStartMs=receipt.phase==='waiting_background'&&receipt.background_wait&&typeof receipt.background_wait.started_at==='number'
          ?receipt.background_wait.started_at*1000
          :(typeof receipt.phase_started_at==='number'?receipt.phase_started_at*1000:undefined);
        chatSetStatus(chatRecoveryStatus(receipt,request.turnId,false),phaseStartMs);
      }
    }catch(error){if(active()&&force)chatSetStatus('回复状态暂未查到，原连接会继续接收');}
    finally{checking=false}
  }
  request.checkReceipt=check;
  function tick(){if(!active())return;check(false);timer=setTimeout(tick,2500)}
  timer=setTimeout(tick,2500);
  return function(){closed=true;clearTimeout(timer);delete request.checkReceipt};
}
function chatRetryLiveReceipt(request){
  clearTimeout(chatRecoveryReceiptTimer);
  chatRecoveryReceiptTimer=setTimeout(function(){
    if(request===chatActiveRequest&&chatSending&&!request.stopped&&!request.finished){request.hiddenAt=Date.now();chatResumeAfterVisibility();}
  },2500);
}
async function chatResumeAfterVisibility(){
  var request=chatActiveRequest;
  if(chatSending&&request&&request.hiddenAt&&request.streamStarted&&!request.stopped&&!request.finished){
    request.hiddenAt=0;
    if(!request.responseReceived){
      // The upload may still be in transit. Detach only once the gateway has
      // acknowledged this exact turn; otherwise keep the original POST alive.
      try{
        var receipt=await chatReadDelivery(chatLoadConfig(),request.turnId);
        if(!receipt||receipt.turn_id!==request.turnId||!receipt.found&&!receipt.pending){chatSetStatus('正在确认发送回执，连接恢复后自动补收');chatRetryLiveReceipt(request);return;}
      }catch(error){chatSetStatus('发送回执暂未连通，2秒后重试');chatRetryLiveReceipt(request);return;}
    }
    if(request!==chatActiveRequest||!chatSending||request.stopped||request.finished)return;
    request.recovering=true;
    if(request.checkpointReply)request.checkpointReply();
    chatSetStatus('正在检查回复状态…');
    // This closes only the browser stream. The gateway keeps the original turn.
    if(request.controller)request.controller.abort();
    return;
  }
  return chatRecoverInterruptedTurns({silent:false});
}
function chatScheduleRecovery(delay){
  if(chatRecoveryTimer)return;
  chatRecoveryTimer=setTimeout(function(){chatRecoveryTimer=0;chatRecoverInterruptedTurns({silent:true});},delay===undefined?2500:delay);
}
function chatKeepReplyDraft(session,data){
  if(!session||!data)return;
  var old=session.replyDraft;
  if(old&&old.turn_id===data.turn_id&&!data.assistant_text&&!data.assistant_thinking&&!data.queuedPendingIds)return;
  session.replyDraft=Object.assign({},old&&old.turn_id===data.turn_id?old:{},data);
  chatSaveSessions({sessionIds:[session.id]});
}
function chatRenderReplyDraft(){
  var box=chatMessagesBox(),session=chatCurrentSession(),draft=session&&session.replyDraft;
  if(!box)return;
  box.querySelectorAll('.chat-recovery-draft').forEach(function(el){el.remove()});
  if(chatSending||!draft||(!draft.assistant_text&&!draft.assistant_thinking))return;
  if(chatMessages.some(function(m){return m.role==='assistant'&&m.turnId===draft.turn_id}))return;
  var row=document.createElement('div');row.className='chat-msg-row assistant chat-recovery-draft';
  var bubble=document.createElement('div');bubble.className='chat-bubble assistant';
  bubble.innerHTML=chatRenderAssistantContent(draft.assistant_text||'',false,draft.tools||[],undefined,draft.assistant_thinking||'',true);
  var note=document.createElement('div');note.className='chat-msg-time';
  note.textContent=draft.state==='error'||draft.state==='interrupted'?'已保留收到的内容 · 本次未完成':draft.state==='finalizing'?'回复已生成 · 正在同步到页面':'小克正在回复中 · 完成后自动显示';
  row.appendChild(bubble);row.appendChild(note);box.appendChild(row);
}
function chatRecoveryCanonical(value){
  if(Array.isArray(value))return '['+value.map(chatRecoveryCanonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().filter(function(k){return value[k]!==undefined}).map(function(k){return JSON.stringify(k)+':'+chatRecoveryCanonical(value[k])}).join(',')+'}';
  return JSON.stringify(value);
}
async function chatRecoveryTransportHint(cfg){
  var session=chatSessions.find(function(s){return s.id===cfg.sessionId}),rows=session&&session.transportMessages;
  if(!Array.isArray(rows)||!rows.length||!window.crypto||!window.crypto.subtle)return null;
  var canonical=chatRecoveryCanonical(rows);
  return {session:session,count:rows.length,canonical:canonical,hash:await chatContentHash(canonical)};
}
async function chatContentHash(canonical){
  var hash=await window.crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(hash)).map(function(b){return b.toString(16).padStart(2,'0')}).join('');
}
// Work from a frozen JSON snapshot. Late edits to the live session must never
// become part of this request or the base for a streamed response.
async function chatPrepareChanges(original,offer){
  if(!offer||offer.version!==1||!offer.parts||!window.crypto||!window.crypto.subtle)return original;
  try{
    var body=JSON.parse(original),refs={};
    if(body.execution_backend!=='claude_code_subscription'||!body.session_id||body.session_id!==offer.session||!body.turn_id)return original;
    var paths=['transport_messages','system','worldbook_pack','daily_digest_pack','thinking_prompt','ck_thinking_prompt',
      'auto_digest_seed.body.groups','auto_digest_seed.body.candidate_keys','auto_digest_seed.body.base',
      'digest_queue.groups','digest_queue.candidate_keys','digest_queue.base'];
    await Promise.all(paths.map(async function(path){
      var hint=offer.parts[path];if(!hint||typeof hint.sha256!=='string')return;
      var names=path.split('.'),key=names.pop(),parent=names.reduce(function(obj,name){return obj&&obj[name]},body);
      if(!parent||parent[key]==null)return;
      var value=parent[key],list=Array.isArray(value);
      if(list&&(!Number.isSafeInteger(hint.count)||hint.count<1||hint.count>value.length))return;
      if(path==='transport_messages'&&(!list||hint.count!==value.length))return;
      var shared=list?value.slice(0,hint.count):value;
      if(await chatContentHash(chatRecoveryCanonical(shared))!==hint.sha256)return;
      refs[path]=hint.sha256;
      if(list)parent[key]=value.slice(hint.count);
      else delete parent[key];
    }));
    var key=body.key;delete body.key;
    return JSON.stringify({key:key,ck_changes_v1:body,refs:refs});
  }catch(e){return original}
}
function chatRestoreTransport(data,original){
  var body=JSON.parse(original),base=body.transport_messages;
  if(body.session_id!==data.session_id||!Array.isArray(base)||base.length!==data.base_count||
      !Array.isArray(data.append_messages)||data.count!==base.length+data.append_messages.length){
    throw chatMarkNetworkFailure(new Error('历史同步不完整，正在读取原回复'));
  }
  return base.concat(data.append_messages);
}
async function chatReadDelivery(cfg,turnId,full){
  var controller=new AbortController(),timer;
  var timeout=new Promise(function(resolve,reject){timer=setTimeout(function(){controller.abort();reject(new Error('补收连接等待超时'))},12000)});
  try{
    var url=chatEndpoint(cfg).replace(/\/chat$/,'/chat/last')+'?key='+encodeURIComponent(cfg.panelKey)
      +'&session_id='+encodeURIComponent(cfg.sessionId)+'&turn_id='+encodeURIComponent(turnId);
    var hint=full?null:await Promise.race([chatRecoveryTransportHint(cfg),timeout]);
    if(hint)url+='&known_transport_count='+hint.count+'&known_transport_sha256='+hint.hash;
    var response=await Promise.race([fetch(url,{cache:'no-store',signal:controller.signal}),timeout]);
    if(!response.ok)throw new Error('补收连接暂不可用');
    var data=await Promise.race([response.json(),timeout]),delta=data.transport_delta;
    if(delta){
      if(!hint||delta.base_count!==hint.count||delta.base_sha256!==hint.hash||!Array.isArray(delta.messages)||chatRecoveryCanonical(hint.session.transportMessages)!==hint.canonical){
        if(full)throw new Error('完整补收结果格式无效');
        clearTimeout(timer);return await chatReadDelivery(cfg,turnId,true);
      }
      data.transport_messages=hint.session.transportMessages.concat(delta.messages);delete data.transport_delta;
    }
    return data;
  }finally{clearTimeout(timer)}
}
function chatRecoveryStatus(reply,turnId,networkError){
  var key=chatActiveSessionId+':'+turnId,state=chatRecoveryProgress[key]||{started:Date.now(),attempts:0};state.attempts++;
  chatRecoveryProgress[key]=state;
  var seconds=Math.max(0,Math.floor((Date.now()-state.started)/1000));
  if(networkError)return '网络暂时中断 · 已重试 '+state.attempts+' 次 · 已等待 '+seconds+'秒，正在重新检查回复状态';
  var phaseStartMs=reply&&typeof reply.phase_started_at==='number'?reply.phase_started_at*1000:null;
  var phaseSeconds=phaseStartMs?Math.max(0,Math.floor((Date.now()-phaseStartMs)/1000)):seconds;
  if(reply&&(reply.state==='finalizing'||reply.phase==='finalizing'))return '小克已回复，后台正在保存并同步 · 已等待 '+phaseSeconds+'秒';
  if(reply&&reply.pending){
    var wait=reply.background_wait,chars=Array.from(reply.assistant_text||'').length,thinking=Array.from(reply.assistant_thinking||'').length;
    if(reply.phase==='waiting_background'&&wait){
      var name=wait.purpose==='memory'?'记忆':wait.purpose==='digest'?'总结':wait.purpose==='wake'?'缓存唤醒':'后台';
      var elapsed=Math.max(Number(wait.waited_seconds)||0,typeof wait.started_at==='number'?(Date.now()/1000-wait.started_at):0);
      return '等待本次'+name+'调用结束 · 你的消息尚未发送 · 已等待 '+Math.max(0,Math.floor(elapsed))+'秒';
    }
    if(!chars&&!thinking&&reply.phase!=='generating'){
      if(reply.phase==='requesting')return '消息已发送，后台请求尚未返回正文 · 已等待 '+phaseSeconds+'秒';
      return '后台请求尚未返回正文 · 已等待 '+seconds+'秒，正在检查状态';
    }
    if(!chars&&thinking)return '小克正在思考 · 已收到思考 '+thinking+' 字，尚未输出正文';
    return '小克仍在生成回复 · 已收到正文 '+chars+' 字'+(thinking?' / 思考 '+thinking+' 字':'');
  }
  return '正在确认这一轮回执 · 已检查 '+state.attempts+' 次';
}
async function chatReadStreamChunk(reader,signal){
  var timer,onAbort;
  try{
    var pending=[reader.read(),new Promise(function(resolve,reject){
      timer=setTimeout(function(){reject(chatMarkNetworkFailure(new Error('回复连接暂时中断，正在补收')))},45000);
    })];
    if(signal)pending.push(new Promise(function(resolve,reject){
      onAbort=function(){reject(chatCreateAbortError())};
      if(signal.aborted)onAbort();else signal.addEventListener('abort',onAbort,{once:true});
    }));
    return await Promise.race(pending);
  }finally{clearTimeout(timer);if(signal&&onAbort)signal.removeEventListener('abort',onAbort)}
}
