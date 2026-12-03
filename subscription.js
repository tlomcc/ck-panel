(function(){
 'use strict';
 var dialog=null, timer=0, roundTimer=0, controller=null, generation=0, previousFocus=null, data=null, dataContext='', dirty=false, saving=false, notified='';
 var $=function(id){return document.getElementById(id)};
 var labels={five_hour:'5 小时额度',seven_day:'7 天额度',seven_day_opus:'Opus 周额度',seven_day_sonnet:'Sonnet 周额度',overage:'额外付费用量',unknown:'官方限额状态'};
 function node(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
 function opened(){return dialog&&dialog.classList.contains('show')}
 function selected(){return typeof CKBackendRoute==='object'&&CKBackendRoute.isSubscription()}
 function model(){return CKBackendRoute.current.subscriptionModel||'sonnet'}
 function context(){return CKBackendRoute.current.gateway+'\n'+model()+'\n'+(typeof storedPanelKey==='function'?storedPanelKey():'')}
 function timeText(value){return typeof value==='number'&&isFinite(value)?new Date(value*1000).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'尚未提供'}
 function inlineTime(value){var d=new Date(value*1000);return typeof value==='number'&&isFinite(value)&&d.toDateString()===new Date().toDateString()?d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):timeText(value)}
 function percent(w){return w&&typeof w.used_percent==='number'&&isFinite(w.used_percent)&&w.used_percent>=0?Math.min(100,w.used_percent):null}
 function expired(w){return !!(w&&(w.expired||w.resets_at&&w.resets_at<=Date.now()/1000))}
 function observedAt(w){return w&&(typeof w.usage_observed_at==='number'&&isFinite(w.usage_observed_at)?w.usage_observed_at:w.updated_at)}
 function remaining(pct){return Number((100-pct).toFixed(1))+'%'}
 var NOTICE_KEY='ck-memory-notice-v1',lastUnavailable=false;
 function notice(){try{var v=JSON.parse(localStorage.getItem(NOTICE_KEY));return v&&typeof v==='object'?v:{}}catch(e){return {}}}
 function saveNotice(v){try{localStorage.setItem(NOTICE_KEY,JSON.stringify(v))}catch(e){}}
 function memoryView(value,unavailable){
  var activity=value&&value.activity||{},memory=value&&value.memory,n=notice();
  if(unavailable)return {text:'小克记忆状态暂不可用',kind:'unknown'};
  if(activity.state==='waiting_background')return {text:activity.background_purpose==='memory'?'等待本次记忆结束':'等待本次整理结束',kind:'waiting'};
  if(memory&&memory.state==='needs_review')return {text:memory.limit_exceeded?'小克记忆内容超限，待处理 · 可继续聊天':'小克记忆待检查 · 可继续聊天',kind:'review'};
  if(activity.state==='yielding'&&activity.background_purpose==='memory'){
   if(!n.running||n.done){n.running=true;n.done=false;saveNotice(n)}
   return {text:'本次记忆收尾中 · 聊天优先',kind:'waiting'};
  }
  var runningNow=activity.state==='remembering'||!!(memory&&memory.running===true);
  if(runningNow){
   if(!n.running||n.done){n.running=true;n.done=false;saveNotice(n)}
   return {text:'小克记忆中',kind:'running'};
  }
  if(activity.state==='memory_paused'||memory&&memory.state==='paused_for_chat'){
   if(!n.running||n.done){n.running=true;n.done=false;saveNotice(n)}
   return {text:'主动记忆已暂停 · 聊天优先',kind:'paused'};
  }
  if(memory&&memory.state==='waiting_quota'){
   if(!n.running||n.done){n.running=true;n.done=false;saveNotice(n)}
   return {text:'主动记忆暂停 · 等待额度',kind:'paused'};
  }
  if(memory&&memory.active===true){
   if(!n.running||n.done){n.running=true;n.done=false;saveNotice(n)}
   return {text:'小克记忆中',kind:'running'};
  }
  if(activity.state==='yielding')return {text:'小克后台整理让路中',kind:'other'};
  if(activity.state==='summarizing')return {text:'小克整理总结中 · 聊天优先',kind:'other'};
  if(!memory)return {text:'',kind:''};
  if(memory.state!=='idle'&&memory.state!=='pending')return {text:'小克记忆状态暂不可用',kind:'unknown'};
  var completed=typeof memory.completed_at==='number'&&isFinite(memory.completed_at)?memory.completed_at:null,changed=false;
  if(n.running){n.running=false;n.done=true;changed=true}
  if(completed!==null&&completed!==n.seen){if(typeof n.seen==='number'&&completed>n.seen)n.done=true;n.seen=completed;changed=true}
  if(changed)saveNotice(n);
  return n.done?{text:'小克记忆完成',kind:'done'}:{text:'',kind:''};
 }
 var CONTEXT_WARN=150000,CONTEXT_HIGH=190000;
 function contextView(){
  // Prompt size of the latest reply in this window; script.js stores it only for subscription replies.
  var list=typeof chatMessages==='object'&&Array.isArray(chatMessages)?chatMessages:[];
  for(var i=list.length-1;i>=0;i--){
   var m=list[i];if(!m||m.role!=='assistant'||!m.apiCostStatus)continue;
   var size=m.apiCostStatus==='subscription'?Number(m.tkCtx):0;
   if(!(size>=CONTEXT_WARN))return null;
   return {text:'上下文 '+Number((size/10000).toFixed(1))+' 万',hint:size>=CONTEXT_HIGH?'，接近上限':'，建议整理',level:size>=CONTEXT_HIGH?'high':'warn'};
  }
  return null;
 }
 function acknowledgeMemory(){
  var n=notice();if(!n.done)return;
  n.done=false;saveNotice(n);if(selected())renderInline(dataContext===context()?data:null,lastUnavailable);
 }
 function renderInline(value,unavailable){
  var bar=$('ck-sub-inline');if(!bar)return;bar.hidden=!selected();lastUnavailable=!!unavailable;
  if(typeof chatLayoutCompose==='function')requestAnimationFrame(function(){chatLayoutCompose({force:true})});
  if(bar.hidden)return;
  var q=value&&value.quota,auth=value&&value.auth;
  if(!q||!auth||!auth.ready){bar.dataset.level='unknown';bar.textContent='Claude 额度 · '+(unavailable?'状态暂不可用':auth&&!auth.ready?'登录状态需检查':'正在读取');bar.title=bar.textContent;return}
  var parts=['Claude 剩余'],details=[],byKey={},observations=[],known=false;
  q.windows.forEach(function(w){byKey[w.key]=w});
  [['five_hour','5h'],['seven_day','7天']].forEach(function(pair){
   var w=byKey[pair[0]],pct=percent(w);parts.push(pair[1]+' '+(pct===null?'—':(expired(w)?'上期 ':'')+remaining(pct)));
   if(pct!==null){known=true;observations.push({label:pair[1],at:observedAt(w)})}
  });
  if(q.blocked)parts.push('已暂停');
  if(unavailable)details.push('连接中断，保留最近记录');
  var five=byKey.five_hour,reset=five&&five.resets_at>Date.now()/1000?'5h '+new Date(five.resets_at*1000).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})+' 重置':'';
  if(!known)details.push('等待官方百分比');
  if(observations.length){
   // Both windows are read by the same exchange a few seconds apart; one time, the older, covers them.
   var ats=observations.map(function(item){return item.at}),oldest=Math.min.apply(null,ats),times=ats.map(inlineTime);
   var together=isFinite(oldest)&&Math.max.apply(null,ats)-oldest<=120||times.every(function(time){return time===times[0]});
   details.push('观测 '+(together?inlineTime(isFinite(oldest)?oldest:ats[0]):observations.map(function(item,i){return item.label+' '+times[i]}).join(' / ')));
  }
  var quotaLine=node('span','ck-sub-inline-quota'),memory=memoryView(value,unavailable),size=contextView();
  var detail=function(text){quotaLine.append(node('span','ck-sub-inline-detail',' · '+text))};
  quotaLine.append(node('span','ck-sub-inline-summary',parts.join(' · ')));
  // The 5h reset time follows the percentages, so a narrow bar keeps it and drops the pieces after it first.
  if(reset)detail(reset);
  // The context reminder sits before the other details; its advice is a piece of its own.
  if(size)[' · '+size.text,size.hint].forEach(function(text,i){var tip=node('span','ck-sub-inline-context'+(i?' ck-sub-inline-context-hint':''),text);tip.dataset.level=size.level;quotaLine.append(tip)});
  // Both percentages always stay whole; each detail is its own piece so a narrow bar drops it entirely.
  details.forEach(detail);
  bar.replaceChildren();
  if(memory.text){var chip=node('span','ck-sub-inline-activity',memory.text);chip.dataset.kind=memory.kind;bar.append(chip)}
  bar.append(quotaLine);
  bar.dataset.level=q.level;
  bar.title=bar.textContent;
 }
 function clearContext(){
  data=null;dataContext='';dirty=false;notified='';renderInline(null,false);
  var badge=$('ck-sub-nav-state');if(badge)badge.textContent='正在读取';
  if(dialog){$('ck-sub-windows').replaceChildren();$('ck-sub-fields').disabled=true;$('ck-sub-save').disabled=true;$('ck-sub-state').textContent='正在读取订阅状态';$('ck-sub-detail').textContent='';$('ck-sub-renewal').textContent='';$('ck-sub-updated').textContent='等待当前连接的官方用量数据'}
 }
 function make(){
  if(dialog)return;
  dialog=node('div','modal-bg');dialog.id='ck-sub-dialog';dialog.setAttribute('aria-hidden','true');
  dialog.innerHTML='<section class="modal ck-sub-card" role="dialog" aria-modal="true" aria-labelledby="ck-sub-title">'+
   '<header class="ck-sub-heading"><div><span class="ck-sub-kicker">专属用量与保护</span><h3 id="ck-sub-title">Claude 订阅</h3></div><button type="button" class="btn btn-outline btn-sm" id="ck-sub-close">关闭</button></header>'+
   '<div class="ck-sub-summary"><div><strong id="ck-sub-state" role="status" aria-live="polite">正在读取订阅状态</strong><p id="ck-sub-detail">还没有订阅也可以先了解和设置用量保护。</p></div><button class="btn btn-outline btn-sm" type="button" id="ck-sub-refresh">刷新状态</button></div>'+
   '<p class="ck-sub-muted" id="ck-sub-renewal" role="status"></p>'+
   '<p class="ck-sub-error" id="ck-sub-error" role="alert" hidden></p>'+
   '<div class="ck-sub-route"><span id="ck-sub-route-label"></span><button class="btn btn-outline btn-sm" type="button" id="ck-sub-connect">连接设置</button></div>'+
   '<section aria-labelledby="ck-sub-quota-title"><h4 id="ck-sub-quota-title">官方剩余额度</h4><div id="ck-sub-windows" class="ck-sub-windows"></div><p id="ck-sub-updated" class="ck-sub-muted">等待官方用量数据</p></section>'+
   '<form id="ck-sub-policy"><h4>用量保护</h4><p class="ck-sub-muted">阈值按已用比例计算，保存在 VPS，关闭此板块后仍生效。达到暂停线后，CK 停止发起后续订阅请求。</p>'+
   '<fieldset id="ck-sub-fields" disabled><label class="ck-sub-check"><input id="ck-sub-enabled" type="checkbox" checked>启用百分比保护</label>'+
   '<div class="ck-sub-thresholds"><label>提醒<input id="ck-sub-warn" type="number" min="1" max="98" step="1" value="70" required><span>%</span></label><label>高用量提醒<input id="ck-sub-high" type="number" min="2" max="99" step="1" value="85" required><span>%</span></label><label>暂停请求<input id="ck-sub-stop" type="number" min="3" max="100" step="1" value="95" required><span>%</span></label></div>'+
   '<label class="ck-sub-check"><input id="ck-sub-paused" type="checkbox">手动暂停订阅请求</label></fieldset>'+
   '<div class="ck-sub-save"><button class="btn btn-blue btn-sm" id="ck-sub-save" type="submit" disabled>保存保护设置</button><span id="ck-sub-save-state" role="status" aria-live="polite">正在读取服务器设置</span></div></form>'+
   '<details class="ck-sub-help"><summary>首次授权与登录维护</summary><ol><li>按已确定的 iOS 礼品卡方案，在官方 App 完成订阅。</li><li>在 VPS 的订阅专用环境发起官方登录，用手机或 iPad 打开授权链接，登录同一个 Claude 账号。</li><li>若出现一次性登录码，直接粘回发起登录的终端，不填入 CK。</li><li>在连接设置选择「Claude Code · 订阅」，开始正常聊天。</li></ol><p>登录信息保存在 VPS，由官方客户端负责续签。无需额外的定时刷新程序。登录到期且无法刷新时，需重新完成官方授权。</p><p>刷新状态检查登录和官方额度；数据超过一分钟时限频核实，不发送聊天或总结。已登录不代表续签已验证，也不代表订阅会自动续费。</p></details>'+
   '<p class="ck-sub-footnote">额度显示最近一次官方记录及观测时间，取得新数据后自动替换；暂未刷新成功时保留最近记录，已结束的周期标为上期。没有百分比时，百分比暂停线无法触发，一次请求也可能跨过暂停线。阈值用于预留额度，不代表账号安全线。手动总结按所选模型计入相应额度，向量与 Fact 使用各自 API；额外付费开关以官方设置为准。</p></section>';
  document.body.append(dialog);
  $('ck-sub-close').onclick=close; $('ck-sub-refresh').onclick=function(){refresh(false)};
  $('ck-sub-connect').onclick=function(){close();ckOpenBackendRoute()};
  dialog.onclick=function(e){if(e.target===dialog&&!saving)close()};
  $('ck-sub-policy').addEventListener('input',function(){dirty=true;$('ck-sub-save-state').textContent='有未保存的设置'});
  $('ck-sub-policy').onsubmit=function(e){e.preventDefault();save()};
  dialog.addEventListener('keydown',function(e){
   if(e.key==='Escape'&&!saving){e.preventDefault();close()}
   if(e.key==='Tab'){
    var items=Array.from(dialog.querySelectorAll('button,input,a,summary')).filter(function(n){return !n.matches(':disabled')&&n.getClientRects().length});
    var first=items[0],last=items[items.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
   }
  });
 }
 function close(){if(saving)return;generation++;if(controller)controller.abort();controller=null;dialog.classList.remove('show');dialog.setAttribute('aria-hidden','true');if(previousFocus&&previousFocus.isConnected)previousFocus.focus();schedule()}
 function schedule(){clearTimeout(timer);var activity=data&&data.activity||{},memory=data&&data.memory||{},active=dataContext===context()&&(['remembering','waiting_background','yielding','memory_paused','summarizing'].indexOf(activity.state)!==-1||['needs_review','paused_for_chat','waiting_quota'].indexOf(memory.state)!==-1||memory.active===true);if(!document.hidden&&(opened()||selected()))timer=setTimeout(function(){refresh(false)},active?10000:opened()?15000:30000)}
 function quotaCard(key,w,unavailable){
  var card=node('article','ck-sub-window'),ended=expired(w),pct=percent(w);
  card.append(node('span','ck-sub-window-label',labels[key]||'额度'));
  card.append(node('strong','ck-sub-number',pct===null?'—':remaining(pct)));
  if(pct!==null&&!ended){var progress=node('progress');progress.max=100;progress.value=100-pct;progress.setAttribute('aria-label',(labels[key]||'额度')+' 最近观测剩余 '+remaining(pct));card.append(progress)}
  else card.append(node('div','ck-sub-empty-bar'));
  var status=!w?'等待官方数据':ended?'上期剩余额度 · 周期已结束':w.status==='rejected'?'官方已限额':pct===null?'官方暂未提供百分比':'最近观测';
  if(pct!==null)status+=' · 已用 '+Number(pct.toFixed(1))+'%';
  if(unavailable)status+=' · 保留最近记录';
  if(w&&w.applies===false)status+=' · 不影响所选模型';
  card.append(node('p','ck-sub-muted',status),node('p','ck-sub-reset',w&&w.resets_at?'重置：'+timeText(w.resets_at):'重置时间尚未提供'));
  if(pct!==null)card.append(node('p','ck-sub-muted','百分比观测：'+timeText(observedAt(w))));
  if(w&&!ended&&w.status==='rejected')card.dataset.level='paused';
  return card;
 }
 function render(value){
  var q=value.quota,auth=value.auth;
  if(!q||!q.policy||!Array.isArray(q.windows)||!auth)throw Error('服务器尚未返回完整订阅监控数据');
  data=value;dataContext=context();renderInline(value,false);
  var needsLogin=!auth.ready&&auth.state==='login_required';
  var state=!auth.ready?(needsLogin?'尚未登录订阅':auth.state==='unknown'?'登录状态待确认':'订阅环境需检查'):q.blocked?'订阅请求已暂停':q.level==='high'?'订阅用量偏高':q.level==='warning'?'订阅额度提醒':q.level==='normal'?'订阅已连接':'已登录 · 等待用量';
  var badge=$('ck-sub-nav-state');if(badge){badge.textContent=!auth.ready?(needsLogin?'未登录':'需检查'):q.blocked?'已暂停':q.level==='high'||q.level==='warning'?'留意额度':'';badge.dataset.level=q.level}
  if(selected()&&auth.ready&&['high','warning','paused'].includes(q.level)){
   var notice=q.level+':'+(q.reason||'');if(notified!==notice&&typeof toast==='function')toast('Claude 订阅：'+(q.reason||state));notified=notice;
  }else notified='';
  if(!dialog)return;
  $('ck-sub-state').textContent=state;$('ck-sub-state').dataset.level=q.level;
  $('ck-sub-detail').textContent=!auth.ready?(auth.message||'订阅后，在 VPS 的订阅专用环境完成官方授权。'):q.blocked?q.reason:!value.event_supported?'当前客户端组件未提供用量事件，需要更新后才能自动监控。':'显示最近一次官方额度及观测时间；剩余 = 100% − 官方已用比例。';
  $('ck-sub-renewal').textContent=auth.renewal?auth.renewal.message:'登录维护信息尚未提供，请更新服务器后检查。';
  $('ck-sub-route-label').textContent=(selected()?'当前聊天：Claude 订阅':'当前聊天未使用 Claude 订阅')+' · 保护状态按 '+(q.model||model())+' 显示';
  var body=$('ck-sub-windows');body.replaceChildren();
  var byKey={};q.windows.forEach(function(w){byKey[w.key]=w});
  ['five_hour','seven_day'].concat(Object.keys(byKey).filter(function(k){return k!=='five_hour'&&k!=='seven_day'})).forEach(function(key){body.append(quotaCard(key,byKey[key]))});
  $('ck-sub-updated').textContent=q.last_observed_at?'最近状态事件：'+timeText(q.last_observed_at)+' · 百分比观测时间见各卡片，新数据取得后自动替换':'尚未收到官方用量，不表示已用 0%';
  if(!dirty){$('ck-sub-enabled').checked=q.policy.enabled;$('ck-sub-paused').checked=q.policy.paused;$('ck-sub-warn').value=q.policy.warn_percent;$('ck-sub-high').value=q.policy.high_percent;$('ck-sub-stop').value=q.policy.stop_percent;$('ck-sub-save-state').textContent='已读取服务器设置'}
  $('ck-sub-fields').disabled=saving||q.storage_error;$('ck-sub-save').disabled=saving||q.storage_error;
 }
 async function request(path,body,signal){
  var key=typeof storedPanelKey==='function'?storedPanelKey():'';
  if(!key)throw Error('请先登录 CK 面板，再读取订阅信息');
  var options={headers:{'x-api-key':key},cache:'no-store',signal:signal};
  if(body){options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(body)}
  var response=await fetch(CKBackendRoute.current.gateway+'/ck/subscription/'+path+'?model='+encodeURIComponent(model()),options);
  var value=await response.json().catch(function(){return {}});
  if(!response.ok)throw Error(response.status===404?'服务器尚未安装订阅信息板块，请先更新服务器。':response.status===403?'面板身份验证未通过，请重新登录。':value.error||'暂时无法连接订阅服务');
  return value;
 }
 async function refresh(isSave,policy){
  if(saving&&!isSave)return;
  var requestContext=context();
  if(dataContext&&dataContext!==requestContext)clearContext();
  clearTimeout(timer);if(controller)controller.abort();var token=++generation;controller=new AbortController();var active=controller,timeout=setTimeout(function(){active.abort()},22000);
  if(dialog){$('ck-sub-refresh').disabled=true;$('ck-sub-error').hidden=true}
  try{
   var value=await request(isSave?'policy':'monitor',policy,active.signal);if(token!==generation)return;
   if(requestContext!==context()){clearContext();return}
   if(isSave)dirty=false;
   render(value);
   if(dialog&&isSave)$('ck-sub-save-state').textContent='已保存，下次订阅请求起生效';
  }catch(e){
   if(token!==generation)return;
   if(requestContext!==context()){clearContext();return}
   renderInline(dataContext===context()?data:null,true);
   if(dialog&&data&&dataContext===context()){
    var windows={};data.quota.windows.forEach(function(w){windows[w.key]=w});$('ck-sub-windows').replaceChildren();
    ['five_hour','seven_day'].concat(Object.keys(windows).filter(function(k){return k!=='five_hour'&&k!=='seven_day'})).forEach(function(k){$('ck-sub-windows').append(quotaCard(k,windows[k],true))});
   }
   if(dialog){$('ck-sub-error').hidden=false;$('ck-sub-error').textContent=e.name==='AbortError'?'连接超时；如果正在保存，请刷新核对设置。':e.message;$('ck-sub-state').textContent='暂未取得最新状态';$('ck-sub-renewal').textContent='登录维护状态暂未确认，请恢复连接后刷新。';$('ck-sub-fields').disabled=true;$('ck-sub-save').disabled=true;$('ck-sub-updated').textContent=data?'额度保留上次观测，当前连接不可用。':'等待连接订阅服务';if(isSave)$('ck-sub-save-state').textContent='保存结果未确认，请刷新核对'}
   var badge=$('ck-sub-nav-state');if(badge)badge.textContent='状态未知';
  }finally{clearTimeout(timeout);if(token===generation){controller=null;if(dialog)$('ck-sub-refresh').disabled=false;schedule()}}
 }
 async function save(){
  if(saving)return;
  if(dataContext!==context()){dirty=false;refresh(false);return}
  var p={enabled:$('ck-sub-enabled').checked,paused:$('ck-sub-paused').checked,warn_percent:Number($('ck-sub-warn').value),high_percent:Number($('ck-sub-high').value),stop_percent:Number($('ck-sub-stop').value)};
  if(![p.warn_percent,p.high_percent,p.stop_percent].every(Number.isInteger)||!(1<=p.warn_percent&&p.warn_percent<p.high_percent&&p.high_percent<p.stop_percent&&p.stop_percent<=100)){$('ck-sub-save-state').textContent='需满足：1 ≤ 提醒 < 高用量提醒 < 暂停 ≤ 100';return}
  saving=true;$('ck-sub-fields').disabled=true;$('ck-sub-save').disabled=true;$('ck-sub-close').disabled=true;$('ck-sub-connect').disabled=true;
  await refresh(true,p);saving=false;$('ck-sub-close').disabled=false;$('ck-sub-connect').disabled=false;
  if($('ck-sub-error').hidden&&data&&dataContext===context()){$('ck-sub-fields').disabled=!!data.quota.storage_error;$('ck-sub-save').disabled=!!data.quota.storage_error}
 }
 window.ckOpenSubscription=function(){make();previousFocus=document.activeElement;dialog.classList.add('show');dialog.setAttribute('aria-hidden','false');$('ck-sub-close').focus();refresh(false)};
 window.ckRefreshSubscription=function(){if(selected()&&!document.hidden){clearTimeout(roundTimer);roundTimer=setTimeout(function(){refresh(false)},800)}};
 document.addEventListener('visibilitychange',function(){if(document.hidden){clearTimeout(timer);clearTimeout(roundTimer);if(!saving){generation++;if(controller)controller.abort()}}else if(opened()||selected())refresh(false)});
 function watchSend(){
  // script.js loads after this file, so wrap its send entry once the page is parsed.
  var sendMessage=window.chatSendMessage;if(typeof sendMessage!=='function')return;
  window.chatSendMessage=function(){
   // The completion notice ends with the first message that actually leaves the input.
   var input=$('chat-input'),before=input?input.value:'',result=sendMessage.apply(this,arguments);
   if(before.trim()){
    var check=function(){if(input.value!==before)acknowledgeMemory()};
    check();[0,300,1500].forEach(function(ms){setTimeout(check,ms)});Promise.resolve(result).then(check,check);
   }
   return result;
  };
 }
 document.addEventListener('DOMContentLoaded',function(){watchSend();renderInline(null,false);if(selected())refresh(false);else schedule()});
})();
