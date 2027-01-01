var API_BASE='https://123.57.175.84:18443/mcp';
var GRAPH_API_BASE='https://123.57.175.84:18443/gateway';
if(window.CKBackendRoute){API_BASE=CKBackendRoute.current.mcp;GRAPH_API_BASE=CKBackendRoute.current.gateway;}
var API_KEY_STORAGE='ckMemoryApiKey';
var API=API_BASE;
var ENTITY_FACTS_URL=GRAPH_API_BASE+'/entity-facts';
var CK_PANEL_VERSION=window.CK_PANEL_VERSION||'chat-v493-active-memory-reader';
var ckPanelUpdateTarget='';
var ckPanelUpdateMode='update';
try{localStorage.removeItem('entityGraphUrl')}catch(e){}
var ckDialogState={resolve:null,mode:'confirm',defaultValue:'',required:false,cancelable:true,returnFocus:null};
function ckOpenDialog(opts){
  opts=opts||{};
  var modal=document.getElementById('ckActionModal');
  if(!modal)return Promise.resolve(ckDialogEmptyValue(opts.mode));
  var returnFocus=ckDialogState.resolve?ckDialogState.returnFocus:document.activeElement;
  if(ckDialogState.resolve)ckDialogState.resolve(ckDialogEmptyValue(ckDialogState.mode));
  var mode=opts.mode==='prompt'?'prompt':(opts.mode==='choose'?'choose':'confirm');
  ckDialogState={resolve:null,mode:mode,defaultValue:String(opts.value||''),required:opts.required===true,cancelable:opts.cancelable!==false,returnFocus:returnFocus,navigationValues:opts.navigationValues||[]};
  var title=document.getElementById('ck-action-title');
  var message=document.getElementById('ck-action-message');
  var input=document.getElementById('ck-action-input');
  var choices=document.getElementById('ck-action-choices');
  var confirm=document.getElementById('ck-action-confirm');
  var cancel=document.getElementById('ck-action-cancel');
  if(title)title.textContent=opts.title||'请确认';
  if(message){message.textContent=opts.message||'';message.hidden=!opts.message}
  if(input){
    input.hidden=mode!=='prompt';
    input.value=ckDialogState.defaultValue;
    input.placeholder=opts.placeholder||'';
    input.type=opts.inputType||'text';
  }
  var search=document.getElementById('ck-choice-search');
  if(search){search.hidden=mode!=='choose'||!opts.searchable;search.value=''}
  if(choices){
    choices.scrollTop=0;
    choices.hidden=mode!=='choose';
    choices.innerHTML=mode==='choose'?(opts.choices||[]).map(function(choice){
      var cls='ck-action-choice'+(choice.active?' active':'')+(choice.danger?' danger':'');
      return '<button class="'+cls+'" type="button" data-value="'+escAttr(choice.value)+'"'+(choice.disabled?' disabled':'')+' onclick="ckDialogChoose(this)">'+
        '<span class="ck-action-choice-label">'+esc(choice.label||'')+'</span>'+
        (choice.hint?'<small>'+esc(choice.hint)+'</small>':'')+'</button>';
    }).join(''):'';
  }
  if(confirm){
    confirm.hidden=mode==='choose';
    confirm.textContent=opts.confirmText||'确定';
    confirm.className='btn '+(opts.danger?'btn-red':'btn-blue')+' btn-sm';
  }
  if(cancel){cancel.textContent=opts.cancelText||'取消';cancel.hidden=!ckDialogState.cancelable}
  modal.classList.toggle('panel-auth-gate',opts.authGate===true);
  modal.classList.toggle('ck-provider-picker',opts.providerPicker===true);
  modal.classList.add('show');
  modal.setAttribute('aria-hidden','false');
  return new Promise(function(resolve){
    ckDialogState.resolve=resolve;
    setTimeout(function(){
      if(ckDialogState.resolve!==resolve||!modal.classList.contains('show'))return;
      // A choice list never requests text entry. Keep an explicit tap on search intact.
      if(modal.contains(document.activeElement)&&document.activeElement.offsetParent!==null)return;
      var target=mode==='prompt'?input:(mode==='choose'?((choices&&(choices.querySelector('.ck-action-choice.active:not(:disabled)')||choices.querySelector('.ck-action-choice:not(:disabled)')))||cancel):confirm);
      if(!target)return;
      try{target.focus({preventScroll:true})}catch(e){try{target.focus()}catch(_e){}}
      if(target===input)try{input.select()}catch(e){}
    },30);
  });
}
function ckFilterChoices(input){
  var query=String(input.value||'').trim().toLocaleLowerCase();
  document.querySelectorAll('#ck-action-choices .ck-action-choice').forEach(function(button){
    button.hidden=!!query&&button.textContent.toLocaleLowerCase().indexOf(query)<0;
  });
}
document.addEventListener('keydown',function(event){
  if(ckDialogState.mode!=='choose'||!ckDialogState.resolve||!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  var choices=Array.from(document.querySelectorAll('#ck-action-choices .ck-action-choice:not([hidden]):not(:disabled)'));
  if(!choices.length)return;
  if(event.target.id==='ck-choice-search'&&event.key!=='ArrowDown')return;
  event.preventDefault();
  var i=choices.indexOf(document.activeElement);
  i=event.key==='Home'?0:event.key==='End'?choices.length-1:event.key==='ArrowDown'?(i+1)%choices.length:(i-1+choices.length)%choices.length;
  choices[i].focus();
});
function ckCloseDialog(value){
  var modal=document.getElementById('ckActionModal');
  var resolve=ckDialogState.resolve;
  var returnFocus=ckDialogState.returnFocus;
  if(modal){modal.classList.remove('show');modal.setAttribute('aria-hidden','true')}
  ckDialogState.resolve=null;
  if(resolve)resolve(value);
  if(returnFocus&&returnFocus.focus&&document.contains(returnFocus)){
    setTimeout(function(){if(ckDialogState.resolve||!document.contains(returnFocus))return;try{returnFocus.focus({preventScroll:true})}catch(e){try{returnFocus.focus()}catch(_e){}}},0);
  }
}
function ckDialogEmptyValue(mode){return (mode==='prompt'||mode==='choose')?null:false}
function ckDialogCancel(){if(!ckDialogState.cancelable)return;ckCloseDialog(ckDialogEmptyValue(ckDialogState.mode))}
function ckDialogChoose(button){
  if(ckDialogState.mode!=='choose'||!button||button.disabled)return;
  var value=String(button.getAttribute('data-value')||'');
  if((ckDialogState.navigationValues||[]).indexOf(value)>=0){
    // Resolve this page without closing the sheet or returning focus to the page behind it.
    if(ckDialogState.resolve)ckDialogState.resolve(value);
    return;
  }
  ckCloseDialog(value);
}
function ckDialogSubmit(){
  if(ckDialogState.mode==='choose')return;
  if(ckDialogState.mode==='prompt'){
    var input=document.getElementById('ck-action-input');
    var value=String((input&&input.value)||'').trim();
    if(ckDialogState.required&&!value){if(input)input.focus();return}
    ckCloseDialog(value);
    return;
  }
  ckCloseDialog(true);
}
function ckDialogBackdrop(e){if(e&&e.target&&e.target.id==='ckActionModal')ckDialogCancel()}
function ckConfirmDialog(message,opts){opts=Object.assign({message:message},opts||{});return ckOpenDialog(opts)}
function ckPromptDialog(title,value,opts){opts=Object.assign({mode:'prompt',title:title,value:value},opts||{});return ckOpenDialog(opts)}
function ckChooseDialog(title,choices,opts){opts=Object.assign({mode:'choose',title:title,choices:choices||[]},opts||{});return ckOpenDialog(opts)}
document.addEventListener('keydown',function(e){
  if(e.target&&e.target.closest&&e.target.closest('.cx-overlay'))return;
  var modal=document.getElementById('ckActionModal');
  if(!modal||!modal.classList.contains('show'))return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();ckDialogCancel();return}
  if(e.key==='Enter'&&(!e.target||e.target.tagName!=='TEXTAREA')){
    if(e.target&&e.target.id==='ck-action-cancel')return;
    if(ckDialogState.mode==='choose')return;
    e.preventDefault();e.stopImmediatePropagation();ckDialogSubmit();return;
  }
  if(e.key==='Tab'){
    var focusable=Array.from(modal.querySelectorAll('button:not([disabled]),input:not([disabled]):not([hidden])')).filter(function(el){return el.offsetParent!==null});
    if(!focusable.length)return;
    var first=focusable[0],last=focusable[focusable.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
},true);
function ckPanelNormalizeNotes(notes){
  if(Array.isArray(notes)){
    return notes.map(function(x){return String(x||'').trim()}).filter(Boolean).slice(0,12);
  }
  if(typeof notes==='string'){
    return notes.split(/\r?\n+/).map(function(x){return x.replace(/^[-*]\s*/,'').trim()}).filter(Boolean).slice(0,12);
  }
  return [];
}
function ckPanelVersionInfo(data,fallbackVersion){
  var info={version:String(fallbackVersion||'').trim(),notes:[]};
  if(typeof data==='string'){
    info.version=String(data||fallbackVersion||'').trim();
    return info;
  }
  if(data&&typeof data==='object'){
    info.version=String(data.version||data.CK_PANEL_VERSION||fallbackVersion||'').trim();
    info.notes=ckPanelNormalizeNotes(data.notes||data.changelog||data.changes||data.release_notes);
  }
  return info;
}
function fetchPanelVersionInfo(flag){
  var stamp=Date.now();
  var key=flag||'__ck_version_check';
  return fetch('version.json?'+key+'='+stamp,{cache:'no-store',headers:{'Cache-Control':'no-cache'}})
    .then(function(r){return r.ok?r.json():null})
    .then(function(data){return ckPanelVersionInfo(data)})
    .catch(function(){return ckPanelVersionInfo(null)})
    .then(function(info){
      if(info.version)return info;
      return fetch('index.html?'+key+'='+stamp,{cache:'no-store',headers:{'Cache-Control':'no-cache'}})
        .then(function(r){return r.ok?r.text():''})
        .then(function(html){
          var m=String(html||'').match(/CK_PANEL_VERSION=['"]([^'"]+)/);
          return ckPanelVersionInfo(m&&m[1]);
        })
        .catch(function(){return ckPanelVersionInfo(null)});
    });
}
function startPanelVersionWatcher(){
  if(window.__ckPanelVersionWatcher||location.protocol==='file:')return;
  window.__ckPanelVersionWatcher=true;
  function check(){
    fetchPanelVersionInfo('__ck_version_check')
      .then(function(info){
        if(info.version&&info.version!==CK_PANEL_VERSION){
          showPanelUpdateModal(info);
        }
      }).catch(function(){});
  }
  setTimeout(check,5000);
  setInterval(check,120000);
}
function syncPanelVersionBadge(){
  var el=document.getElementById('panel-version-badge');
  var match=String(CK_PANEL_VERSION||'').match(/(?:^|-)v(\d+)(?:-|$)/i);
  var shortVersion=match?('v'+match[1]):String(CK_PANEL_VERSION||'');
  if(el){
    el.textContent=shortVersion;
    el.setAttribute('data-short-version',shortVersion);
    el.title='当前版本 '+CK_PANEL_VERSION;
  }
  var debugEl=document.getElementById('chat-debug-version');
  if(debugEl){
    debugEl.textContent=shortVersion;
    debugEl.title='当前版本 '+CK_PANEL_VERSION;
  }
}
function chatRenderPanelUpdateNotes(notes){
  var wrap=document.getElementById('panel-update-notes');
  var list=document.getElementById('panel-update-notes-list');
  notes=ckPanelNormalizeNotes(notes);
  if(!wrap||!list)return;
  if(!notes.length){
    wrap.classList.add('empty');
    list.innerHTML='<li>这次更新没有写明细。</li>';
    return;
  }
  wrap.classList.remove('empty');
  list.innerHTML=notes.map(function(x){return '<li>'+esc(x)+'</li>'}).join('');
}
function showPanelUpdateModal(latest,notes){
  var info=ckPanelVersionInfo(latest);
  if(notes)info.notes=ckPanelNormalizeNotes(notes);
  latest=String(info.version||'').trim();
  if(!latest||latest===CK_PANEL_VERSION)return;
  ckPanelUpdateMode='update';
  ckPanelUpdateTarget=latest;
  try{sessionStorage.setItem('ck_panel_pending_reload',latest)}catch(e){}
  var modal=document.getElementById('panel-update-modal');
  if(!modal){
    ckPanelForceReload(latest);
    return;
  }
  var title=document.getElementById('panel-update-title');
  var msg=document.getElementById('panel-update-message');
  if(title)title.textContent='检测到 CK 面板新版本';
  if(msg)msg.innerHTML='当前版本 <b id="panel-update-current">-</b>，最新版本 <b id="panel-update-next">-</b>。需要更新后继续使用。';
  var cur=document.getElementById('panel-update-current');
  var next=document.getElementById('panel-update-next');
  if(cur)cur.textContent=CK_PANEL_VERSION;
  if(next)next.textContent=latest;
  chatRenderPanelUpdateNotes(info.notes);
  var confirm=document.getElementById('panel-update-confirm');
  if(confirm)confirm.textContent='确定更新';
  document.body.classList.add('panel-update-blocked');
  modal.classList.add('show');
  modal.setAttribute('aria-hidden','false');
  var btn=document.getElementById('panel-update-confirm');
  if(btn){
    setTimeout(function(){
      try{btn.focus({preventScroll:true})}catch(e){try{btn.focus()}catch(_e){}}
    },30);
  }
}
function showPanelUpdatedModal(info){
  info=ckPanelVersionInfo(info,CK_PANEL_VERSION);
  ckPanelUpdateMode='notes';
  ckPanelUpdateTarget='';
  var modal=document.getElementById('panel-update-modal');
  if(!modal)return;
  var title=document.getElementById('panel-update-title');
  var msg=document.getElementById('panel-update-message');
  if(title)title.textContent='CK 面板已更新';
  if(msg)msg.innerHTML='已更新到 <b id="panel-update-next">-</b>。本次更新内容如下。';
  var next=document.getElementById('panel-update-next');
  if(next)next.textContent=info.version||CK_PANEL_VERSION;
  chatRenderPanelUpdateNotes(info.notes);
  var btn=document.getElementById('panel-update-confirm');
  if(btn){
    btn.disabled=false;
    btn.textContent='知道了';
  }
  document.body.classList.add('panel-update-blocked');
  modal.classList.add('show');
  modal.setAttribute('aria-hidden','false');
}
function ckPanelReloadUrl(latest){
  var hash=location.hash||'';
  var base=location.origin+location.pathname;
  var params=new URLSearchParams(location.search||'');
  params.set('ck_reload',String(Date.now()));
  if(latest)params.set('ck_target',String(latest));
  return base+'?'+params.toString()+hash;
}
function ckPanelClearUpdateCaches(){
  var jobs=[];
  if('serviceWorker' in navigator&&navigator.serviceWorker.getRegistrations){
    var appScope='';
    try{
      var here=window.location.pathname||'/';
      appScope=here.slice(0,here.lastIndexOf('/')+1)||'/';
    }catch(e){appScope=''}
    jobs.push(navigator.serviceWorker.getRegistrations().then(function(regs){
      return Promise.all((regs||[]).map(function(reg){
        try{
          var scopePath=new URL(reg.scope).pathname;
          if(!appScope||scopePath!==appScope)return null;
        }catch(e){return null;}
        return reg.unregister().catch(function(){});
      }));
    }).catch(function(){}));
  }
  if(window.caches&&caches.keys){
    jobs.push(caches.keys().then(function(keys){
      return Promise.all((keys||[]).map(function(key){
        key=String(key||'');
        if(key.indexOf('ck-panel-shell-')===0)return caches.delete(key).catch(function(){});
        return null;
      }));
    }));
  }
  return Promise.all(jobs).catch(function(){});
}
function ckPanelForceReload(latest){
  var url=ckPanelReloadUrl(latest);
  var done=false;
  function go(){
    if(done)return;
    done=true;
    location.replace(url);
  }
  ckPanelClearUpdateCaches().then(go,go);
  setTimeout(go,2500);
}
function confirmPanelUpdate(){
  if(ckPanelUpdateMode==='notes'){
    var modal=document.getElementById('panel-update-modal');
    if(modal){
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden','true');
    }
    document.body.classList.remove('panel-update-blocked');
    ckPanelUpdateMode='update';
    return;
  }
  var latest=ckPanelUpdateTarget;
  try{
    if(document.body&&document.body.classList.contains('chat-active')){
      localStorage.setItem('ckPanelAfterUpdateTab','chat');
    }
  }catch(e){}
  try{if(latest)sessionStorage.setItem('ck_panel_reloaded_to',latest)}catch(e){}
  try{sessionStorage.removeItem('ck_panel_pending_reload')}catch(e){}
  var btn=document.getElementById('panel-update-confirm');
  if(btn){
    btn.disabled=true;
    btn.textContent='正在更新...';
  }
  ckPanelForceReload(latest);
}
function initApiKeyFromUrl(){
  var key='';
  try{
    var params=new URLSearchParams(window.location.search||'');
    key=String(params.get('key')||'').trim();
    if(key){
      params.delete('key');
      var qs=params.toString();
      var clean=window.location.pathname+(qs?'?'+qs:'')+(window.location.hash||'');
      history.replaceState(null,'',clean);
    }
  }catch(e){}
  return key;
}
var panelAuthKey='';
var panelAuthPromise=null;
var panelAppStarted=false;
function readStoredPanelKey(){
  try{return String(localStorage.getItem(API_KEY_STORAGE)||'').trim()}catch(e){return ''}
}
function isPanelAuthenticated(){
  return !!panelAuthKey;
}
function setPanelAuthLocked(locked,message){
  if(document.body)document.body.classList.toggle('panel-auth-locked',!!locked);
  var wrap=document.getElementById('loading-wrap');
  if(locked&&wrap)wrap.classList.remove('done');
  if(message)setLoading(locked?8:12,message);
}
function stopPanelDataTimers(){
  if(typeof stopDailyStatusRealtime==='function')stopDailyStatusRealtime();
}
function resumePanelDataTimers(){
  if(!panelAppStarted)return;
  if(currentPanelTab==='status'&&typeof startDailyStatusRealtime==='function')startDailyStatusRealtime();
}
function clearPanelAuthentication(failedKey){
  failedKey=String(failedKey||'').trim();
  var stored=readStoredPanelKey();
  var affectsCurrent=!failedKey||!panelAuthKey||panelAuthKey===failedKey;
  if(!failedKey||!stored||stored===failedKey){
    try{localStorage.removeItem(API_KEY_STORAGE)}catch(e){}
  }
  if(!affectsCurrent)return;
  panelAuthKey='';
  stopPanelDataTimers();
  setPanelAuthLocked(true,'等待 CK 网关面板 Key...');
}
function verifyPanelKey(key){
  key=String(key||'').trim();
  if(!key)return Promise.resolve(false);
  var url=urlWithPanelKey(GRAPH_API_BASE+'/config?__ck_auth='+Date.now(),key);
  var controller=typeof AbortController==='function'?new AbortController():null;
  var timeout=controller?setTimeout(function(){controller.abort()},15000):null;
  return fetch(url,{cache:'no-store',headers:{'Cache-Control':'no-cache'},signal:controller?controller.signal:undefined}).then(function(r){
    if(r.ok)return true;
    if(r.status===401||r.status===403)return false;
    throw new Error('CK 网关 Key 验证暂时不可用：HTTP '+r.status);
  }).finally(function(){if(timeout!==null)clearTimeout(timeout)});
}
function promptPanelKey(label,message){
  var text=label||'CK 网关面板 Key';
  return ckPromptDialog(text,'',{
    message:message||'请输入 CK 网关面板 Key。验证通过后才会加载面板数据。',
    placeholder:text,
    inputType:'password',
    confirmText:'验证并进入',
    required:true,
    cancelable:false,
    authGate:true
  });
}
function saveVerifiedPanelKey(key){
  panelAuthKey=String(key||'').trim();
  var persisted=saveRequestedApiKey(panelAuthKey);
  setPanelAuthLocked(false,'验证通过，正在加载...');
  resumePanelDataTimers();
  return persisted;
}
function ensurePanelAuthenticated(opts){
  opts=opts||{};
  if(isPanelAuthenticated()&&!opts.forcePrompt)return Promise.resolve(panelAuthKey);
  if(panelAuthPromise)return panelAuthPromise;
  setPanelAuthLocked(true,'正在验证访问权限...');
  var candidate=opts.forcePrompt?'':String(opts.candidate||readStoredPanelKey()||'').trim();
  var message=opts.message||'';
  var connectionFailures=0;
  panelAuthPromise=(async function(){
    while(true){
      if(!candidate){
        candidate=String(await promptPanelKey(opts.label,message)||'').trim();
        message='';
      }
      setPanelAuthLocked(true,'正在验证 Key...');
      try{
        if(await verifyPanelKey(candidate)){
          saveVerifiedPanelKey(candidate);
          return candidate;
        }
        clearPanelAuthentication(candidate);
        message='Key 验证失败，未加载任何面板数据。请重新输入。';
      }catch(e){
        panelAuthKey='';
        stopPanelDataTimers();
        connectionFailures++;
        var retryDelay=Math.min(10000,1000*Math.pow(2,Math.min(connectionFailures-1,4)));
        setPanelAuthLocked(true,'网关暂时无法连接，'+Math.ceil(retryDelay/1000)+' 秒后自动重试，无需重新输入 Key。');
        await new Promise(function(resolve){setTimeout(resolve,retryDelay)});
        continue;
      }
      connectionFailures=0;
      candidate='';
    }
  })();
  return panelAuthPromise.finally(function(){panelAuthPromise=null});
}
function panelDataFetch(url,init,opts){
  opts=opts||{};
  function run(key){
    var target=typeof url==='function'?url(key):url;
    if(opts.addKey!==false)target=urlWithPanelKey(target,key);
    return fetch(target,init);
  }
  return ensurePanelAuthenticated().then(function(key){
    return run(key).then(function(r){
      if(r.status!==401&&r.status!==403)return r;
      // 业务接口可能原样转发供应商的 401/403。只有专用 /config
      // 也拒绝当前 CK Key 时，才清除认证并要求用户重新输入。
      return verifyPanelKey(key).then(function(valid){return valid},function(){return null}).then(function(valid){
        if(valid!==false)return r;
        clearPanelAuthentication(key);
        return ensurePanelAuthenticated({
          label:opts.label,
          forcePrompt:true,
          message:'面板 Key 已失效，请重新输入。'
        }).then(function(nextKey){
        return run(nextKey).then(function(retry){
          if(retry.status!==401&&retry.status!==403)return retry;
          return verifyPanelKey(nextKey).then(function(nextValid){return nextValid},function(){return null}).then(function(nextValid){
            if(nextValid!==false)return retry;
            clearPanelAuthentication(nextKey);
            ensurePanelAuthenticated({label:opts.label,forcePrompt:true,message:'面板 Key 验证失败，请重新输入。'}).catch(function(){});
            return retry;
          });
        });
      });
      });
    });
  });
}
function storedPanelKey(){
  if(panelAuthKey)return panelAuthKey;
  var field='';
  try{
    var el=document.getElementById('chat-panel-key');
    field=el?String(el.value||'').trim():'';
  }catch(e){}
  if(field)return field;
  return readStoredPanelKey();
}
function urlWithPanelKey(url,key){
  key=String(key||storedPanelKey()||'').trim();
  if(!key)return url;
  try{
    var u=new URL(url,window.location.href);
    u.searchParams.set('key',key);
    return u.toString();
  }catch(e){
    return url+(url.indexOf('?')>=0?'&':'?')+'key='+encodeURIComponent(key);
  }
}
function saveRequestedApiKey(key){
  key=String(key||'').trim();
  if(!key)return false;
  var stored=false;
  try{localStorage.setItem(API_KEY_STORAGE,key);stored=readStoredPanelKey()===key}catch(e){stored=false}
  try{
    var el=document.getElementById('chat-panel-key');
    if(el)el.value=key;
  }catch(e){}
  return stored;
}
function requestApiKeyDialog(label){
  clearPanelAuthentication();
  return ensurePanelAuthenticated({forcePrompt:true,label:label||'CK 网关面板 Key'}).then(function(){return true});
}
function apiFetch(init){
  return panelDataFetch(API_BASE,init);
}
var MCP_TOOL_ALIASES={
  recall_memory:'mcp__memory__recall_memory',
  search_memory:'mcp__memory__search_memory',
  list_memories:'mcp__memory__list_memories',
  read_memory:'mcp__memory__read_memory',
  read_repo:'mcp__memory__read_repo',
  append_memory:'mcp__memory__append_memory',
  write_memory:'mcp__memory__write_memory',
  update_entry:'mcp__memory__update_entry',
  touch_memory:'mcp__memory__touch_memory',
  cleanup:'mcp__memory__cleanup',
  delete_repo:'mcp__memory__delete_repo'
};
function mcpToolName(tool){
  tool=String(tool||'').trim();
  return MCP_TOOL_ALIASES[tool]||tool;
}
function decodeJsonStringPrefix(text,quoteAt){
  text=String(text||'');
  var out='',esc=false;
  for(var i=quoteAt+1;i<text.length;i++){
    var ch=text.charAt(i);
    if(esc){
      if(ch==='n')out+='\n';
      else if(ch==='r')out+='\r';
      else if(ch==='t')out+='\t';
      else if(ch==='b')out+='\b';
      else if(ch==='f')out+='\f';
      else if(ch==='"'||ch==='\\'||ch==='/')out+=ch;
      else if(ch==='u'&&i+4<text.length){
        var hex=text.slice(i+1,i+5);
        if(/^[0-9a-fA-F]{4}$/.test(hex)){out+=String.fromCharCode(parseInt(hex,16));i+=4}
        else out+=ch;
      }else out+=ch;
      esc=false;
      continue;
    }
    if(ch==='\\'){esc=true;continue}
    if(ch==='"')return out;
    out+=ch;
  }
  return out;
}
function extractJsonContentString(text){
  text=String(text||'');
  var re=/"content"\s*:\s*"/g,match;
  while((match=re.exec(text))){
    var quoteAt=re.lastIndex-1;
    var content=decodeJsonStringPrefix(text,quoteAt);
    if(content)return content;
  }
  return '';
}
function normalizeMemoryMarkdownText(text){
  return String(text||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n').replace(/\n{0,2}\[truncated: \d+ chars omitted\]\s*$/,'');
}
function mcpUnwrapStructuredText(text){
  text=String(text||'');
  var trimmed=text.trim();
  if(!trimmed||!/^[\[{]/.test(trimmed))return text;
  try{
    var data=JSON.parse(trimmed);
    if(data&&typeof data==='object'&&!Array.isArray(data)){
      if(typeof data.content==='string')return data.content;
      if(Array.isArray(data.items)){
        var items=data.items.filter(function(item){return item&&typeof item==='object'&&item.name});
        var memoryItems=items.filter(function(item){
          var source=String(item.source||'');
          var path=String(item.path||'');
          return source==='memory'||source==='memory-index'||path.indexOf('memories/')===0;
        });
        if(memoryItems.length)items=memoryItems;
        return items.map(function(item){return String(item.name||'').trim()}).filter(Boolean).join('\n');
      }
    }
  }catch(e){}
  var content=extractJsonContentString(trimmed);
  if(content)return content;
  return text;
}
function mcpResultText(d){
  if(!d||typeof d!=='object')throw new Error('MCP 返回空响应');
  if(d.error)throw new Error(d.error.message||JSON.stringify(d.error));
  var result=d.result||{},content=result.content||[];
  var text=content&&content[0]?String(content[0].text||''):'';
  if(result.isError)throw new Error(text||'MCP 工具执行失败');
  if(/^FAILED:|^Unknown tool:/i.test(text))throw new Error(text);
  return mcpUnwrapStructuredText(text);
}
var catNameMap={timeline:'时间线',details:'详细记录',intimate:'亲密',preferences:'偏好',todo:'待办',rules:'规则',daily:'日常',feelings:'感受',dreams:'梦境',people:'人物',places:'地点',music:'音乐',food:'美食',health:'健康',work:'工作',memory:'记忆',important:'重要',archive:'归档',misc:'杂项',habits:'习惯',goals:'目标',ideas:'想法',quotes:'语录',gifts:'礼物',dates:'纪念日',promises:'承诺',fights:'吵架记录',growth:'成长',kinks:'癖好',body:'身体',toys:'玩具',fantasies:'幻想',aftercare:'事后关怀',boundaries:'边界','todo-panel':'面板待办','todo-memory':'记忆待办'};
function getCnName(k){return catNameMap[k.toLowerCase()]||''}
var currentPanelTab='chat';
var factLibraryData=null,factLibraryItems=[],factLibraryLoading=false,factLibraryRequestId=0,factLibraryOffset=0,factLibraryHasMore=false,factLibrarySearchTimer=null,factLibrarySort='recent',factDetailItem=null,factDetailSaving=false;
var EMPTY_CATEGORY_MARKER='[ck-panel-empty]';
function memoryRawContent(raw){
  if(raw==null)return '';
  if(typeof raw==='object'){
    if(typeof raw.content==='string')return normalizeMemoryMarkdownText(raw.content);
    if(raw.result&&typeof raw.result.content==='string')return normalizeMemoryMarkdownText(raw.result.content);
    return JSON.stringify(raw);
  }
  var text=String(raw||'');
  var trimmed=text.trim();
  if(/^[\[{]/.test(trimmed)){
    try{
      var data=JSON.parse(trimmed);
      if(data&&typeof data==='object'){
        if(typeof data.content==='string')return normalizeMemoryMarkdownText(data.content);
        if(data.result&&typeof data.result.content==='string')return normalizeMemoryMarkdownText(data.result.content);
      }
    }catch(e){}
    var content=extractJsonContentString(trimmed);
    if(content)return normalizeMemoryMarkdownText(content);
  }
  return normalizeMemoryMarkdownText(text);
}
function timeAgo(dateStr){if(!dateStr)return'';var d=new Date(dateStr);if(isNaN(d.getTime())){var norm=String(dateStr).replace(/[.\/]/g,'-').replace(/-+/g,'-').replace(/-$/,'');d=new Date(norm)}if(isNaN(d.getTime()))return'';var now=new Date(),diff=Math.floor((now-d)/864e5);if(diff<=0)return'今天';if(diff===1)return'昨天';if(diff<30)return diff+'天前';if(diff<365)return Math.floor(diff/30)+'个月前';return Math.floor(diff/365)+'年前'}
function dateKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function normalizeDateKey(s){return String(s||'').slice(0,10).replace(/[./]/g,'-')}
// Touch browsers can keep :hover after a tap, including across a drawer close.
// Only real mouse/trackpad movement enables it, even on hybrid devices.
(function(){
  var enabled=false;
  function setHover(value){
    if(enabled===value)return;
    enabled=value;
    document.documentElement.classList.toggle('ck-hover',value);
  }
  function clearHover(){setHover(false)}
  var capture={capture:true,passive:true};
  document.addEventListener('pointermove',function(event){
    if(!event.buttons)setHover(event.pointerType==='mouse');
  },capture);
  document.addEventListener('pointerdown',function(event){
    if(event.pointerType!=='mouse')clearHover();
  },capture);
  document.addEventListener('click',clearHover,capture);
  document.addEventListener('keydown',clearHover,capture);
  window.addEventListener('blur',clearHover);
  window.addEventListener('pagehide',clearHover);
  window.addEventListener('popstate',clearHover);
})();

function init(){
  syncPanelVersionBadge();
  startPanelVersionWatcher();
  var urlKey=initApiKeyFromUrl();
  try{
    var pending=sessionStorage.getItem('ck_panel_pending_reload')||'';
    var reloaded=sessionStorage.getItem('ck_panel_reloaded_to')||'';
    if(pending&&pending!==CK_PANEL_VERSION)setTimeout(function(){showPanelUpdateModal(pending)},0);
    else if(pending===CK_PANEL_VERSION)sessionStorage.removeItem('ck_panel_pending_reload');
    if(reloaded===CK_PANEL_VERSION){
      sessionStorage.removeItem('ck_panel_reloaded_to');
      setTimeout(function(){
        fetchPanelVersionInfo('__ck_version_check').then(function(info){
          if(!info.version)info.version=CK_PANEL_VERSION;
          showPanelUpdatedModal(info);
        }).catch(function(){showPanelUpdatedModal({version:CK_PANEL_VERSION,notes:[]})});
      },350);
    }
  }catch(e){}
  ensurePanelAuthenticated({candidate:urlKey}).then(startPanelDataApp);
}
function startPanelDataApp(){
  if(panelAppStarted)return;
  panelAppStarted=true;
  ckInitScrollControls();
  var d=new Date(),w=['周日','周一','周二','周三','周四','周五','周六'];
  document.getElementById('mem-date').textContent=d.getFullYear()+'.'+(d.getMonth()+1)+'.'+d.getDate()+' '+w[d.getDay()];
  var startTab='chat';
  try{
    startTab=localStorage.getItem('ckPanelAfterUpdateTab')||'chat';
    localStorage.removeItem('ckPanelAfterUpdateTab');
  }catch(e){}
  if(location.hash==='#token-usage')startTab='token-usage';
  if(location.hash==='#reminders')startTab='reminders';
  if(!document.getElementById('tab-'+startTab))startTab='chat';
  switchPanelTab(startTab);
  if(typeof ckRemindersBoot==='function')ckRemindersBoot();
  // 启动遮罩以前要等 MCP 记忆分类全部读完才收；那套隐藏页已经删掉了，
  // 现在首屏 tab 切好就可以收。别删这两行，否则面板会永远停在启动画面。
  setLoading(100,'已就绪');
  hideLoadingSoon(120);
}
function setLoading(pct,msg){
  var inner=document.getElementById('loading-inner');
  var text=document.getElementById('loading-text');
  if(inner)inner.style.width=Math.max(0,Math.min(100,pct))+'%';
  if(text)text.textContent=msg;
}
function hideLoadingSoon(delay){
  var wrap=document.getElementById('loading-wrap');
  if(wrap)setTimeout(function(){
    wrap.classList.add('done');
    document.documentElement.classList.remove('ck-starting');
    var themeColor=document.querySelector('meta[name="theme-color"]');
    if(themeColor)themeColor.content=document.body.classList.contains('dark')?getComputedStyle(document.documentElement).getPropertyValue('--ck-bg').trim():'#f7f7f7';
  },delay||120);
}
function shortText(s,n){
  s=(s||'').replace(/\s+/g,' ').trim();
  return s.length>n?s.slice(0,n)+'...':s;
}
function numOr(v,def){var n=Number(v);return isFinite(n)?n:def}
/* ===== Fact / 档案共享只读助手 ===== */
function factLibraryFilterValue(id){
  var el=document.getElementById(id);
  return el?String(el.value||'').trim():'';
}
function factLibraryFetch(offset,force){
  return panelDataFetch(factLibraryUrl(offset,force),{cache:'no-store'},{label:'CK 事实库'});
}
function factFacetOptions(id,facets,allLabel){
  var el=document.getElementById(id);if(!el)return;
  var selected=String(el.value||'');
  var html='<option value="">'+esc(allLabel)+'</option>';
  (Array.isArray(facets)?facets:[]).forEach(function(item){
    var value=String(item.value||''),label=String(item.label||value),count=numOr(item.count,0);
    html+='<option value="'+escAttr(value)+'">'+esc(label)+' · '+count+'</option>';
  });
  el.innerHTML=html;
  if(selected&&Array.prototype.some.call(el.options,function(opt){return opt.value===selected}))el.value=selected;
}
function renderFactLibrary(data){
  factLibraryData=data||null;
  renderFactFacets(data||{});
  renderFactStats(data||{});
  syncFactFilterDisclosure();
  renderFactCards();
  var more=document.getElementById('facts-more'),hint=document.getElementById('facts-more-hint');
  factLibraryHasMore=!!(data&&data.pagination&&data.pagination.has_more);
  if(more){more.hidden=!factLibraryHasMore;more.disabled=factLibraryLoading;more.textContent=factLibraryLoading?'读取中…':'继续加载';}
  if(hint)hint.textContent=factLibraryHasMore?'还可以继续加载下一批':'已到当前筛选结果末尾';
}
function loadMoreFacts(){if(factLibraryHasMore&&!factLibraryLoading)loadFactLibrary(false,false)}
function onFactSearch(value){
  var clear=document.getElementById('facts-query-clear');
  if(clear)clear.classList.toggle('show',!!String(value||'').trim());
  if(factLibrarySearchTimer)clearTimeout(factLibrarySearchTimer);
  factLibrarySearchTimer=setTimeout(function(){loadFactLibrary(true,false)},260);
}
function clearFactSearch(){
  var input=document.getElementById('facts-query');if(input)input.value='';
  var clear=document.getElementById('facts-query-clear');if(clear)clear.classList.remove('show');
  if(factLibrarySearchTimer)clearTimeout(factLibrarySearchTimer);
  loadFactLibrary(true,false);
}
function syncFactFilterDisclosure(){
  var current=document.getElementById('facts-filter-current');if(!current)return;
  var defaults={'facts-category':'','facts-person':'','facts-state':'all','facts-recalled':'','facts-sort':'recent'};
  var count=Object.keys(defaults).filter(function(id){var el=document.getElementById(id);return el&&el.value!==defaults[id]}).length;
  current.textContent=count?count+' 项已选':'全部条件';
  current.dataset.active=String(count>0);
}
function initFactFilterDisclosure(){
  var panel=document.getElementById('facts-filter-panel');if(!panel||panel.dataset.ready)return;
  panel.dataset.ready='true';panel.open=!(window.matchMedia&&window.matchMedia('(max-width:600px)').matches);
  syncFactFilterDisclosure();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFactFilterDisclosure,{once:true});else initFactFilterDisclosure();
function onFactFilterChange(){syncFactFilterDisclosure();loadFactLibrary(true,false)}
function onFactSortChange(value){factLibrarySort=String(value||'recent');syncFactFilterDisclosure();loadFactLibrary(true,false)}
/* ===== 独立 Fact 库 v2：动态分类、原文锚点与版本历史 ===== */
function factStateLabel(state){
  return String(state||'active').toLowerCase()==='expired'?'过期':'有效';
}
function factStateClass(state){
  return String(state||'active').toLowerCase()==='expired'?'is-expired':'is-active';
}
function factRowId(row){return String(row&&((row.fact_id||row.fact_key))||'')}
function factRowText(row){return String(row&&((row.text||row.value||row.summary))||'')}
function factRowSituation(row){return String(row&&row.situation||'').trim()}
function factRowCategory(row){return String(row&&((row.category||row.field_label||row.field))||'未分类').trim()||'未分类'}
function factRowPeople(row){
  var people=Array.isArray(row&&row.people)?row.people:[];
  if(!people.length&&row&&row.entity_name)people=[row.entity_name];
  var out=[],seen=Object.create(null);
  people.forEach(function(name){name=String(name||'').trim();if(name&&!seen[name]){seen[name]=1;out.push(name)}});
  return out;
}
function factRowSource(row){
  var source=row&&row.source&&typeof row.source==='object'?row.source:{};
  var refs=Array.isArray(row&&row.source_refs)?row.source_refs:[];
  if(!Object.keys(source).length&&refs.length){
    var ref=refs[refs.length-1];
    source=ref&&typeof ref==='object'?ref:{date:String(ref||'')};
  }
  return source;
}
function factSourceLabel(source){
  source=source||{};
  var path=String(source.path||'').replace(/^\/+/,''),segment=String(source.segment_id||source.segment||'').trim();
  var label=path||(source.date?('chatlog/'+source.date):'chatlog 原文');
  return label+(segment?(' / '+segment):'');
}
function factSourceUrl(source){
  source=source||{};
  var raw=String(source.url||'').trim();
  if(/^https:\/\/github\.com\/tlomcc\/memory-server\/(?:blob|tree)\/main\//i.test(raw))return raw;
  var path=String(source.path||'').replace(/^\/+/,''),repo=String(source.repo||'tlomcc/memory-server');
  if(!/^tlomcc\/memory-server$/i.test(repo)||!/^chat-log\/[A-Za-z0-9._-]+\.md$/.test(path))return '';
  var url='https://github.com/tlomcc/memory-server/blob/main/'+path.split('/').map(encodeURIComponent).join('/');
  var start=Math.max(0,parseInt(source.start_line,10)||0),end=Math.max(start,parseInt(source.end_line,10)||0);
  if(start)url+='#L'+start+(end&&end!==start?'-L'+end:'');
  return url;
}
function factLibraryUrl(offset,force){
  var params=[];
  function add(name,value){if(value!==undefined&&value!==null&&String(value)!=='')params.push(encodeURIComponent(name)+'='+encodeURIComponent(String(value)))}
  add('state',factLibraryFilterValue('facts-state')||'all');
  add('q',factLibraryFilterValue('facts-query'));
  add('category',factLibraryFilterValue('facts-category'));
  add('person',factLibraryFilterValue('facts-person'));
  add('recalled',factLibraryFilterValue('facts-recalled'));
  add('sort',factLibrarySort||'recent');
  add('offset',offset||0);add('limit',100);
  if(force){add('refresh','1');add('_t',Date.now())}
  return ENTITY_FACTS_URL+'?'+params.join('&');
}
function renderFactFacets(data){
  var facets=data&&data.facets||{};
  factFacetOptions('facts-category',facets.categories||facets.fields,'全部分类');
  factFacetOptions('facts-person',facets.people||facets.entities,'全部人物');
}
function renderFactStats(data){
  var box=document.getElementById('facts-stats');if(!box)return;
  var c=data&&data.counts||{},facets=data&&data.facets||{};
  var categories=(facets.categories||facets.fields||[]).length,people=(facets.people||facets.entities||[]).length;
  var pills=[
    {n:numOr(c.active,0),l:'有效 Fact',tone:'accent'},
    {n:numOr(c.expired,0),l:'过期',tone:numOr(c.expired,0)?'warn':'plain'},
    {n:categories,l:'分类',tone:'plain'},
    {n:people,l:'关联人物',tone:'plain'},
    {n:numOr(c.recalled,0),l:'已召回',tone:'ok'},
    {n:numOr(c.recall_count_total,0),l:'累计召回',tone:'plain'}
  ];
  box.innerHTML=pills.map(function(p){return '<div class="facts-stat facts-stat-'+p.tone+'"><b>'+p.n+'</b><span>'+esc(p.l)+'</span></div>'}).join('');
  var count=document.getElementById('facts-count');
  if(count)count.textContent='当前筛选 '+numOr((data&&data.pagination||{}).total,0)+' 条 · 全库 '+numOr(c.total,numOr(c.active,0)+numOr(c.expired,0))+' 条';
  var updated=document.getElementById('facts-updated');
  if(updated)updated.textContent=data&&data.updated?('更新于 '+data.updated):'已读取当前 Fact 库';
}
function renderFactCard(row){
  var id=factRowId(row),text=factRowText(row),situation=factRowSituation(row),category=factRowCategory(row),people=factRowPeople(row),source=factRowSource(row);
  var encoded=encodeURIComponent(id),state=String(row.status||row.state||'active').toLowerCase(),recallCount=numOr(row.recall_count,row.recall_count_total||0);
  var recalled=recallCount?('召回 '+recallCount+' 次'+(row.last_recalled_at?' · '+row.last_recalled_at:'')):'从未召回';
  var sourceUrl=factSourceUrl(source),sourceHtml=sourceUrl?'<a class="fact-source-link" href="'+escAttr(sourceUrl)+'" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">'+esc(factSourceLabel(source))+'</a>':'<span class="fact-source-missing">'+esc(factSourceLabel(source))+'</span>';
  var peopleHtml=people.length?people.map(function(name){return '<span class="fact-person-chip">'+esc(name)+'</span>'}).join(''):'<span class="fact-person-empty">未标人物</span>';
  return '<article class="fact-card '+factStateClass(state)+'" data-fact-key="'+escAttr(encoded)+'" role="button" tabindex="0" aria-label="查看 '+escAttr(category+' '+text)+'">'+
    '<span class="fact-card-time">'+esc(row.time||row.last_seen||row.first_seen||'时间待确认')+'</span>'+
    '<span class="fact-card-main"><span class="fact-card-top"><span class="fact-category-label">'+esc(category)+'</span><span class="fact-state '+factStateClass(state)+'">'+factStateLabel(state)+'</span></span>'+
    (situation?'<span class="fact-card-situation">场景 · '+esc(situation)+'</span>':'')+
    '<strong class="fact-card-value">'+esc(text||'暂无正文')+'</strong><span class="fact-people-row">'+peopleHtml+'</span>'+
    '<span class="fact-card-meta"><span>证据 '+numOr(row.evidence_count,1)+' 次</span><span>'+esc(recalled)+'</span><span>'+sourceHtml+'</span></span></span><span class="fact-card-arrow" aria-hidden="true">›</span></article>';
}
function renderFactCards(){
  var box=document.getElementById('facts-cards');if(!box)return;
  if(!box.dataset.factDelegated){
    box.dataset.factDelegated='1';
    function openFrom(target){
      var card=target&&target.closest?target.closest('.fact-card[data-fact-key]'):null;
      if(!card||!box.contains(card))return;
      var key='';try{key=decodeURIComponent(card.getAttribute('data-fact-key')||'')}catch(e){key=''}
      if(key)openFactDetail(key);
    }
    box.addEventListener('click',function(ev){if(ev.target&&ev.target.closest&&ev.target.closest('a'))return;openFrom(ev.target)});
    box.addEventListener('keydown',function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();openFrom(ev.target)}});
  }
  if(!factLibraryData){box.innerHTML='<div class="empty-state small">进入本页后自动读取...</div>';return}
  if(!factLibraryItems.length){
    var q=factLibraryFilterValue('facts-query');
    box.innerHTML='<div class="facts-empty"><b>'+(q?'没有匹配的 Fact':'当前没有可展示的 Fact')+'</b><span>'+(q?'换一个正文、人物或分类关键词再试。':'提取脚本尚未生成数据，或当前筛选没有结果。')+'</span></div>';return;
  }
  var groups=[],byCategory=Object.create(null);
  factLibraryItems.forEach(function(row){var category=factRowCategory(row);if(!byCategory[category]){byCategory[category]=[];groups.push(category)}byCategory[category].push(row)});
  if(!window.factCollapsedCategories)window.factCollapsedCategories={};
  box.innerHTML=groups.map(function(category){
    var rows=byCategory[category];
    var collapsed=window.factCollapsedCategories[category]===true;
    return '<details class="fact-category-group"'+(collapsed?'':' open')+' data-fact-category="'+escAttr(category)+'"><summary><div><span class="fact-category-mark" aria-hidden="true"></span><h3>'+esc(category)+'</h3></div><b>'+rows.length+'</b><span class="fact-category-caret" aria-hidden="true">›</span></summary><div class="fact-category-items">'+rows.map(renderFactCard).join('')+'</div></details>';
  }).join('');
  if(!box.dataset.factGroupDelegated){
    box.dataset.factGroupDelegated='1';
    box.addEventListener('toggle',function(ev){
      var group=ev.target;
      if(!group||!group.classList||!group.classList.contains('fact-category-group'))return;
      var cat=group.getAttribute('data-fact-category');
      if(cat)window.factCollapsedCategories[cat]=!group.open;
    },true);
  }
}
function loadFactLibrary(reset,force){
  reset=reset!==false;if(factLibraryLoading&&!reset)return Promise.resolve();
  var requestId=++factLibraryRequestId,offset=reset?0:factLibraryOffset;
  factLibraryLoading=true;
  var status=document.getElementById('facts-status'),box=document.getElementById('facts-cards'),more=document.getElementById('facts-more');
  if(reset&&box)box.innerHTML='<div class="empty-state small">正在读取 Fact 库…</div>';
  if(status)status.textContent=reset?'正在读取独立 Fact 库…':'正在加载下一批 Fact…';if(more)more.disabled=true;
  return factLibraryFetch(offset,!!force).then(function(resp){if(!resp.ok)throw new Error('HTTP '+resp.status);return resp.json()}).then(function(data){
    if(requestId!==factLibraryRequestId)return;
    if(!data||!Array.isArray(data.items)||!data.pagination)throw new Error('Fact 库返回格式无效');
    if(reset)factLibraryItems=[];factLibraryItems=factLibraryItems.concat(data.items);
    factLibraryOffset=numOr(data.pagination.next_offset,offset+data.items.length);factLibraryHasMore=!!data.pagination.has_more;
    renderFactLibrary(data);
    if(status)status.textContent=data.source==='standalone'
      ?'独立 Fact 已同步；打开任意 Fact 可直接修正正文。'
      :'独立 Fact 尚未初始化，当前临时显示旧小档案 Fact；新库生成后会自动切换。';
  }).catch(function(err){
    if(requestId!==factLibraryRequestId)return;
    if(status)status.textContent='Fact 库暂时读取失败：'+(err&&err.message?err.message:'请稍后重试');
    if(box)box.innerHTML='<div class="facts-empty facts-empty-error"><b>暂时读不到 Fact 库</b><span>点击右上角“刷新”重试；页面不会修改任何 Fact。</span></div>';if(more)more.hidden=true;
  }).finally(function(){if(requestId!==factLibraryRequestId)return;factLibraryLoading=false;if(more){more.disabled=false;more.hidden=!factLibraryHasMore;more.textContent='继续加载'}});
}
function clearFactFilters(){
  ['facts-query','facts-category','facts-person','facts-recalled'].forEach(function(id){var el=document.getElementById(id);if(el)el.value=''});
  var state=document.getElementById('facts-state');if(state)state.value='all';
  var clear=document.getElementById('facts-query-clear');if(clear)clear.classList.remove('show');
  var sort=document.getElementById('facts-sort');if(sort){sort.value='recent';factLibrarySort='recent'}syncFactFilterDisclosure();loadFactLibrary(true,false);
}
function renderFactSourceDetail(source){
  var url=factSourceUrl(source),label=factSourceLabel(source),positions=[];
  if(source&&source.start!==undefined)positions.push('字符 '+source.start+'-'+source.end);
  if(source&&source.start_line)positions.push('行 '+source.start_line+(source.end_line&&source.end_line!==source.start_line?('-'+source.end_line):''));
  return '<div class="fact-source-detail"><p>'+(url?('<a href="'+escAttr(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>'):esc(label))+'</p>'+(positions.length?'<small>'+esc(positions.join(' · '))+'</small>':'')+'</div>';
}
function renderFactHistory(history){
  if(!Array.isArray(history)||!history.length)return '<p class="fact-detail-muted">暂无被覆盖的旧值</p>';
  return history.slice().reverse().map(function(item){
    var value=item&&typeof item==='object'?String(item.text||item.value||''):String(item||''),date=item&&typeof item==='object'?String(item.edited_at||item.expired_at||item.time||item.last_seen||''):'';
    return '<div class="fact-history-row"><span>'+esc(value||'旧值')+'</span><small>'+esc(date||'历史版本')+'</small></div>';
  }).join('');
}
function renderFactDetail(item,saveStatus){
  item=item||{};var source=factRowSource(item),people=factRowPeople(item),state=String(item.status||item.state||'active').toLowerCase();
  var recallTotal=numOr(item.recall_count,item.recall_count_total||0),health=String(item.vector_status||'missing');
  var html='<div class="fact-detail-head"><div class="facts-kicker"><span></span>FACT · '+(state==='expired'?'EXPIRED':'ACTIVE')+'</div><h3>'+esc(factRowCategory(item))+'</h3><p>'+esc(item.time||item.last_seen||'时间待确认')+' · '+factStateLabel(state)+'</p></div>';
  var value=factRowText(item)||'',situation=factRowSituation(item),changedStatus=saveStatus||'';
  html+='<div class="fact-detail-value fact-detail-editor-wrap"><label for="fact-detail-situation">场景</label><input id="fact-detail-situation" class="fact-detail-situation-input" maxlength="80" value="'+escAttr(situation)+'" oninput="onFactEditorInput()" '+(factDetailSaving?'disabled':'')+' placeholder="当时在做什么或处于什么情境"><label for="fact-detail-editor">正文</label><textarea id="fact-detail-editor" maxlength="220" rows="5" oninput="onFactEditorInput()" '+(factDetailSaving?'disabled':'')+'>'+esc(value)+'</textarea><div class="fact-detail-editor-foot"><span id="fact-detail-char-count">'+value.length+'/220</span><span id="fact-detail-save-status" class="'+(changedStatus?'is-visible':'')+'" aria-live="polite">'+esc(changedStatus)+'</span><button id="fact-detail-reload" class="fact-detail-reload" type="button" onclick="reloadFactDetail()" hidden>载入最新</button><button id="fact-detail-save" class="fact-detail-save" type="button" onclick="saveFactDetail()" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h12l2 2v14H5zM8 4v6h8V4M8 16h8"/></svg><span>保存</span></button></div></div>';
  if(state==='expired')html+='<div class="fact-detail-block"><b>过期原因</b><p>'+esc(item.expired_reason||'被后续更新事实替代')+'</p></div>';
  if(people.length)html+='<div class="fact-detail-chips">'+people.map(function(name){return '<span>'+esc(name)+'</span>'}).join('')+'</div>';
  html+='<div class="fact-detail-grid"><div><span>证据次数</span><b>'+numOr(item.evidence_count,1)+'</b></div><div><span>召回次数</span><b>'+recallTotal+'</b></div><div><span>最新召回</span><b>'+esc(item.last_recalled_at||'-')+'</b></div><div><span>状态</span><b>'+factStateLabel(state)+'</b></div></div>';
  html+='<div class="fact-detail-block"><b>来源原文</b>'+renderFactSourceDetail(source)+'</div>';
  html+='<div class="fact-detail-block"><b>历史旧值</b>'+renderFactHistory(item.history)+'</div>';
  html+='<details class="entity-raw"><summary>技术信息</summary><pre>'+esc(JSON.stringify({fact_id:factRowId(item),category:factRowCategory(item),situation:factRowSituation(item),status:state,vector_status:health,vector_dimension:item.vector_dimension||0,recall_count:recallTotal,source:source},null,2))+'</pre></details>';
  return html;
}
function onFactEditorInput(){
  var editor=document.getElementById('fact-detail-editor'),situationEditor=document.getElementById('fact-detail-situation'),count=document.getElementById('fact-detail-char-count'),save=document.getElementById('fact-detail-save'),status=document.getElementById('fact-detail-save-status'),reload=document.getElementById('fact-detail-reload');
  if(!editor)return;var value=String(editor.value||''),original=factRowText(factDetailItem);
  if(count)count.textContent=value.length+'/220';
  var situation=String((situationEditor&&situationEditor.value)||'').trim(),originalSituation=factRowSituation(factDetailItem);
  if(save)save.disabled=factDetailSaving||!value.trim()||value.trim()===String(original||'').trim()&&situation===originalSituation;
  if(status){status.textContent='';status.classList.remove('is-visible','is-error','is-ok')}
  if(reload)reload.hidden=true;
}
function setFactSaveState(message,tone,showReload){
  var editor=document.getElementById('fact-detail-editor'),situationEditor=document.getElementById('fact-detail-situation'),save=document.getElementById('fact-detail-save'),status=document.getElementById('fact-detail-save-status'),reload=document.getElementById('fact-detail-reload');
  if(editor)editor.disabled=factDetailSaving;
  if(situationEditor)situationEditor.disabled=factDetailSaving;
  if(save){save.disabled=factDetailSaving||!editor||!String(editor.value||'').trim();save.classList.toggle('is-saving',factDetailSaving)}
  if(status){status.textContent=message||'';status.className='is-visible'+(tone?(' is-'+tone):'')}
  if(reload)reload.hidden=!showReload;
}
function replaceFactLibraryItem(item){
  var id=factRowId(item),found=false;
  factLibraryItems=factLibraryItems.map(function(row){if(factRowId(row)!==id)return row;found=true;return Object.assign({},row,item)});
  if(!found&&id)factLibraryItems.push(item);
  renderFactCards();
}
function saveFactDetail(){
  if(factDetailSaving||!factDetailItem)return;
  var editor=document.getElementById('fact-detail-editor'),situationEditor=document.getElementById('fact-detail-situation'),value=String((editor&&editor.value)||'').trim(),situation=String((situationEditor&&situationEditor.value)||'').trim();
  if(!value){setFactSaveState('正文不能为空','error',false);return}
  if(value.length>220){setFactSaveState('正文不能超过 220 字','error',false);return}
  if(situation.length>80){setFactSaveState('场景不能超过 80 字','error',false);return}
  var previousItem=Object.assign({},factDetailItem);
  var factId=factRowId(previousItem),generation=String(previousItem.generation||(factLibraryData&&factLibraryData.generation)||'');
  var conflictSeen=false;
  factDetailItem=Object.assign({},previousItem,{text:value,value:value,summary:value,situation:situation});
  replaceFactLibraryItem(factDetailItem);
  factDetailSaving=true;setFactSaveState('保存中…','',false);
  panelDataFetch(ENTITY_FACTS_URL+'/'+encodeURIComponent(factId),{
    method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({text:value,situation:situation,expected_generation:generation})
  },{label:'保存 Fact'}).then(function(resp){
    return resp.json().catch(function(){return {error:'HTTP '+resp.status}}).then(function(data){return {ok:resp.ok,status:resp.status,data:data}});
  }).then(function(result){
    if(!result.ok){
      var err=new Error(result.data&&result.data.error?result.data.error:('HTTP '+result.status));
      err.status=result.status;err.payload=result.data;throw err;
    }
    if(!result.data||!result.data.item)throw new Error('Fact 保存返回格式无效');
    factDetailItem=result.data.item;
    if(factLibraryData)factLibraryData.generation=String(result.data.generation||factDetailItem.generation||'');
    replaceFactLibraryItem(factDetailItem);
    var body=document.getElementById('eg-detail-body');
    if(body){body.innerHTML=renderFactDetail(factDetailItem,result.data.changed===false?'内容未变化':'已保存');body.scrollTop=0}
    var saved=document.getElementById('fact-detail-save-status');if(saved)saved.classList.add('is-ok');
  }).catch(function(err){
    var conflict=err&&err.status===409;
    conflictSeen=conflict;
    factDetailItem=previousItem;
    replaceFactLibraryItem(previousItem);
    setFactSaveState(conflict?'这条 Fact 已有更新，未覆盖当前版本':('保存失败：'+(err&&err.message?err.message:'请稍后重试')),conflict?'error':'error',conflict);
  }).finally(function(){
    factDetailSaving=false;
    var editorNow=document.getElementById('fact-detail-editor');if(editorNow)editorNow.disabled=false;
    var saveNow=document.getElementById('fact-detail-save');if(saveNow){
      var situationNow=document.getElementById('fact-detail-situation'),currentValue=String((editorNow&&editorNow.value)||'').trim(),savedValue=String(factRowText(factDetailItem)||'').trim(),currentSituation=String((situationNow&&situationNow.value)||'').trim();
      saveNow.classList.remove('is-saving');saveNow.disabled=conflictSeen||!currentValue||currentValue===savedValue&&currentSituation===factRowSituation(factDetailItem);
    }
  });
}
function reloadFactDetail(){if(factDetailItem)openFactDetail(factRowId(factDetailItem))}
function openFactDetail(factId){
  var sheet=document.getElementById('eg-detail-sheet'),body=document.getElementById('eg-detail-body');if(!sheet||!body)return;
  factDetailSaving=false;factDetailItem=null;body.innerHTML='<div class="fact-detail-loading">正在读取这条 Fact…</div>';body.scrollTop=0;sheet.classList.add('show');document.body.classList.add('eg-sheet-open');
  panelDataFetch(ENTITY_FACTS_URL+'/'+encodeURIComponent(String(factId||'')),{cache:'no-store'},{label:'CK Fact 详情'}).then(function(resp){if(!resp.ok)throw new Error('HTTP '+resp.status);return resp.json()}).then(function(data){if(!data||!data.item)throw new Error('Fact 详情格式无效');factDetailItem=data.item;if(!factDetailItem.generation)factDetailItem.generation=data.generation||'';body.innerHTML=renderFactDetail(factDetailItem);body.scrollTop=0}).catch(function(err){body.innerHTML='<div class="facts-empty facts-empty-error"><b>这条 Fact 暂时读不到</b><span>'+esc(err&&err.message?err.message:'请稍后重试')+'</span></div>'});
}
/* ===== 信息网 · 可搜索卡片视图（新版） ===== */
var ENTITY_TYPE_ORDER=['person','event','place','thing','mood','topic'];

function closeEntityDetail(){
  var sheet=document.getElementById('eg-detail-sheet');
  if(sheet)sheet.classList.remove('show');
  document.body.classList.remove('eg-sheet-open');
}

var CK_SHEET_DISMISS_DISTANCE=100;
function ckSheetDragTargetIsTextEdit(target){
  if(!target)return false;
  if(target.nodeType===3)target=target.parentElement;
  if(!target||!target.closest)return false;
  return !!target.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]');
}

/* ===== 实体详情底部卡片：下滑关闭手势 ===== */
var egSheetDrag={active:false,committed:false,startY:0,startT:0,dy:0,panel:null,wide:false};
function egSheetBaseTransform(){return egSheetDrag.wide?'translateX(-50%)':''}
function egSheetTouchStart(e){
  var sheet=document.getElementById('eg-detail-sheet');
  if(!sheet||!sheet.classList.contains('show')){egSheetDrag.active=false;return}
  var target=e.target;
  if(ckSheetDragTargetIsTextEdit(target)){egSheetDrag.active=false;return}
  var body=document.getElementById('eg-detail-body');
  if(body&&body.scrollTop>0&&body.contains(target)){egSheetDrag.active=false;return}   // 内容没滚到顶 → 先让它正常滚
  var panel=sheet.querySelector('.eg-detail-panel');
  if(!panel){egSheetDrag.active=false;return}
  var t=e.touches?e.touches[0]:e;
  egSheetDrag.active=true;egSheetDrag.committed=false;
  egSheetDrag.startY=t.clientY;egSheetDrag.startT=Date.now();egSheetDrag.dy=0;egSheetDrag.panel=panel;
  egSheetDrag.wide=window.matchMedia('(min-width:560px)').matches;
}
function egSheetTouchMove(e){
  if(!egSheetDrag.active)return;
  var t=e.touches?e.touches[0]:e;
  var dy=t.clientY-egSheetDrag.startY;
  if(!egSheetDrag.committed){
    if(dy>6){egSheetDrag.committed=true;egSheetDrag.panel.style.transition='none';}
    else if(dy<-6){egSheetDrag.active=false;return;}            // 往上滑 → 放弃，交还滚动
    else return;
  }
  if(dy<0)dy=0;
  egSheetDrag.dy=dy;
  egSheetDrag.panel.style.transform=egSheetBaseTransform()+' translateY('+dy+'px)';
  if(e.cancelable)e.preventDefault();
}
function egSheetTouchEnd(){
  if(!egSheetDrag.active)return;
  var panel=egSheetDrag.panel,dy=egSheetDrag.dy;
  egSheetDrag.active=false;egSheetDrag.committed=false;
  if(!panel)return;
  if(dy>CK_SHEET_DISMISS_DISTANCE){
    panel.style.transition='transform .2s ease';
    panel.style.transform=egSheetBaseTransform()+' translateY(100%)';
    setTimeout(function(){closeEntityDetail();panel.style.transition='';panel.style.transform=egSheetBaseTransform();},190);
  }else{
    panel.style.transition='transform .2s ease';
    panel.style.transform=egSheetBaseTransform();
    setTimeout(function(){panel.style.transition='';},210);
  }
}
(function attachEgSheetGesture(){
  var sheet=document.getElementById('eg-detail-sheet');
  if(!sheet)return;
  var panel=sheet.querySelector('.eg-detail-panel');
  if(!panel)return;
  panel.addEventListener('touchstart',egSheetTouchStart,{passive:true});
  panel.addEventListener('touchmove',egSheetTouchMove,{passive:false});
  panel.addEventListener('touchend',egSheetTouchEnd,{passive:true});
  panel.addEventListener('touchcancel',egSheetTouchEnd,{passive:true});
})();

/* ===== 每日状态页 ===== */
var DAILY_STATUS_URL=GRAPH_API_BASE+'/daily-status';
var DAILY_FACT_RETRY_URL=GRAPH_API_BASE+'/fact-daily-retry';
var dailyStatusTimer=null,dailyStatusLoading=false;
function dailyStatusFetch(){
  return panelDataFetch(DAILY_STATUS_URL+'?_t='+Date.now(),{cache:'no-store'});
}
function loadDailyStatus(force){
  var body=document.getElementById('daily-status-body');
  if(dailyStatusLoading)return;
  dailyStatusLoading=true;
  if(force&&body&&!body.querySelector('.ds-fact'))body.innerHTML='<div class="empty-state small">读取中...</div>';
  dailyStatusFetch().then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(d){
    renderDailyStatus(d);
  }).catch(function(){
    if(body&&(force||!body.querySelector('.ds-fact')))body.innerHTML='<div class="entity-error">读不到状态。检查网关是否在线、key 是否正确（点刷新会让你重新输 key）。</div>';
  }).then(function(){dailyStatusLoading=false});
}
function dailyFactStatusLabel(status){
  return ({not_created:'未触发',queued:'已排队',running:'运行中',retry_wait:'等待重试',blocked:'已阻止',published:'已发布',no_content:'无有效内容',superseded:'来源已变化',unavailable:'状态不可用'})[status]||status||'未知';
}
// 阶段中文名网关也给一份（stage_label），这里留一份兜底，两边都没有就显示原始键名。
function dailyFactStageLabel(f){
  var stage=String((f&&f.stage)||'');
  if(f&&f.stage_label)return String(f.stage_label)+(stage?('（'+stage+'）'):'');
  var map={source:'读取来源',segment:'语义分段',extract:'提取候选',audit:'质量审核',repair:'修补候选',
    verify:'证据校验',completeness:'完整性巡查',missing_repair:'补漏修补',missing_verify:'补漏校验',
    merge:'合并入库',published:'已发布',no_content:'无有效内容'};
  if(map[stage])return map[stage]+'（'+stage+'）';
  return stage||'尚未进入任何阶段';
}
// 全部 18 个 stats 都要能看到：以前只显示 4 个，用户看不出卡在哪一步。
var DAILY_FACT_STAT_LABELS=[
  ['segments','分段'],['extracted_segments','已提取段'],['candidates','候选'],
  ['audited','审计'],['repaired','修补'],['verified','复核'],
  ['completeness_windows','完整性窗口'],['missing_found','发现遗漏'],['missing_added','补入遗漏'],
  ['final_facts','最终入库'],['final_new','新增'],['final_repeat','重复'],
  ['final_update','更新'],['final_expired','过期'],['assistant_echo_noop','助手回声跳过'],
  ['stage_work_units','阶段工作量'],['merge_decisions','合并判定'],['self_heal_runs','断点自愈']
];
function dsNum(value){
  var n=Number(value||0);
  return isFinite(n)?String(n):'0';
}
function dsSeconds(value){
  var n=Number(value||0);
  if(!isFinite(n)||n<=0)return '0s';
  if(n<10)return n.toFixed(2)+'s';
  if(n<600)return n.toFixed(1)+'s';
  return Math.round(n/60)+'min';
}
function dailyFactApiStatsHtml(f){
  var api=(f&&f.api_stats&&typeof f.api_stats==='object')?f.api_stats:{};
  var calls=Number(api.http_calls||0)||0;
  var ok=Number(api.http_ok||0)||0;
  var failed=Number(api.http_failed||0)||0;
  var html='<div class="ds-fact-sub"><span>API 调用（真实 HTTP 次数，含单次调用内部重试）</span>';
  if(!calls){
    html+='<b>还没有调用过 API</b></div>';
    return html;
  }
  html+='<b>共 '+dsNum(calls)+' 次 · 成功 '+dsNum(ok)+' · 失败 '+dsNum(failed)+
    ' · 累计 '+dsSeconds(api.seconds_total)+
    ' · 令牌 入'+dsNum(api.input_tokens)+'/出'+dsNum(api.output_tokens)+'</b></div>';
  var purposes=(api.by_purpose&&typeof api.by_purpose==='object')?api.by_purpose:{};
  var purposeKeys=Object.keys(purposes);
  if(purposeKeys.length){
    purposeKeys.sort(function(a,b){return (Number(purposes[b].calls||0)||0)-(Number(purposes[a].calls||0)||0)});
    html+='<div class="ds-fact-tags"><span>按用途</span>'+purposeKeys.map(function(key){
      var slot=purposes[key]||{};
      return '<i>'+esc(key)+' '+dsNum(slot.calls)+' 次（成功 '+dsNum(slot.ok)+'/失败 '+dsNum(slot.failed)+'，'+dsSeconds(slot.seconds)+'）</i>';
    }).join('')+'</div>';
  }
  var errors=(api.by_error&&typeof api.by_error==='object')?api.by_error:{};
  var errorKeys=Object.keys(errors);
  if(errorKeys.length){
    errorKeys.sort(function(a,b){return (Number(errors[b])||0)-(Number(errors[a])||0)});
    html+='<div class="ds-fact-tags ds-fact-tags-bad"><span>按错误</span>'+errorKeys.map(function(key){
      return '<i>'+esc(key)+' × '+dsNum(errors[key])+'</i>';
    }).join('')+'</div>';
  }
  var recent=Array.isArray(api.recent)?api.recent.slice(-10).reverse():[];
  if(recent.length){
    html+='<div class="ds-fact-log"><span>最近 '+recent.length+' 次调用（新→旧）</span>'+recent.map(function(row){
      row=row||{};
      var mark=row.ok?'✅':'❌';
      var tail=row.ok?'':('｜'+esc(row.error_type||('HTTP '+dsNum(row.http_status))));
      return '<i>'+mark+' '+esc(String(row.at||'').replace('T',' ').slice(0,19))+'｜'+esc(row.purpose||'-')+'｜'+dsSeconds(row.seconds)+tail+'</i>';
    }).join('')+'</div>';
  }
  return html;
}
function renderDailyFactStatus(f){
  f=f||{};
  var status=String(f.status||'not_created');
  var position=Math.max(0,Number(f.stage_position||0));
  var total=Math.max(0,Number(f.stage_total||0));
  var progress=total?Math.min(100,Math.round(position*100/total)):0;
  var retryable=['blocked','retry_wait','superseded','not_created','unavailable'].indexOf(status)>=0;
  var stats=f.stats||{};
  var provider=[f.provider_name||f.provider_id||'',f.provider_host||'',f.model||''].filter(Boolean).join(' · ');
  var attempt=Math.max(0,Number(f.attempt||0));
  var html='<section class="ds-fact ds-fact-'+escAttr(status)+'">';
  html+='<div class="ds-fact-head"><div><span>Fact 提取 · '+esc(f.target_date||'昨日')+'</span><b>'+esc(dailyFactStatusLabel(status))+'</b></div>';
  if(retryable)html+='<button class="btn btn-outline btn-sm" id="daily-fact-retry" type="button" onclick="retryDailyFact(\''+escAttr(f.target_date||'')+'\')">补跑 '+esc(f.target_date||'昨日')+'</button>';
  html+='</div>';
  // 欠费和重试耗尽单独给横幅：这两种情况点补跑之前得先把根因解决掉。
  if(f.billing_blocked){
    html+='<div class="ds-fact-banner ds-fact-banner-bad"><b>上游 API 余额不足 / 欠费，任务已停下</b>'+
      '<span>充值之后点上面的「补跑」继续。已经不会再无限重试了（以前会从凌晨一直刷到早上）。</span></div>';
  }else if(f.retry_exhausted){
    html+='<div class="ds-fact-banner ds-fact-banner-bad"><b>连续重试都失败，任务已停下</b>'+
      '<span>看下面的「最近错误」和 API 错误统计，解决后点「补跑」。</span></div>';
  }else if(f.is_stalled){
    html+='<div class="ds-fact-banner ds-fact-banner-bad"><b>连续多个切片没有任何进展，任务已停下</b>'+
      '<span>说明流水线在原地打转，不是慢。看下面的阶段和自愈次数。</span></div>';
  }
  html+='<div class="ds-phase-card"><span class="ds-section-label">当前阶段</span><div class="ds-fact-progress" role="progressbar" aria-label="阶段进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+progress+'"><i style="width:'+progress+'%"></i></div>';
  html+='<div class="ds-fact-stage"><b>'+esc(dailyFactStageLabel(f).replace(/（[^）]+）$/,''))+'</b><span>'+(total?(position+' / '+total+' 阶段'):'等待阶段进度')+'</span></div></div>';
  html+='<div class="ds-fact-metrics">'+
    '<span><b>'+Number(stats.candidates||0)+'</b>候选</span>'+
    '<span><b>'+Number(stats.audited||0)+'</b>审计</span>'+
    '<span><b>'+Number(stats.verified||0)+'</b>复核</span>'+
    '<span><b>'+Number(stats.final_facts||0)+'</b>最终入库</span>'+
    '</div>';
  var extra=DAILY_FACT_STAT_LABELS.filter(function(pair){return Number(stats[pair[0]]||0)>0||pair[0]==='segments'});
  if(extra.length){
    html+='<details class="ds-detail" data-daily-detail="counts"><summary>全部计数<span>分段、审核与入库明细</span></summary><div class="ds-fact-tags"><span>全部计数</span>'+extra.map(function(pair){
      return '<i>'+esc(pair[1])+' '+dsNum(stats[pair[0]])+'</i>';
    }).join('')+'</div></details>';
  }
  var api=f.api_stats||{};
  html+='<section class="ds-api-summary"><h3>API 调用</h3><div class="ds-api-counts">'+
    '<div><span>总调用</span><strong>'+dsNum(api.http_calls)+'</strong></div>'+
    '<div><span>成功</span><strong>'+dsNum(api.http_ok)+'</strong></div>'+
    '<div class="'+(Number(api.http_failed)>0?'has-errors':'')+'"><span>失败</span><strong>'+dsNum(api.http_failed)+'</strong></div></div>'+
    '<p class="ds-api-provider">'+esc(provider||'尚未调用')+'</p></section>';
  html+='<details class="ds-detail" data-daily-detail="api"><summary>调用明细<span>用途、错误与最近记录</span></summary>'+dailyFactApiStatsHtml(f)+'</details>';
  html+='<div class="ds-run-summary"><div><span>已运行</span><b>'+esc(dsDuration(f.running_seconds))+'</b></div><div><span>最近进展</span><b>'+esc(dsText(f.last_checkpoint_at||f.updated_at))+'</b></div></div>';
  html+='<details class="ds-detail" data-daily-detail="diagnostics"><summary>运行诊断<span>重试、断点与版本</span></summary>';
  html+='<div class="ds-fact-meta">';
  html+='<div><span>阶段标识</span><b>'+esc(dailyFactStageLabel(f))+'</b></div>';
  html+='<div><span>来源快照</span><b>'+esc(dsText(f.source_sha_short))+(f.source_state?' · '+esc(f.source_state):'')+'</b></div>';
  html+='<div><span>当前 API</span><b>'+esc(provider||'尚未调用')+'</b></div>';
  // 「尝试 N 次」以前含义很模糊：它数的是租约切片（每片最多跑 5 分钟），
  // 跟 API 调用次数完全是两回事，所以这里写清楚，并把两个上限一起摊开。
  html+='<div><span>调度切片 / 用时</span><b>'+(attempt?('第 '+attempt+' 片（每片最多 5 分钟）'):'未开始')+' · '+esc(dsDuration(f.running_seconds))+'</b></div>';
  html+='<div><span>连续无进展</span><b>'+dsNum(f.stalled_slices)+' / '+dsNum(f.stalled_limit||12)+' 片</b></div>';
  html+='<div><span>连续重试</span><b>'+dsNum(f.retry_rounds)+' / '+dsNum(f.retry_limit||8)+' 次'+(f.next_retry_at?(' · 下次 '+esc(f.next_retry_at)):'')+'</b></div>';
  html+='<div><span>最近断点</span><b>'+esc(dsText(f.last_checkpoint_at||f.updated_at))+' · 第 '+dsNum(f.checkpoint_revision)+' 版</b></div>';
  html+='<div><span>创建于</span><b>'+esc(dsText(f.created_at))+'</b></div>';
  html+='<div><span>Generation</span><b>'+esc(dsText(f.base_generation_short))+' → '+esc(dsText(f.published_generation_short))+'</b></div>';
  html+='<div><span>Commit</span><b>'+esc(dsText(f.commit_sha_short))+'</b></div>';
  html+='<div><span>流水线</span><b>'+esc(dsText(f.pipeline_version))+' · '+esc(String(f.pipeline_fingerprint||'').slice(0,12)||'-')+'</b></div>';
  html+='</div>';
  html+='</details>';
  if(f.last_error)html+='<div class="ds-fact-error"><span>最近错误'+(f.last_error_code?'（'+esc(f.last_error_code)+'）':'')+'</span><b>'+esc(f.last_error)+(f.next_retry_at?' · 下次重试 '+esc(f.next_retry_at):'')+'</b></div>';
  html+='</section>';
  return html;
}
function dsText(value){var text=String(value===0?'0':(value||'')).trim();return text||'-'}
function dsDuration(seconds){
  var total=Math.max(0,Math.floor(Number(seconds||0)));
  if(!total)return '-';
  if(total<60)return total+' 秒';
  if(total<3600)return Math.floor(total/60)+' 分 '+(total%60)+' 秒';
  return Math.floor(total/3600)+' 小时 '+Math.floor((total%3600)/60)+' 分';
}
function retryDailyFact(targetDate,allFailed){
  var button=document.getElementById(allFailed?'daily-fact-retry-all':'daily-fact-retry');
  if(button){button.disabled=true;button.textContent='正在恢复';}
  panelDataFetch(DAILY_FACT_RETRY_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target_date:targetDate||'',all_failed:allFailed===true})},{label:'CK 网关面板 Key'})
    .then(function(r){return r.json().then(function(d){if(!r.ok||d.ok===false)throw new Error(d.error||('HTTP '+r.status));return d;});})
    .then(function(d){toast(d.reason==='disabled'?'请先开启每日 Fact':(allFailed?'补跑队列已保存，关闭页面也会继续':'已恢复'));loadDailyStatus(true);})
    .catch(function(e){if(button){button.disabled=false;button.textContent='重试';}alert('恢复失败：'+String(e&&e.message||e));});
}
function renderDailyStatus(d){
  var body=document.getElementById('daily-status-body');
  var sub=document.getElementById('status-sub');
  if(!body)return;
  d=d||{};
  var f=d.fact_daily||{};
  var expanded={};
  if(body.querySelectorAll)body.querySelectorAll('[data-daily-detail][open]').forEach(function(el){expanded[el.getAttribute('data-daily-detail')]=true});
  if(sub&&(typeof ckStatusTab==='undefined'||ckStatusTab==='fact'))sub.textContent='状态读取于 '+(d.now||'-')+(d.status_cache&&d.status_cache.stale?'（每日任务缓存）':'');
  var todayTs=Date.parse(String(d.today||'')+'T00:00:00+08:00');
  var library=d.fact_library||{},libraryReady=library.ready===true;
  var updated=String(library.updated_at||'');
  var updateDate=updated.slice(0,10);
  var updateTs=Date.parse(String(libraryReady?updateDate:(f.last_success_date||''))+'T00:00:00+08:00');
  var staleDays=isFinite(todayTs)&&isFinite(updateTs)?Math.floor((todayTs-updateTs)/86400000):0;
  var html='';
  if(libraryReady){
    html+='<section class="ds-library-status"><div class="ds-fact-head"><div><span>Fact 库</span><b>已发布</b></div></div>';
    html+='<div class="ds-overview"><div><span>实际库更新</span><b>'+esc(updated.replace('T',' ').replace(/\+08:00$/, ''))+'</b></div><div><span>库内事实</span><b>'+dsNum(library.facts_total)+' 条 · 有效 '+dsNum(library.active)+' 条</b></div></div>';
    var manual=library.manual_review||{};
    if(Number(manual.fact_count)>0)html+='<p>最近人工整理：'+esc(manual.reviewed_at||'-')+'，'+dsNum(manual.fact_count)+' 条 Fact 已入库。</p>';
    html+='</section>';
  }else if(d.fact_library){
    html+='<section class="ds-library-status"><div class="ds-fact-head"><div><span>Fact 库</span><b>等待载入</b></div></div><p>已发布资料尚未载入，暂时无法确认库的更新时间。</p></section>';
  }
  if(staleDays>2)html+='<div class="ds-stale-alert"><b>'+(libraryReady?'Fact 库已 '+staleDays+' 天没有更新':'每日自动提取已 '+staleDays+' 天没有成功')+'</b><span>'+(libraryReady?'实际库更新：'+esc(updateDate):'最近自动提取成功：'+esc(f.last_success_date||'-'))+'。下方保留每日任务的未完成记录。</span></div>';
  if(f.enabled===false)html+='<div class="ds-stale-alert"><b>每日 Fact 任务当前是关闭状态</b><span>自动提取已暂停；Fact 库仍可由人工整理更新，下方保留每日任务记录。</span></div>';
  html+='<div class="ds-overview"><div><span>自动提取处理日期</span><b>'+esc(f.target_date||d.yesterday||'-')+'</b></div><div><span>最近自动提取成功</span><b>'+esc(f.last_success_date||'尚无记录')+'</b></div></div>';
  var queue=f.retry_queue||{},failed=f.failed_dates||[],pending=queue.pending_dates||[];
  html+='<section class="ds-retry-queue"><div><b>补跑未完成的日期</b><p>按日期先后继续，只处理未完成部分。关闭页面后仍会继续。</p></div>';
  if(queue.status==='running')html+='<span role="status">正在补跑 '+esc(queue.active_date||pending[0]||'')+' · 剩余 '+pending.length+' 天</span>';
  else html+='<button class="btn btn-outline" id="daily-fact-retry-all" type="button" onclick="this.disabled=true;retryDailyFact(\'\',true)">一键补跑全部'+(failed.length?'（'+failed.length+' 天）':'')+'</button>';
  if((queue.failed_dates||[]).length)html+='<p>仍需处理：'+esc(queue.failed_dates.join('、'))+'。排除错误后可再次补跑。</p>';
  html+='</section>';
  html+=renderDailyFactStatus(f);
  html+='<details class="ds-detail ds-note" data-daily-detail="help"><summary>任务如何运行<span>触发时间与计数说明</span></summary><p>每日 Fact 任务读取前一天的原始聊天记录，由定时器自己触发：午夜后最多 5 分钟内创建任务。</p><p>「调度切片」是定时器接续任务的次数，和 API 调用次数不是一回事。详细次数、错误和记录可在「调用明细」展开查看。</p><p>今天是 '+esc(d.today||'-')+'。若 00:05 后仍未触发，可补跑对应日期，再查看运行诊断。</p></details>';
  body.innerHTML=html;
  if(body.querySelectorAll)body.querySelectorAll('[data-daily-detail]').forEach(function(el){el.open=!!expanded[el.getAttribute('data-daily-detail')]});
}
function startDailyStatusRealtime(){
  stopDailyStatusRealtime();
  dailyStatusTimer=setInterval(function(){if(currentPanelTab==='status'&&(typeof ckStatusTab==='undefined'||ckStatusTab==='fact'))loadDailyStatus(false)},60000);
}
function stopDailyStatusRealtime(){
  if(dailyStatusTimer){clearInterval(dailyStatusTimer);dailyStatusTimer=null}
}

/* ===== 网关配置读写助手（供 API 配置页使用） ===== */
var KEY_CONFIG_URL=GRAPH_API_BASE+'/config';
function keyCfgFetch(init,opts){
  opts=opts||{};
  chatSyncPanelKeyToApiStorage();
  return panelDataFetch(KEY_CONFIG_URL+'?_t='+Date.now(),init,{label:'CK 网关面板 Key'});
}

function wait(ms){return new Promise(function(resolve){setTimeout(resolve,ms)})}
function errText(err){
  var msg=err&&err.message?err.message:String(err||'');
  msg=msg.replace(/\s+/g,' ').trim();
  return msg?('：'+msg.slice(0,90)):'';
}
var toastAutoHideTimer=null;
var toastAutoHideDuration=0;
var toastHoverPauses=false;
function toastClearAutoHide(){
  if(toastAutoHideTimer!==null){clearTimeout(toastAutoHideTimer);toastAutoHideTimer=null}
}
function toastIsInteracting(){
  var t=document.getElementById('toast');
  if(!t)return false;
  try{if(typeof t.matches==='function'&&t.matches(':hover'))return true}catch(e){}
  return !!(document.activeElement&&typeof t.contains==='function'&&t.contains(document.activeElement));
}
function closeToast(){
  toastClearAutoHide();toastHoverPauses=false;toastAutoHideDuration=0;
  var t=document.getElementById('toast');
  if(!t)return;
  var copyButton=t.querySelector('.toast-copy');
  if(copyButton){copyButton.__ckCopyToken=Number(copyButton.__ckCopyToken||0)+1;copyButton.__ckCopyBusy=false}
  t.className='toast';
  t.setAttribute('role','status');
  t.setAttribute('aria-live','polite');
  t.setAttribute('aria-hidden','true');
}
function toastScheduleAutoHide(){
  toastClearAutoHide();
  if(toastAutoHideDuration<=0||(toastHoverPauses&&toastIsInteracting()))return;
  toastAutoHideTimer=setTimeout(closeToast,toastAutoHideDuration);
}
function toastPauseAutoHide(){
  if(toastHoverPauses)toastClearAutoHide();
}
function toastResumeAutoHide(){
  var t=document.getElementById('toast');
  if(toastHoverPauses&&t&&t.classList.contains('show')&&!toastIsInteracting())toastScheduleAutoHide();
}
function ckFallbackCopyText(text){
  return new Promise(function(resolve){
    var ta=null;
    try{
      ta=document.createElement('textarea');
      ta.value=String(text==null?'':text);
      ta.setAttribute('readonly','');
      ta.style.position='fixed';
      ta.style.left='-9999px';
      ta.style.top='0';
      ta.style.opacity='0';
      document.body.appendChild(ta);
      ta.select();
      resolve(document.execCommand('copy')!==false);
    }catch(e){resolve(false)}
    finally{if(ta&&ta.parentNode)ta.parentNode.removeChild(ta)}
  });
}
function ckCopyText(text){
  var value=String(text==null?'':text);
  if(navigator.clipboard&&navigator.clipboard.writeText){
    return navigator.clipboard.writeText(value).then(function(){return true},function(){return ckFallbackCopyText(value)});
  }
  return ckFallbackCopyText(value);
}
function toastCopyMessage(button){
  var t=document.getElementById('toast');
  var message=t&&t.querySelector('.toast-message');
  var value=String((message&&message.textContent)||'');
  if(!button||!t||!t.classList.contains('toast-error')||!value||button.__ckCopyBusy)return;
  var copyToken=Number(button.__ckCopyToken||0)+1;
  button.__ckCopyToken=copyToken;
  button.__ckCopyBusy=true;
  toastPauseAutoHide();
  ckCopyText(value).then(function(copied){
    if(!document.contains(button)||button.__ckCopyToken!==copyToken)return;
    button.textContent=copied?'已复制':'复制失败';
    button.classList.toggle('copied',copied);
    setTimeout(function(){
      if(!document.contains(button)||button.__ckCopyToken!==copyToken)return;
      button.textContent='一键复制';
      button.classList.remove('copied');
      button.__ckCopyBusy=false;
      try{button.blur()}catch(e){}
      toastResumeAutoHide();
    },1200);
  });
}
function toast(msg,duration,opts){
  opts=opts||{};
  var t=document.getElementById('toast');
  if(!t)return;
  var message=t.querySelector('.toast-message');
  if(!message){message=document.createElement('div');message.className='toast-message';t.insertBefore(message,t.firstChild)}
  var isError=opts.type==='error';
  var copyButton=t.querySelector('.toast-copy');
  var requestedDuration=Number(duration);
  message.textContent=String(msg==null?'':msg);
  if(copyButton){copyButton.__ckCopyToken=Number(copyButton.__ckCopyToken||0)+1;copyButton.textContent='一键复制';copyButton.classList.remove('copied');copyButton.__ckCopyBusy=false}
  toastAutoHideDuration=requestedDuration>0?requestedDuration:(isError?5000:2000);
  toastHoverPauses=!!opts.pauseOnHover;
  t.className='toast show'+(isError?' toast-error':'')+(opts.closable?' toast-closable':'');
  t.setAttribute('role',isError?'alert':'status');
  t.setAttribute('aria-live',isError?'assertive':'polite');
  t.setAttribute('aria-hidden','false');
  toastScheduleAutoHide();
}
function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
function escAttr(s){return esc(s).replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
var CHAT_CONFIG_KEY='ckChatConfigV2';
var CHAT_CACHE_STRATEGY_KEY='ckChatCacheStrategyV1';
var CHAT_MESSAGES_KEY='ckChatSessionsV2';
var CHAT_FOLDERS_KEY='ckChatFoldersV1';
var CHAT_DEBUG_KEY='ckChatDebugV1';
var CHAT_DEBUG_TTL=24*60*60*1000;
var CHAT_CACHE_TTL=5*60*1000;
var CHAT_MAX_SESSIONS=40;
var CHAT_MAX_VISIBLE_MESSAGES=0;
var CHAT_MAX_TRANSPORT_MESSAGES=0;
var CHAT_LOCAL_SUMMARY_VISIBLE_MESSAGES=40;
var CHAT_LOCAL_SUMMARY_TRANSPORT_MESSAGES=20;
var CHAT_AUTO_TRIM_DEFAULT_KEEP_ROUNDS=200;
var CHAT_AUTO_TRIM_DEFAULT_ROUND_LIMIT=1000;
var CHAT_AUTO_TRIM_IDLE_MS=60*60*1000;
// 自动清理召回与图片。默认关；开启后可按缓存过期 5min / 1h 触发，
// 同时保留旧版按轮数配置的兼容入口。它只摘掉图片和召回块，不删除轮次。
var CHAT_AUTO_CLEAN_DEFAULT_ROUNDS=100;
var CHAT_AUTO_CLEAN_MIN_ROUNDS=5;
var CHAT_AUTO_CLEAN_MAX_ROUNDS=5000;
// 截断总结：每日段及跨日期段，按用户设置的自然日范围保留。
var CHAT_DAILY_DIGEST_TIMEOUT_MS=450000;
// The API deadline aborts the entire preparation. There is no shorter send deadline.
var chatTrimTransaction=null;
var CHAT_NEW_SESSION_DIGEST_SOURCE_TITLE='小克';
var CHAT_SCROLL_JUMP_VISIBLE_MS=1500;
var CHAT_SCROLL_JUMP_INTENT_MS=1200;
var CHAT_IMAGE_MAX_COUNT=4;
var CHAT_IMAGE_MAX_SOURCE_BYTES=12*1024*1024;
var CHAT_IMAGE_MAX_DATA_URL_CHARS=5*1024*1024;
var CHAT_IMAGE_MAX_DIMENSION=2048;
var CHAT_IMAGE_JPEG_QUALITY=.86;
var CHAT_FILE_WARNING_BYTES=100*1024;
var CHAT_INDEXEDDB_NAME='ckPanelChatStoreV1';
var CHAT_INDEXEDDB_VERSION=1;
var CHAT_INDEXEDDB_SESSION_STORE='sessions';
var CHAT_HISTORY_TOOLS=window.CKChatHistory||null;
var CHAT_CACHE_NOTICE_TEXT='已超过5min，下一次会重新创建缓存';
var CHAT_BOTTOM_THRESHOLD=100;
var chatMessagesFollowPaused=false;
var chatMessagesScrollEpoch=0;
var CHAT_ASSISTANT_REVEAL_MIN_DELAY=800;
var CHAT_ASSISTANT_REVEAL_MAX_DELAY=1200;
var CHAT_AUTO_WHOLE_REPLY_CHARS=150;
var CHAT_AUTO_WHOLE_REPLY_LINES=10;
var CHAT_REQUEST_RETRY_DELAYS=[500,1200,2000];
var CHAT_PLATFORM_EXIT_ERROR='Process exited unexpectedly before completing request';
var chatInitialized=false;
var chatSending=false;
var chatMessages=[];
var chatAbort=null;
var chatActiveRequest=null;
var chatRequestSeq=0;
var chatRecoverInFlightBusy=false;
var chatDeferredSaveHandle=0;
var chatDeferredSaveUsesIdle=false;
var chatSessions=[];
var chatFolders=[];
var chatSessionSearch='';
var chatActiveSessionId='';
var chatAttachmentSessionEpoch=0;
var chatDebugRecords=[];
var chatCacheTimer=null;
var chatScrollJumpTimer=null;
var chatScrollJumpManualUntil=0;
var chatScrollJumpPointerActive=false;
var chatScrollJumpPointerX=0;
var chatScrollJumpPointerY=0;
var chatPollingLiveState=null;
var chatWorldbookActiveId='';
var chatEditingIndex=-1;
var chatEditingDraftText='';
var chatEditingImages=[];
var chatDb=null;
var chatDbOpenPromise=null;
var chatSessionsLoadPromise=null;
var chatSessionsLoadedFromIndexedDb=false;
var chatSessionsReady=false;
var chatPendingIdbSave=false;
var chatStorageDegradedWarned=false;
var chatIndexedDbFailed=false;
var chatDeletedSessionIds={};
var chatInputFocused=false;
var chatLastInputAt=0;
var chatLastBlurAt=0;
var chatLastPointerOutsideInputAt=0;
var chatViewportRaf=0;
var chatLastLayoutHeight=0;
var chatFreshMessageKeys=new Set();
var chatStaggeredMessageKeys=new Set();
var chatMessageRenderMemo=new WeakMap();
var chatAssistantRevealQueue=null;
var chatPendingMessageSeq=0;
var chatPendingGesture={row:null,message:null,startX:0,startY:0,dx:0,pointerId:null,pressTimer:0,moved:false,longPressed:false};
var chatPendingSuppressClickUntil=0;
var chatNewMessageHintVisible=false;
var chatDraftImages=[];
var chatImageSeq=0;
var chatImageEncodingCount=0;
var chatDraftFiles=[];
var chatFileSeq=0;
var chatFileReadingCount=0;
var chatDebugScrollRaf=0;
var chatDebugScrollTimer=0;
function chatSessionId(){
  return 'ck-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
}
function chatCleanEndpoint(cfg){
  var base=((cfg&&cfg.gatewayUrl)||GRAPH_API_BASE).trim().replace(/\/+$/,'');
  return base+'/ck/clean-history';
}
function chatShowCleanHistoryConfirm(){
  // 原来这里挂着一个自己的 .confirm-bg 弹窗（和已删除的记忆分类页共用那套样式）。
  // 现在统一走面板共用的 ckConfirmDialog，样式和其他确认框一致。
  return ckConfirmDialog('将清理历史消息中的图片和召回内容。',{title:'清理历史',confirmText:'确认',danger:true});
}
function chatCleanHistoryVisibleCounts(){
  var stats={images:0,recalls:0};
  (chatMessages||[]).forEach(function(m){
    if(!m||typeof m!=='object')return;
    stats.images+=chatMessageImages(m).length;
    (Array.isArray(m.versions)?m.versions:[]).forEach(function(v){
      stats.images+=chatNormalizeImageList(v&&v.images).length;
    });
    if(m.recall)stats.recalls++;
  });
  return stats;
}
function chatStripLocalHistoryMediaAndRecall(targetMessages){
  var stats={images:0,recalls:0,changed:false};
  (targetMessages||chatMessages||[]).forEach(function(m){
    if(!m||typeof m!=='object')return;
    var images=chatMessageImages(m);
    if(images.length){
      stats.images+=images.length;
      delete m.images;
      stats.changed=true;
    }
    if(Array.isArray(m.versions)){
      m.versions=m.versions.map(function(v){
        v=chatNormalizeMessageVersion(v);
        var count=chatNormalizeImageList(v.images).length;
        if(count){
          stats.images+=count;
          v.images=[];
          stats.changed=true;
        }
        return v;
      }).filter(chatMessageVersionHasContent);
      if(!m.versions.length)delete m.versions;
    }
    if(m.recall){
      stats.recalls++;
      delete m.recall;
      stats.changed=true;
    }
  });
  return stats;
}
// 清理历史里的图片和召回块。手动清理（➕ 里那个按钮）和按轮自动清理共用这一份：
// 网关侧是同一个幂等接口，本地剥离也必须走同一套规则，否则两条路会各清一半。
// 返回 {ok, images, recalls, error}，通知与确认交给调用方，核心只管清。
async function chatCleanHistoryCore(cfg){
  cfg=cfg||chatLoadConfig();
  var panelKey=String(cfg.panelKey||'').trim();
  if(!panelKey)return {ok:false,error:'未配置面板 Key'};
  var currentSession=chatCurrentSession();
  if(!currentSession)return {ok:false,error:'没有可清理的会话'};
  var cleanSessionId=currentSession.id;
  var transport=chatLimitArray(currentSession.transportMessages||[],CHAT_MAX_TRANSPORT_MESSAGES);
  var windowMessages=chatWindowContextMessages();
  var visibleCounts=chatCleanHistoryVisibleCounts();
  try{
    var resp=await fetch(chatCleanEndpoint(cfg),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        key:panelKey,
        session_id:cfg.sessionId||chatSessionId(),
        model:cfg.model,
        api_base:cfg.apiBase,
        upstream_key:cfg.upstreamKey,
        recall:cfg.recall!==false,
        recall_mode:chatNormalizeRecallMode(cfg.recallMode),
        fact_recall_mode:chatNormalizeFactRecallMode(cfg.factRecallMode),
        RECALL_MODE:chatNormalizeFactRecallMode(cfg.factRecallMode),
        recall_recent_rounds:chatNormalizeRecallRecentRounds(cfg.recallRecentRounds),
        transport_updated_at:currentSession.transportUpdated||0,
        transport_messages:transport,
        window_messages:windowMessages,
        chat_polling_enabled:chatPollingEnabledForConfig(cfg),
        visible_counts:visibleCounts
      })
    });
    if(!resp.ok)return {ok:false,error:'HTTP '+resp.status};
    var data=await resp.json();
    var targetSession=chatSessions.find(function(x){return x.id===cleanSessionId})||currentSession;
    var stillActive=(chatActiveSessionId===cleanSessionId);
    if(Array.isArray(data.transport_messages)){
      targetSession.transportMessages=chatLimitArray(data.transport_messages,CHAT_MAX_TRANSPORT_MESSAGES);
      targetSession.transportUpdated=Date.now();
    }else{
      targetSession.transportMessages=[];
      targetSession.transportUpdated=0;
    }
    var stripTarget=stillActive?chatMessages:(targetSession.messages||[]);
    var localStats=chatStripLocalHistoryMediaAndRecall(stripTarget);
    targetSession.latestRecall=null;
    if(stillActive)chatRenderSessionRecall();
    if(stillActive)targetSession.messages=chatMessages;
    targetSession.updated=Date.now();
    chatSaveSessions();
    chatRenderSessions();
    if(stillActive)chatRenderMessages();
    return {
      ok:true,
      sessionId:cleanSessionId,
      images:Math.max(Number(data.images_removed||0)||0,localStats.images||0,visibleCounts.images||0),
      recalls:Math.max(Number(data.recalls_removed||0)||0,localStats.recalls||0,visibleCounts.recalls||0)
    };
  }catch(err){
    return {ok:false,error:String((err&&err.message)||err)};
  }
}
async function chatCleanHistory(){
  if(chatSending){
    toast('正在请求中，先停止或等完成');
    return;
  }
  if(!await chatShowCleanHistoryConfirm())return;
  var cfg=chatLoadConfig();
  var result=await chatCleanHistoryCore(cfg);
  if(!result.ok){
    toast('清理失败：'+result.error);
    return;
  }
  // 手动清理也把按轮计数对齐到当前轮：刚清完不该再马上被自动清一次。
  chatAutoCleanMarkDone(result.sessionId);
  if(result.images===0&&result.recalls===0){
    toast('没有可清理的内容',3000);
  }else{
    toast('已清理 '+result.images+' 张图片 / '+result.recalls+' 条召回',3000);
  }
  chatRenderAutoCleanState(cfg);
  chatTogglePlus(false);
}
function chatWorldbookId(){
  return 'wb-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
}
var CHAT_GATEWAY_FORBIDDEN_BODY_FIELDS=['history','messages','outboundHistory','clientHistory','conversation','conversationHistory'];
function chatLockGatewayBody(body){
  body=body&&typeof body==='object'?body:{};
  var receiptSession=typeof chatCurrentSession==='function'&&chatCurrentSession(),receipt=receiptSession&&receiptSession.digestServerTrim;
  if(receipt&&body.session_id===receiptSession.id&&receipt.scope===chatNightlyScope(chatLoadConfig()))body.server_trim_id=receipt.id;
  var removed=[];
  CHAT_GATEWAY_FORBIDDEN_BODY_FIELDS.forEach(function(key){
    if(Object.prototype.hasOwnProperty.call(body,key)){
      delete body[key];
      removed.push(key);
    }
  });
  if(removed.length&&window.console&&console.warn){
    console.warn('[CK cache lock] removed forbidden /ck/chat fields:',removed.join(','));
  }
  return body;
}
function chatNormalizeWorldbooks(list){
  return (Array.isArray(list)?list:[]).filter(function(w){return w&&typeof w==='object'}).map(function(w){
    return {
      id:String(w.id||chatWorldbookId()),
      name:String(w.name||'未命名世界书').slice(0,40),
      enabled:w.enabled!==false,
      priority:Math.max(0,Math.min(999,Number(w.priority==null?100:w.priority)||0)),
      content:String(w.content||'')
    };
  });
}
function chatDefaultThinkingPrompt(){return '';}
function chatThinkingPromptValue(cfg){
  cfg=cfg||{};
  var value=String(cfg.thinkingPrompt!=null?cfg.thinkingPrompt:(cfg.fakeThinkingPrompt||''));
  // 清除旧版本自动填入且未改动的默认文案；用户自己修改的内容保留。
  var hash=2166136261;
  for(var i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619)>>>0;
  return hash===3539863299?'':value;
}
function chatActiveThinkingPrompt(cfg){return cfg&&cfg.thinkingPromptEnabled===false?'':chatThinkingPromptValue(cfg);}

function chatDefaultCostPricing(){
  return {
    mode:'auto',
    currency:'¥',
    inputPerMTokens:5,
    outputPerMTokens:25,
    cacheReadPerMTokens:.5,
    cacheCreate5mPerMTokens:6.25,
    cacheCreate1hPerMTokens:10,
    cacheCreateLegacyPerMTokens:6.25,
    ttlCreatePricingConfigured:true,
    multiplier:.2
  };
}
function chatNormalizeCostMode(value){
  var mode=String(value||'').trim().toLowerCase().replace(/[-\s]+/g,'_');
  if(mode==='manual'||mode==='panel'||mode==='local'||mode==='panel_price')return 'manual';
  if(mode==='upstream'||mode==='authoritative'||mode==='actual'||mode==='real')return 'upstream';
  return 'auto';
}
function chatCostModeLabel(mode){
  mode=chatNormalizeCostMode(mode);
  if(mode==='manual')return '按当前面板单价计算';
  if(mode==='upstream')return '只用上游实际价格';
  return '上游优先，无价格时按当前单价';
}
function chatRenderCostPricingModeHint(mode){
  var el=document.getElementById('chat-cost-mode-hint');
  if(!el)return;
  mode=chatNormalizeCostMode(mode!==undefined?mode:chatFieldValue('chat-cost-mode','auto'));
  if(mode==='manual'){
    el.textContent='本模式对所有中转站/模型都按下方输入、输出、缓存读取、缓存创建单价计算；必须有 token 用量才会计算。';
  }else if(mode==='upstream'){
    el.textContent='本模式只显示上游明确返回的总价；只有 token 没有价格时显示“未知”。';
  }else{
    el.textContent='本模式优先采用上游明确总价；上游只返回 token 时，按下方当前计价标准计算并标注“按面板单价”。';
  }
  var pricing=chatCurrentCostPricing();
  if(pricing.ttlCreatePricingConfigured===false){
    el.textContent+=' 检测到旧版单一缓存创建价，5m/1h 暂沿用旧价；请核对两档价格后保存。';
  }
}
function chatNumberOrDefault(value,fallback){
  var n=Number(value);
  return isFinite(n)?n:fallback;
}
function chatPositiveIntOrDefault(value,fallback){
  var n=Math.floor(Number(value));
  return isFinite(n)&&n>0?n:fallback;
}
function chatNormalizeCostPricing(raw){
  raw=(raw&&typeof raw==='object')?raw:{};
  var d=chatDefaultCostPricing();
  var hasOwn=function(key){return Object.prototype.hasOwnProperty.call(raw,key)&&raw[key]!==null&&raw[key]!==''};
  var has5m=hasOwn('cacheCreate5mPerMTokens')||hasOwn('cacheCreate5m');
  var has1h=hasOwn('cacheCreate1hPerMTokens')||hasOwn('cacheCreate1h');
  var hasLegacy=hasOwn('cacheCreatePerMTokens')||hasOwn('cacheCreate')||hasOwn('cacheCreateLegacyPerMTokens');
  var legacyValue=raw.cacheCreateLegacyPerMTokens!==undefined?raw.cacheCreateLegacyPerMTokens:(raw.cacheCreatePerMTokens!==undefined?raw.cacheCreatePerMTokens:raw.cacheCreate);
  var legacyPrice=Math.max(0,chatNumberOrDefault(legacyValue,d.cacheCreateLegacyPerMTokens));
  return {
    mode:chatNormalizeCostMode(raw.mode!==undefined?raw.mode:(raw.billingMode!==undefined?raw.billingMode:raw.pricingMode)),
    currency:String(raw.currency||d.currency||'¥').trim()||'¥',
    inputPerMTokens:Math.max(0,chatNumberOrDefault(raw.inputPerMTokens!==undefined?raw.inputPerMTokens:raw.input,d.inputPerMTokens)),
    outputPerMTokens:Math.max(0,chatNumberOrDefault(raw.outputPerMTokens!==undefined?raw.outputPerMTokens:raw.output,d.outputPerMTokens)),
    cacheReadPerMTokens:Math.max(0,chatNumberOrDefault(raw.cacheReadPerMTokens!==undefined?raw.cacheReadPerMTokens:raw.cacheRead,d.cacheReadPerMTokens)),
    cacheCreate5mPerMTokens:Math.max(0,chatNumberOrDefault(
      raw.cacheCreate5mPerMTokens!==undefined?raw.cacheCreate5mPerMTokens:raw.cacheCreate5m,
      hasLegacy?legacyPrice:d.cacheCreate5mPerMTokens
    )),
    cacheCreate1hPerMTokens:Math.max(0,chatNumberOrDefault(
      raw.cacheCreate1hPerMTokens!==undefined?raw.cacheCreate1hPerMTokens:raw.cacheCreate1h,
      hasLegacy?legacyPrice:d.cacheCreate1hPerMTokens
    )),
    cacheCreateLegacyPerMTokens:legacyPrice,
    ttlCreatePricingConfigured:hasLegacy?(has5m&&has1h):true,
    multiplier:Math.max(0,chatNumberOrDefault(raw.multiplier,d.multiplier))
  };
}
/* ---- 默认价格（可维护多条，按模型名匹配）---- */
// 供应商库里没给某条 API 维护价格时用这里。规则：模型名里包含哪一条的关键字就用哪一条，
// 从上往下第一条命中的算数；关键字留空的那条是兜底（放哪都兜，不必排最后）。
// 每条的形状故意和供应商身上那份价格完全一致，好让 chatApiPricingToCostPricing 直接吃。
var CHAT_COST_DEFAULT_FIELDS=[
  ['input','输入 / 1M'],
  ['output','输出 / 1M'],
  ['cache_create','缓存创建 / 1M'],
  ['cache_read','缓存命中 / 1M'],
  ['multiplier','倍率']
];
var CHAT_COST_DEFAULT_MAX_ROWS=20;
var chatCostDefaultsDraft=null;
var chatCostDefaultsSelectedIndex=0;
function chatNormalizeCostDefaultEntry(raw){
  raw=(raw&&typeof raw==='object')?raw:{};
  var d=chatDefaultCostPricing();
  var num=function(value,fallback){
    var n=Number(value);
    return (isFinite(n)&&n>=0)?n:fallback;
  };
  var pick=function(a,b){return a!==undefined&&a!==null&&a!==''?a:b};
  return {
    model:String(pick(raw.model,pick(raw.model_keyword,raw.modelKeyword))||'').trim().slice(0,120),
    currency:String(raw.currency||d.currency||'¥').trim().slice(0,4)||'¥',
    input:num(pick(raw.input,raw.inputPerMTokens),d.inputPerMTokens),
    output:num(pick(raw.output,raw.outputPerMTokens),d.outputPerMTokens),
    cache_create:num(pick(raw.cache_create,raw.cacheCreate),d.cacheCreate5mPerMTokens),
    cache_read:num(pick(raw.cache_read,raw.cacheRead),d.cacheReadPerMTokens),
    multiplier:num(raw.multiplier,d.multiplier)
  };
}
function chatNormalizeCostDefaults(raw){
  if(!Array.isArray(raw))return [];
  return raw.slice(0,CHAT_COST_DEFAULT_MAX_ROWS).map(function(item){
    return chatNormalizeCostDefaultEntry(item);
  });
}
function chatCostDefaults(){return chatDisplayToggles().costDefaults}
function chatCostDefaultMatch(list,model){
  list=Array.isArray(list)?list:[];
  var text=String(model||'').trim().toLowerCase();
  var fallback=null;
  for(var i=0;i<list.length;i++){
    var key=String((list[i]&&list[i].model)||'').trim().toLowerCase();
    if(!key){if(!fallback)fallback=list[i];continue}
    if(text&&text.indexOf(key)>=0)return list[i];
  }
  return fallback;
}
function chatCostDefaultForUsage(usage){
  var obj=chatUsagePayload(usage);
  var model=String(
    (obj&&(obj.model||obj.model_name||obj.modelName))||
    (usage&&usage.model)||''
  ).trim();
  return chatCostDefaultMatch(chatCostDefaults(),model);
}
function chatNormalizeAutoTrimConfig(raw){
  raw=(raw&&typeof raw==='object')?raw:{};
  var keep=chatPositiveIntOrDefault(
    raw.keep!==undefined?raw.keep:(raw.keepRounds!==undefined?raw.keepRounds:raw.retain),
    CHAT_AUTO_TRIM_DEFAULT_KEEP_ROUNDS
  );
  var roundLimit=chatPositiveIntOrDefault(
    raw.roundLimit!==undefined?raw.roundLimit:(raw.round_limit!==undefined?raw.round_limit:raw.maxRounds),
    CHAT_AUTO_TRIM_DEFAULT_ROUND_LIMIT
  );
  return {
    enabled:raw.enabled!==false,
    prefixSilent:raw.prefixSilent===true||raw.prefix_silent===true,
    keep:keep,
    minimum:chatPositiveIntOrDefault(raw.minimum,30),
    roundLimitEnabled:raw.roundLimitEnabled===true||raw.round_limit_enabled===true,
    roundLimit:Math.max(keep+1,roundLimit)
  };
}
function chatAutoTrimConfigFrom(cfg){
  cfg=cfg||{};
  if(cfg.windowTrimOverride===true&&cfg.windowTrimConfig){
    return chatNormalizeAutoTrimConfig(cfg.windowTrimConfig);
  }
  return chatNormalizeAutoTrimConfig({
    enabled:cfg.autoTrimEnabled,
    prefixSilent:cfg.autoTrimPrefixSilent===true,
    keep:cfg.autoTrimKeepRounds,
    minimum:cfg.autoTrimMinimumRounds,
    roundLimitEnabled:cfg.autoTrimRoundLimitEnabled===true,
    roundLimit:cfg.autoTrimRoundLimit
  });
}
function chatWindowTrimConfigFromSession(session){
  if(!session||session.trimOverrideEnabled!==true)return null;
  return chatNormalizeAutoTrimConfig(session.trimConfig);
}
function chatApplyWindowTrimToConfig(cfg){
  cfg=cfg||{};
  var session=chatSessionForRoute(cfg);
  var override=chatWindowTrimConfigFromSession(session);
  cfg.windowTrimOverride=!!override;
  cfg.windowTrimConfig=override;
  return cfg;
}
function chatRenderWindowTrimControls(cfg){
  cfg=cfg||chatLoadConfig();
  var override=cfg.windowTrimOverride===true;
  ['chat-window-trim-enabled','chat-window-trim-keep','chat-window-trim-round-limit-enabled','chat-window-trim-round-limit','chat-window-trim-prefix-silent'].forEach(function(id){
    var el=document.getElementById(id);
    if(el)el.disabled=!override;
  });
  var fields=document.getElementById('chat-window-trim-fields');
  if(fields){fields.hidden=!override;fields.disabled=!override}
  var hint=document.getElementById('chat-window-trim-hint');
  if(hint){
    var trim=chatAutoTrimConfigFrom(cfg);
    hint.textContent=override
      ?'当前窗口已启用独立截断：启用状态、保留轮数、轮数上限和静默通知均按下面设置执行。'
      :'当前窗口跟随默认截断；打开上面的开关后，下面的设置只对本窗口生效。当前有效保留 '+trim.keep+' 轮。';
  }
}
function chatSaveWindowTrimFromConfig(cfg){
  if(!cfg||cfg.windowTrimFormRead!==true)return;
  var session=chatSessionForRoute(cfg);
  if(!session)return;
  if(cfg.windowTrimOverride===true){
    session.trimOverrideEnabled=true;
    session.trimConfig=chatNormalizeAutoTrimConfig(cfg.windowTrimConfig);
  }else{
    delete session.trimOverrideEnabled;
    delete session.trimConfig;
  }
  session.updated=Date.now();
  chatSaveSessions();
}
// 按轮数自动清理召回与图片。轮数只做上下限约束，不跟保留轮数联动——它不删轮次，
// 和截断的"保留 N 轮"没有互相依赖的关系。
function chatNormalizeAutoCleanConfig(raw){
  raw=(raw&&typeof raw==='object')?raw:{};
  var mode=String(raw.mode!==undefined?raw.mode:(raw.trigger!==undefined?raw.trigger:raw.strategy)||'cache_5m').trim().toLowerCase().replace(/-/g,'_');
  if(mode==='5m'||mode==='5min'||mode==='cache5m'||mode==='cache_5min'||mode==='cache_expired_5m')mode='cache_5m';
  else if(mode==='1h'||mode==='60m'||mode==='60min'||mode==='cache1h'||mode==='cache_1hour'||mode==='cache_expired_1h')mode='cache_1h';
  else if(mode!=='cache_5m'&&mode!=='cache_1h'&&mode!=='rounds')mode='rounds';
  var rounds=chatPositiveIntOrDefault(
    raw.rounds!==undefined?raw.rounds:(raw.everyRounds!==undefined?raw.everyRounds:raw.every_rounds),
    CHAT_AUTO_CLEAN_DEFAULT_ROUNDS
  );
  return {
    enabled:raw.enabled===true||raw.enabled==='true',
    mode:mode,
    rounds:Math.max(CHAT_AUTO_CLEAN_MIN_ROUNDS,Math.min(CHAT_AUTO_CLEAN_MAX_ROUNDS,rounds))
  };
}
function chatAutoCleanConfigFrom(cfg){
  cfg=cfg||{};
  return chatNormalizeAutoCleanConfig({
    enabled:cfg.autoCleanEnabled===true,
    mode:cfg.autoCleanMode,
    rounds:cfg.autoCleanRounds
  });
}
function chatCurrentCostPricing(){
  try{
    var raw=JSON.parse(localStorage.getItem(CHAT_CONFIG_KEY)||'{}');
    return chatNormalizeCostPricing(raw.costPricing);
  }catch(e){
    return chatDefaultCostPricing();
  }
}
/* ---- 计费总闸 + 每条 API 自己的价格 ---- */
// 分工（2026-08-23 用户定的）：
//   设置页那个开关＝总闸。关掉聊天面板一律不显示价格，轮询页的"显示价格"也压不过它。
//   单价不再在这里填，改成在「聊天轮询」页给每条 API 各维护一份，谁答的就按谁的价算。
// 兜底很重要：没维护过的 API 用面板默认单价，否则改造完用户会以为价格功能坏了。
//
// 这两个开关每条消息渲染时都要问一次，所以必须缓存：ckChatConfigV2 里装着系统提示词
// 和全部世界书，几百条消息各 JSON.parse 一遍会把渲染拖死。写配置的唯一出口
// chatSaveConfigObject 负责作废这份缓存。召回记忆框开关和默认价格表同理，
// 一并挂在这一份缓存上，别再各自 JSON.parse 一遍。
var chatDisplayToggleCache=null;
function chatDisplayToggleInvalidate(){chatDisplayToggleCache=null}
function chatDisplayToggles(){
  if(chatDisplayToggleCache)return chatDisplayToggleCache;
  var out={billing:true,usage:false,recallBox:true,nativeThinkingVisible:true,costDefaults:[]};
  try{
    var raw=JSON.parse(localStorage.getItem(CHAT_CONFIG_KEY)||'{}');
    out.billing=raw.billingEnabled!==false;
    out.usage=raw.usageStatsEnabled===true;
    out.recallBox=raw.recallBoxVisible!==false;
    out.nativeThinkingVisible=raw.nativeThinkingVisible!==false;
    out.costDefaults=chatNormalizeCostDefaults(raw.costPricingDefaults);
  }catch(e){}
  chatDisplayToggleCache=out;
  return out;
}
function chatBillingEnabled(){return chatDisplayToggles().billing}
function chatUsageStatsEnabled(){return chatDisplayToggles().usage}
// 召回记忆框（助手消息上面那个可折叠的「召回记忆」块）默认显示，设置里可以关掉。
function chatShouldShowRecallBox(){return chatDisplayToggles().recallBox}
function chatShouldShowNativeThinking(){return chatDisplayToggles().nativeThinkingVisible}
// 轮询页存的是用户手填的那几个数；这里翻译成 chatUsageCost 认识的 costPricing 形状。
// 缓存创建只让用户填一个价（5m/1h 两档他不关心），两档都套同一个数。
function chatApiPricingToCostPricing(raw,base){
  base=base||chatDefaultCostPricing();
  raw=(raw&&typeof raw==='object')?raw:{};
  var num=function(value,fallback){
    var n=Number(value);
    return (isFinite(n)&&n>=0)?n:fallback;
  };
  var pick=function(a,b){return a!==undefined&&a!==null&&a!==''?a:b};
  var create=num(pick(raw.cache_create,raw.cacheCreate),base.cacheCreate5mPerMTokens);
  return {
    mode:base.mode,
    currency:String(raw.currency||base.currency||'¥').trim()||'¥',
    inputPerMTokens:num(pick(raw.input,raw.inputPerMTokens),base.inputPerMTokens),
    outputPerMTokens:num(pick(raw.output,raw.outputPerMTokens),base.outputPerMTokens),
    cacheReadPerMTokens:num(pick(raw.cache_read,raw.cacheRead),base.cacheReadPerMTokens),
    cacheCreate5mPerMTokens:create,
    cacheCreate1hPerMTokens:create,
    cacheCreateLegacyPerMTokens:create,
    ttlCreatePricingConfigured:true,
    multiplier:num(raw.multiplier,base.multiplier)
  };
}
function chatApiPricingKey(value){
  return String(value===undefined||value===null?'':value).trim().toLowerCase();
}
// 网关每轮都会把"真的谁答的"盖回 usage（provider_id + provider_name）；用它反查
// 这条 API 维护过的价格。ID 必须排在名字前面：同一个站点挂两条（不同号、不同倍率）
// 时显示名可能重复，甚至 chatUsageBillingProvider 还会退化成 URL，靠名字必然认错人，
// 算出来的钱就是另一条的倍率。
function chatApiPricingLookup(usage){
  var map=chatPollingView().pricing;
  if(!map||typeof map!=='object')return null;
  var obj=chatUsagePayload(usage);
  var candidates=[
    obj&&obj.provider_id,
    usage&&usage.provider_id,
    chatUsageBillingProvider(usage),
    obj&&obj.provider_name,
    usage&&usage.provider_name
  ];
  for(var i=0;i<candidates.length;i++){
    var key=chatApiPricingKey(candidates[i]);
    if(key&&map[key])return map[key];
  }
  return null;
}
function chatPricingForUsage(usage){
  var base=chatCurrentCostPricing();
  var entry=chatApiPricingLookup(usage);
  if(entry)return chatApiPricingToCostPricing(entry,base);
  // 这条 API 没在供应商库里维护价格：落到设置页维护的「默认价格」，按模型名匹配。
  var fallback=chatCostDefaultForUsage(usage);
  return fallback?chatApiPricingToCostPricing(fallback,base):base;
}
function chatReadCostPricing(saved){
  var base=chatNormalizeCostPricing(saved);
  return chatNormalizeCostPricing({
    mode:chatFieldValue('chat-cost-mode',base.mode),
    currency:chatFieldValue('chat-cost-currency',base.currency),
    inputPerMTokens:chatFieldValue('chat-cost-input-price',base.inputPerMTokens),
    outputPerMTokens:chatFieldValue('chat-cost-output-price',base.outputPerMTokens),
    cacheReadPerMTokens:chatFieldValue('chat-cost-cache-read-price',base.cacheReadPerMTokens),
    cacheCreate5mPerMTokens:chatFieldValue('chat-cost-cache-create-5m-price',base.cacheCreate5mPerMTokens),
    cacheCreate1hPerMTokens:chatFieldValue('chat-cost-cache-create-1h-price',base.cacheCreate1hPerMTokens),
    cacheCreateLegacyPerMTokens:base.cacheCreateLegacyPerMTokens,
    multiplier:chatFieldValue('chat-cost-multiplier',base.multiplier)
  });
}
function chatUsagePayload(usage){
  return usage&&usage.usage&&typeof usage.usage==='object'?usage.usage:(usage||{});
}
function chatObjectPathValue(obj,key){
  if(!key)return undefined;
  if(String(key).indexOf('.')<0)return obj[key];
  var parts=String(key).split('.');
  var cur=obj;
  for(var i=0;i<parts.length;i++){
    if(!cur||typeof cur!=='object')return undefined;
    cur=cur[parts[i]];
  }
  return cur;
}
function chatUsageValue(usage,key){
  var obj=chatUsagePayload(usage);
  var v=chatObjectPathValue(obj,key);
  if(v===undefined&&obj!==usage&&usage&&typeof usage==='object')v=chatObjectPathValue(usage,key);
  return v;
}
function chatUsageNumber(usage,key,fallbackKey){
  var keys=Array.isArray(key)?key.slice():[key];
  if(fallbackKey!==undefined)keys=keys.concat(Array.isArray(fallbackKey)?fallbackKey:[fallbackKey]);
  for(var i=0;i<keys.length;i++){
    var v=chatUsageValue(usage,keys[i]);
    if(v===undefined||v===null||v==='')continue;
    var n=Number(v);
    if((Number.isFinite?Number.isFinite(n):isFinite(n))){
      if(n>0)return n;
    }
  }
  return 0;
}
function chatUsageInputTotal(usage){
  var obj=chatUsagePayload(usage);
  var explicit=chatUsageNumber(usage,['input_tokens_total','prompt_tokens_total','inputTokensTotal','promptTokensTotal']);
  if(explicit>0)return explicit;
  var input=chatUsageNumber(usage,['input_tokens','prompt_tokens','inputTokens','promptTokens']);
  var read=chatUsageCacheRead(usage);
  var create=chatUsageCacheCreate(usage);
  var format=String(obj.upstream_format||obj.upstreamFormat||'').toLowerCase();
  var looksOpenAi=format==='openai'||Object.prototype.hasOwnProperty.call(obj,'prompt_tokens')||Object.prototype.hasOwnProperty.call(obj,'prompt_tokens_details');
  if(looksOpenAi){
    var promptTotal=chatUsageNumber(usage,['prompt_tokens','promptTokens']);
    if(promptTotal>0)return promptTotal;
  }
  return input+read+create;
}
function chatUsageInputBillable(usage){
  var obj=chatUsagePayload(usage);
  var explicit=chatUsageNumber(usage,['input_tokens_uncached','billable_input_tokens','uncached_input_tokens','inputTokensUncached','billableInputTokens']);
  if(explicit>0)return explicit;
  var input=chatUsageNumber(usage,['input_tokens','prompt_tokens','inputTokens','promptTokens']);
  var total=chatUsageInputTotal(usage);
  var format=String(obj.upstream_format||obj.upstreamFormat||'').toLowerCase();
  var looksOpenAi=format==='openai'||Object.prototype.hasOwnProperty.call(obj,'prompt_tokens')||Object.prototype.hasOwnProperty.call(obj,'prompt_tokens_details');
  // 旧网关/旧上游没有 input_tokens_uncached 时，OpenAI 的 prompt_tokens 是总量；
  // Anthropic 的 input_tokens 已经是未命中部分，不能重复扣缓存。
  if(looksOpenAi&&total>0)return Math.max(0,total-chatUsageCacheRead(usage)-chatUsageCacheCreate(usage));
  return input;
}
function chatUsageContextInput(done){
  // 上下文大小只认最后一次上游请求的输入总量；done.usage 是多轮工具调用的累加值，
  // 轮次多于一次又没有 last_usage 时宁可不报。
  if(!done||typeof done!=='object')return 0;
  var last=chatUsageInputTotal(done.last_usage||{});
  if(last>0)return last;
  var receipt=chatUsageNumber(done.usage||{},'context_input_tokens');
  if(receipt>0)return receipt;
  return Number(done.upstream_rounds)===1?chatUsageInputTotal(done.usage||{}):0;
}
function chatUsageFlag(usage,key){
  var keys=Array.isArray(key)?key:[key];
  for(var i=0;i<keys.length;i++){
    var v=chatUsageValue(usage,keys[i]);
    if(v===true)return true;
    if(typeof v==='string'){
      var s=v.trim().toLowerCase();
      if(s==='true'||s==='1'||s==='yes'||s==='hit'||s==='cache_hit')return true;
    }
    if(Number(v)>0)return true;
  }
  return false;
}
function chatCostAmountText(value,currency){
  var n=Number(value)||0;
  var digits=n>=1?4:(n>=.01?5:6);
  return currency?String(currency)+n.toFixed(digits):n.toFixed(digits)+'（币种未知）';
}
function chatUsageBillingObject(usage){
  var obj=chatUsagePayload(usage);
  if(obj&&obj.billing&&typeof obj.billing==='object')return obj.billing;
  if(usage&&usage.billing&&typeof usage.billing==='object')return usage.billing;
  return null;
}
function chatUsageBillingAmount(value){
  if(value===undefined||value===null||value==='')return null;
  var n=Number(value);
  if(Number.isFinite?Number.isFinite(n):isFinite(n))return n>=0?n:null;
  var text=String(value).trim();
  var m=text.match(/(?:[$¥€£]\s*)?([0-9][0-9,]*(?:\.[0-9]+)?)/);
  if(!m)return null;
  n=Number(String(m[1]).replace(/,/g,''));
  return (Number.isFinite?Number.isFinite(n):isFinite(n))&&n>=0?n:null;
}
function chatUsageBillingProvider(usage){
  var obj=chatUsagePayload(usage);
  var b=chatUsageBillingObject(usage)||{};
  return String(b.provider_name||b.providerName||obj.provider_name||obj.providerName||obj.backend_name||obj.backendName||obj.provider_url||obj.api_base||'').trim();
}
function chatEnrichUsageRoute(usage,cfg){
  usage=usage&&typeof usage==='object'?usage:{};
  var obj=chatUsagePayload(usage);
  cfg=cfg||{};
  if(!obj.provider_name&&!obj.providerName)obj.provider_name=cfg.mainRouteProvider||'';
  if(!obj.provider_id&&!obj.providerId)obj.provider_id=cfg.mainRouteProviderId||'';
  if(!obj.provider_url&&!obj.api_base)obj.provider_url=cfg.apiBase||'';
  if(!obj.model)obj.model=cfg.model||'';
  if(cfg.chatApiSource==='claude_subscription'){obj.execution_backend='claude_code_subscription';obj.provider_id='claude-subscription';obj.billing_status='subscription';}
  if(!obj.upstream_format&&cfg.apiBase){
    var base=String(cfg.apiBase||'').toLowerCase();
    obj.upstream_format=(base.indexOf('nowcoding.ai')>=0||/\/messages\/?$/.test(base))?'anthropic':'openai';
  }
  if(!obj.usage_status)obj.usage_status=chatUsageHasTokenFields(obj)?'available':'unknown';
  return usage;
}
function chatUsageBillingCurrency(usage){
  var obj=chatUsagePayload(usage);
  var b=chatUsageBillingObject(usage)||{};
  var value=b.currency||b.currency_code||b.currencyCode||obj.currency||obj.currency_code||obj.currencyCode||'';
  var text=String(value||'').trim();
  if(text)return text.toUpperCase()==='CNY'?'¥':(text.toUpperCase()==='USD'?'$':text);
  var raw=JSON.stringify(b||{});
  if(raw.indexOf('¥')>=0||/cny|rmb/i.test(raw))return '¥';
  if(raw.indexOf('$')>=0||/usd/i.test(raw))return '$';
  return '';
}
function chatUsageBillingStatus(usage){
  var b=chatUsageBillingObject(usage);
  if(!b)return '';
  var status=String(b.status||b.state||'').trim().toLowerCase();
  if(status==='known'||status==='authoritative'||status==='exact'||status==='confirmed')return 'known';
  if(status==='estimated'||status==='estimate')return 'estimated';
  if(status==='partial'||status==='mixed')return 'unknown';
  if(status==='unknown'||status==='unavailable'||status==='missing')return 'unknown';
  var amount=chatUsageBillingAmount(b.amount!==undefined?b.amount:(b.cost!==undefined?b.cost:b.total_cost));
  return amount!==null?'known':'';
}
function chatUsageExplicitBillingAmount(usage){
  var b=chatUsageBillingObject(usage);
  if(b){
    var amount=chatUsageBillingAmount(b.amount!==undefined?b.amount:(b.cost!==undefined?b.cost:(b.total_cost!==undefined?b.total_cost:(b.totalCost!==undefined?b.totalCost:b.usd))));
    if(amount!==null)return amount;
  }
  var obj=chatUsagePayload(usage);
  var keys=['cost','total_cost','totalCost','usd_cost','usdCost','charge','charged','billing_amount','billingAmount'];
  for(var i=0;i<keys.length;i++){
    var value=chatObjectPathValue(obj,keys[i]);
    var parsed=chatUsageBillingAmount(value);
    if(parsed!==null)return parsed;
  }
  return null;
}
function chatUsageHasTokenFields(usage){
  var obj=chatUsagePayload(usage);
  var keys=['input_tokens','input_tokens_total','input_tokens_uncached','billable_input_tokens','output_tokens','prompt_tokens','completion_tokens','total_tokens','cache_read_input_tokens','cache_hit_input_tokens','cache_creation_input_tokens','cache_creation_5m_input_tokens','cache_creation_1h_input_tokens','cached_tokens','prompt_cache_hit_tokens','prompt_cache_miss_tokens'];
  for(var i=0;i<keys.length;i++)if(Object.prototype.hasOwnProperty.call(obj,keys[i])&&obj[keys[i]]!==null&&obj[keys[i]]!==undefined)return true;
  return !!(chatUsageCacheRead(usage)||chatUsageCacheCreate(usage)||chatUsageNumber(usage,['input_tokens','prompt_tokens','output_tokens','completion_tokens']));
}
function chatUsageHasBillingMeta(usage){
  var obj=chatUsagePayload(usage);
  return !!(chatUsageBillingObject(usage)||obj.usage_status||obj.billing_status||chatUsageExplicitBillingAmount(usage)!==null);
}
function chatUsageIsNcProvider(usage){
  var text=chatUsageBillingProvider(usage).toLowerCase();
  return text.indexOf('nowcoding.ai')>=0||text.indexOf('nowcoding')>=0||text.indexOf('nc中转')>=0||text==='nc'||text.indexOf('nc中转站')>=0;
}
function chatUsageCost(usage){
  usage=usage&&usage.usage?usage.usage:(usage||{});
  // 单价按"这一轮是谁答的"取：轮询页给每条 API 各维护一份，没维护的落回面板默认价。
  var pricing=chatPricingForUsage(usage);
  var input=chatUsageInputBillable(usage);
  var inputTotal=chatUsageInputTotal(usage);
  var output=chatUsageNumber(usage,'output_tokens','completion_tokens');
  var read=chatUsageCacheRead(usage);
  var create=chatUsageCacheCreate(usage);
  var create5m=chatUsageCacheCreate5m(usage);
  var create1h=chatUsageCacheCreate1h(usage);
  var legacyCreate=Math.max(0,create-create5m-create1h);
  var inputCost=input*pricing.inputPerMTokens/1000000;
  var outputCost=output*pricing.outputPerMTokens/1000000;
  var readCost=read*pricing.cacheReadPerMTokens/1000000;
  var create5mCost=create5m*pricing.cacheCreate5mPerMTokens/1000000;
  var create1hCost=create1h*pricing.cacheCreate1hPerMTokens/1000000;
  var legacyCreateCost=legacyCreate*pricing.cacheCreateLegacyPerMTokens/1000000;
  var createCost=create5mCost+create1hCost+legacyCreateCost;
  var raw=inputCost+outputCost+readCost+createCost;
  var localEstimate=raw*pricing.multiplier;
  var billing=chatUsageBillingObject(usage);
  var explicitAmount=chatUsageExplicitBillingAmount(usage);
  var billingStatus=chatUsageBillingStatus(usage);
  var hasUsage=chatUsageHasTokenFields(usage);
  var mode=chatNormalizeCostMode(pricing.mode);
  var status='unknown',total=null,currency=chatUsageBillingCurrency(usage),reason='';
  if(usage.execution_backend==='claude_code_subscription'||usage.provider_id==='claude-subscription'){
    status='subscription';total=null;reason='订阅用量；不按 API 单价估算，额外用量以官方账单为准';
  }else if(mode!=='manual'&&explicitAmount!==null&&billingStatus!=='unknown'){
    status=billingStatus||'known';
    total=explicitAmount;
  }else if(mode==='manual'&&hasUsage){
    status='calculated';
    total=localEstimate;
    currency=currency||pricing.currency;
    reason='按当前面板计价标准计算'+(legacyCreate>0?'；创建 TTL 分项缺失，按旧缓存创建价估算':'');
  }else if(mode==='auto'&&hasUsage){
    // 任意供应商只要返回了规范化 token，就可以按当前面板计价标准计算；
    // 不再把“没有上游总价”限定成 NC 专属估算。
    status='calculated';
    total=localEstimate;
    currency=currency||pricing.currency;
    reason='上游未返回总价，按当前面板计价标准计算'+(legacyCreate>0?'；创建 TTL 分项缺失，按旧缓存创建价估算':'');
  }else{
    reason=hasUsage?'上游返回了 token 用量，但未返回价格':'上游未返回 token 用量或价格';
  }
  return {
    pricing:pricing,
    mode:mode,
    input:input,
    inputTotal:inputTotal,
    output:output,
    read:read,
    create:create,
    create5m:create5m,
    create1h:create1h,
    legacyCreate:legacyCreate,
    inputCost:inputCost,
    outputCost:outputCost,
    readCost:readCost,
    create5mCost:create5mCost,
    create1hCost:create1hCost,
    legacyCreateCost:legacyCreateCost,
    createCost:createCost,
    raw:raw,
    total:total===null?0:total,
    status:status,
    currency:currency||((status==='estimated'||status==='calculated')?pricing.currency:''),
    source:(status==='calculated'||status==='estimated'?'panel':((billing&&billing.source)||'panel')),
    provider:chatUsageBillingProvider(usage),
    reason:(status==='estimated'||status==='calculated')?reason:((billing&&billing.reason)||reason),
    hasUsage:hasUsage,
    hasBillingMeta:chatUsageHasBillingMeta(usage)
  };
}
function chatFormatUsageCost(usage){
  var cost=chatUsageCost(usage);
  if(cost.status==='subscription')return '费用：订阅用量（额外用量以官方账单为准）';
  if(cost.status==='known')return '费用：'+chatCostAmountText(cost.total,cost.currency||'');
  if(cost.status==='estimated')return '费用：估算 '+chatCostAmountText(cost.total,cost.currency||'¥');
  if(cost.status==='calculated')return '费用：按面板单价 '+chatCostAmountText(cost.total,cost.currency||cost.pricing.currency||'');
  return '费用：未知（'+(cost.reason|| (cost.hasUsage?'上游未返回价格':'上游未返回用量'))+'）';
}
function chatUsageCostBreakdown(usage){
  var cost=chatUsageCost(usage);
  if(cost.status==='subscription')return '订阅用量：输入 '+cost.inputTotal+' · 输出 '+cost.output+' · 缓存读取 '+cost.read+'；不按 API 单价估算';
  var currency=cost.pricing&&cost.pricing.currency?cost.pricing.currency:'';
  return '输入未命中 '+cost.input+' · 缓存读取 '+cost.read+' · 5m 创建 '+cost.create5m+' · 1h 创建 '+cost.create1h+
    (cost.legacyCreate>0?' · TTL 未知创建 '+cost.legacyCreate:'')+' · 输出 '+cost.output+
    '｜计费输入总量 '+cost.inputTotal+'｜单价计算 '+chatCostAmountText(cost.raw,currency)+' × 倍率 '+cost.pricing.multiplier;
}
function chatDebugRecordCostAmount(record){
  if(!record||record.event!=='done'||!record.data)return null;
  var cost=chatUsageCost(record.data.usage||{});
  var text=chatFormatUsageCost(record.data.usage||{});
  return {text:text.indexOf('费用：')===0?text.slice(3):'',status:cost.status};
}
function chatAttachAssistantCost(msg,usage){
  if(!msg||msg.role!=='assistant')return msg;
  var cost=chatUsageCost(usage||{});
  if(!cost.hasUsage&&!cost.hasBillingMeta)return msg;
  msg.apiCostStatus=cost.status;
  msg.apiCostReason=cost.reason||'';
  msg.apiCostProvider=cost.provider||'';
  msg.apiCostCurrency=cost.currency||'';
  if(cost.status==='known'||cost.status==='estimated'||cost.status==='calculated')msg.apiCost=cost.total;
  else delete msg.apiCost;
  // 用量统计那一行要的原始 token。以前只存了钱，token 数没留下来，
  // 刷新一次页面就再也算不出命中率了，所以这里一并落盘。
  if(cost.hasUsage){
    msg.tkIn=cost.input;
    msg.tkInTotal=cost.inputTotal;
    msg.tkOut=cost.output;
    msg.tkRead=cost.read;
    msg.tkCreate=cost.create;
  }
  // 订阅每条消息都重读整段历史，这一项留给底部的上下文过长提醒。
  var context=chatUsageNumber(usage,'context_input_tokens');
  if(cost.status==='subscription'&&context>0)msg.tkCtx=context;
  return msg;
}
function chatAssistantCostLabel(msg){
  if(!msg)return '';
  var status=String(msg.apiCostStatus||'').toLowerCase();
  if(status==='subscription')return '订阅用量';
  if(status==='unknown')return '费用未知';
  if(!Object.prototype.hasOwnProperty.call(msg,'apiCost'))return '';
  var value=Number(msg.apiCost);
  if(!isFinite(value)||value<0)return '';
  // 用户明确要求：聊天面板直接给价格数字，前面不再加任何来源前缀。
  return chatCostAmountText(value,msg.apiCostCurrency||'');
}
function chatAssistantCostHtml(msg){
  var label=chatAssistantCostLabel(msg);
  if(!label)return '';
  if(msg.apiCostStatus==='subscription')return '<span class="chat-msg-cost" title="订阅用量；额外用量以官方账单为准">订阅用量</span>';
  var exact=msg.apiCostStatus==='unknown'?(msg.apiCostReason||'上游未返回价格'):chatCostAmountText(msg.apiCost,msg.apiCostCurrency||'');
  var cls='chat-msg-cost'+(msg.apiCostStatus==='unknown'?' chat-msg-cost-unknown':'')+(msg.apiCostStatus==='estimated'?' chat-msg-cost-estimated':'')+(msg.apiCostStatus==='calculated'?' chat-msg-cost-calculated':'');
  return '<span class="'+cls+'" title="本轮 API 花费：'+escAttr(exact)+'">'+esc(label)+'</span>';
}
function chatDefaultConfig(){
  var panelKey=storedPanelKey();
  return {
    gatewayUrl:GRAPH_API_BASE,
    panelKey:panelKey,
    apiBase:'',
    upstreamKey:'',
    model:'',
    sessionId:chatSessionId(),
    system:'',
    systemPromptEnabled:true,
    systemPromptStandby:'',
    systemPromptStandbySyncedAt:0,
    ncContextInjection:true,
    timeInjectionEveryRounds:1,
    minimalTimeEnabled:false,
    minimalTimeCleanEachRound:false,
    searchEnabled:true,
    backendSwitchNotification:true,
    recall:true,
    recallMode:'fact_only',
    factRecallMode:'a',
    recallRecentRounds:10,
    thinkingMode:'off',
    thinkingBudgetTokens:4096,
    thinkingEffort:'high',
    thinkingPrompt:chatDefaultThinkingPrompt(),
    thinkingPromptStandby:'',
    thinkingPromptStandbySyncedAt:0,
    thinkingPromptEnabled:true,
    fakeThinking:false,
    fakeThinkingPrompt:chatDefaultThinkingPrompt(),
    nativeThinkingVisible:true,
    retainNativeThinkingHistory:true,
    retainPseudoThinkingHistory:true,
    retainImageTurnThinking:false,
    retainRecallHistory:true,
    retainCurrentTimeHistory:true,
    retainTimeGapHistory:true,
    retainBackendSwitchHistory:true,
    thinkingInjectionPosition:'system_after_anchor',
    useMcp:false,
    mcpUrl:API_BASE,
    cacheStrategy:'single_5m',
    allowFourthCacheBreakpoint:false,
    gatewayInternalRetryEnabled:false,
    gatewayInternalRetryMax:1,
    recallHistoryRetentionSeconds:300,
    promptCacheTtl:'5m',
    splitAssistantReplies:true,
    autoTrimEnabled:true,
    autoTrimKeepRounds:CHAT_AUTO_TRIM_DEFAULT_KEEP_ROUNDS,
    autoTrimMinimumRounds:30,
    autoTrimPrefixSilent:false,
    autoTrimRoundLimitEnabled:false,
    autoTrimRoundLimit:CHAT_AUTO_TRIM_DEFAULT_ROUND_LIMIT,
    autoCleanEnabled:false,
    autoCleanMode:'cache_5m',
    autoCleanRounds:CHAT_AUTO_CLEAN_DEFAULT_ROUNDS,
    settingsOpen:false,
    chatSideTab:'model',
    memoryPreview:'',
    worldbookInjectionPosition:'system_tail',
    dailyDigestEnabled:true,
    digestCurrentModel:false,
    digestAutoWindow:true,
    digestCycleCount:3,
    newSessionDigestSyncEnabled:true,
    costPricing:chatDefaultCostPricing(),
    costPricingDefaults:[],
    recallBoxVisible:true,
    worldbooks:[]
  };
}
function chatNormalizeThinkingMode(value,legacyFake){
  var raw=String(value||'').trim().toLowerCase();
  if(raw==='adaptive'||raw==='auto'||raw==='自适应'||raw==='自适应思考')return 'adaptive';
  if(raw==='native'||raw==='anthropic'||raw==='原生'||raw==='原生思考')return 'native';
  if(raw==='compat'||raw==='compatible'||raw==='pseudo'||raw==='fake'||raw==='ck'||raw==='兼容'||raw==='兼容思考')return 'compat';
  if(!raw&&legacyFake===true)return 'compat';
  return 'off';
}
function chatNormalizeThinkingBudget(value){
  var n=Math.round(Number(value));
  if(!isFinite(n))return 4096;
  if(n<=1024)return 1024;
  if(n<=4096)return 4096;
  return 8192;
}
function chatNormalizeThinkingEffort(value){
  var effort=String(value||'').trim().toLowerCase();
  return ['low','medium','high','max'].indexOf(effort)>=0?effort:'high';
}
function chatThinkingModeLabel(value){
  var mode=chatNormalizeThinkingMode(value);
  return mode==='adaptive'?'自适应思考':(mode==='native'?'原生思考':(mode==='compat'?'兼容思考':'关闭'));
}
function chatRenderThinkingControls(cfg){
  cfg=cfg||chatLoadConfig()||{};
  var mode=chatNormalizeThinkingMode(cfg.thinkingMode,cfg.fakeThinking===true);
  var modeInput=document.getElementById('chat-thinking-mode');
  if(modeInput)modeInput.value=mode;
  var budgetInput=document.getElementById('chat-thinking-budget');
  if(budgetInput)budgetInput.value=String(chatNormalizeThinkingBudget(cfg.thinkingBudgetTokens));
  var budgetLabel=document.getElementById('chat-thinking-budget-label');
  if(budgetLabel){
    budgetLabel.classList.toggle('is-disabled',mode!=='native');
    budgetLabel.setAttribute('aria-disabled',mode!=='native'?'true':'false');
  }
  var budgetUnavailable=document.getElementById('chat-thinking-budget-unavailable');
  if(budgetUnavailable){
    budgetUnavailable.hidden=mode==='native';
    budgetUnavailable.textContent=mode==='adaptive'?'自动决定':'不可用';
  }
  var budgetHint=document.getElementById('chat-thinking-budget-hint');
  if(budgetHint)budgetHint.textContent=mode==='native'
    ?'这是原生 thinking 的预算上限，不是固定消耗；实际用量按上游返回的输出 token 计费。'
    :(mode==='adaptive'
      ?'自适应思考由 Claude 根据问题自动决定思考量；这里不设置固定预算。'
      :'选择原生思考后才能设置预算；它是预算上限，不是固定消耗。');
  if(budgetInput)budgetInput.disabled=mode!=='native';
  var effortLabel=document.getElementById('chat-thinking-effort-label');
  if(effortLabel)effortLabel.hidden=mode!=='adaptive';
  var effortInput=document.getElementById('chat-thinking-effort');
  if(effortInput){effortInput.value=chatNormalizeThinkingEffort(cfg.thinkingEffort);effortInput.disabled=mode!=='adaptive';}
  var fake=document.getElementById('chat-fake-thinking');
  if(fake){fake.checked=mode==='compat';fake.disabled=mode==='native';}
  var nativeVisible=document.getElementById('chat-native-thinking-visible');
  // This is a display preference, including already saved replies in any mode.
  if(nativeVisible){nativeVisible.checked=cfg.nativeThinkingVisible!==false;nativeVisible.disabled=false;}
  chatSetFieldChecked('chat-retain-image-turn-thinking',cfg.retainImageTurnThinking===true);
  chatRenderCurrentThinking();
  var prompt=document.getElementById('chat-thinking-prompt');
  if(prompt){prompt.readOnly=true;prompt.disabled=false;}
  chatSetFieldChecked('chat-thinking-prompt-enabled',cfg.thinkingPromptEnabled!==false);
  var position=document.getElementById('chat-thinking-injection-position');
  if(position)position.disabled=mode!=='compat';
}
function chatThinkingModeChanged(value){
  var mode=chatNormalizeThinkingMode(value);
  var fake=document.getElementById('chat-fake-thinking');
  if(fake)fake.checked=mode==='compat';
  var cfg=chatSaveConfig(true);
  chatRenderThinkingControls(cfg);
  return cfg;
}
function chatCompatThinkingChanged(enabled){
  var modeInput=document.getElementById('chat-thinking-mode');
  if(modeInput)modeInput.value=enabled?'compat':'off';
  var cfg=chatSaveConfig(true);
  chatRenderThinkingControls(cfg);
  return cfg;
}
function chatSaveThinkingDisplay(){
  var cfg=chatSaveConfig(true);
  chatRenderMessages({respectUserScroll:true});
  toast('原生思考块已'+(cfg.nativeThinkingVisible!==false?'显示':'隐藏'));
  return cfg;
}
var chatThinkingPreviewLive=null;
function chatRenderCurrentThinking(live){
  var box=document.getElementById('chat-current-thinking');
  var output=document.getElementById('chat-current-thinking-text');
  if(!box||!output)return;
  if(live)chatThinkingPreviewLive=live;
  box.hidden=chatShouldShowNativeThinking();
  if(box.hidden)return;
  var start=-1;
  for(var i=chatMessages.length-1;i>=0;i--){if(chatMessages[i]&&chatMessages[i].role==='user'){start=i;break}}
  var text='';
  if(start>=0){
    var user=chatMessages[start];
    if(user.turnId&&chatThinkingPreviewLive&&chatThinkingPreviewLive.sessionId===chatActiveSessionId&&chatThinkingPreviewLive.turnId===user.turnId){
      text=chatThinkingPreviewLive.text||'';
    }else{
      text=chatMessages.slice(start+1).filter(function(message){return message&&message.role==='assistant'}).map(chatMessageThinkingText).filter(Boolean).join('\n\n');
    }
  }
  var stick=output.scrollHeight-output.scrollTop-output.clientHeight<32;
  var value=text||'本轮暂未返回思考内容。';
  if(output.textContent!==value){output.textContent=value;if(stick)output.scrollTop=output.scrollHeight}
  box.classList.toggle('is-empty',!text);
}
function chatNormalizeCacheStrategy(value){
  var raw=String(value||'').trim().toLowerCase().replace(/-/g,'_');
  if(raw==='prefix_24h'||raw==='prefix24h'||raw==='partial_24h'||raw==='24h'||raw==='prefix')return 'prefix_24h';
  if(raw==='assistant_latest'||raw==='latest_assistant'||raw==='assistant'||raw==='assistant_breakpoint'||raw==='assistant_5m')return 'assistant_latest';
  if(raw==='native_tiered'||raw==='tiered_native'||raw==='native_mixed'||raw==='native_1h_5m'||raw==='cost_optimized')return 'native_tiered';
  // 原生5min 是独立策略（断点照 Claude Code 的尾部方案，TTL 全 5m）。
  // 'native_5m' 以前是 native_stable 的别名，现在归它，别再改回去。
  if(raw==='native_5m'||raw==='native5m'||raw==='native_5min'||raw==='native_short'||raw==='native_stable_5m'||raw==='native_code'||raw==='claude_code')return 'native_5m';
  if(raw==='native_stable'||raw==='native'||raw==='native_cache'||raw==='stable_native'||raw==='anthropic_native'||raw==='anthropic_stable'||raw==='uocode_stable'||raw==='uocode_native')return 'native_stable';
  return 'single_5m';
}
// 这一轮真正生效的缓存策略：轮询关着时，主链路供应商自己维护的策略优先；
// 它没维护（空）就跟随聊天面板下面选的那一个。轮询开着时一律发聊天面板那个全局
// 策略，网关会在切到具体候选时按候选自己的策略覆盖掉——那份也来自供应商。
function chatEffectiveCacheStrategy(cfg){
  cfg=cfg||{};
  if(typeof CKBackendRoute==='object'&&typeof CKBackendRoute.isSubscription==='function'&&CKBackendRoute.isSubscription())return 'native_stable';
  var pollingOn=chatPollingEnabledForConfig(cfg);
  if(!pollingOn){
    var bound=providerNormalizeCacheStrategy(cfg.mainRouteCacheStrategy);
    if(bound)return bound;
  }
  return chatNormalizeCacheStrategy(cfg.cacheStrategy);
}
function chatCacheNoticeStrategy(cfg){
  cfg=cfg||{};
  if(typeof CKBackendRoute==='object'&&typeof CKBackendRoute.isSubscription==='function'&&CKBackendRoute.isSubscription())return 'native_stable';
  var pollingOn=chatPollingEnabledForConfig(cfg);
  if(pollingOn){
    var live=chatPollingLiveState||apiPollingStatusState.data||{};
    var liveStrategy=providerNormalizeCacheStrategy(live.cache_strategy||live.cacheStrategy);
    if(liveStrategy)return liveStrategy;
    var activeId=String(live.active_provider_id||live.provider_id||'').trim();
    if(activeId){
      var active=findLibraryProvider(activeId);
      var activeStrategy=providerCacheStrategy(active);
      if(activeStrategy)return activeStrategy;
    }
    // 轮询状态还没回到聊天页时，供应商级策略未知，不能拿聊天页旧策略
    // 伪装成当前实际生效的 TTL。
    return '';
  }
  var bound=providerNormalizeCacheStrategy(cfg.mainRouteCacheStrategy);
  return bound||chatNormalizeCacheStrategy(cfg.cacheStrategy);
}
function chatCacheStrategyMeta(value){
  var strategy=chatNormalizeCacheStrategy(value);
  if(strategy==='prefix_24h'){
    return {
      value:'prefix_24h',
      label:'共同前缀自动缓存',
      shortLabel:'前缀',
      ttl:'',
      ttlLabel:'上游自动',
      retentionSeconds:0,
      sendText:'不发送显式 cache_control；旧召回和旧图片每轮剔除，由上游复用共同前缀',
      debugText:'无显式断点 + 清旧召回/旧图片'
    };
  }
  if(strategy==='native_tiered'){
    return {
      value:'native_tiered',
      label:'分层省钱 1h+5m',
      shortLabel:'1h+5m',
      ttl:'mixed',
      requestTtl:'1h',
      ttlLabel:'1h+5m',
      retentionSeconds:3600,
      sendText:'Claude /messages：固定 system 与最近两个完成助手使用 1h，当前真实用户文本使用 5m 尾部断点',
      debugText:'1h system/最近助手 + 5m 当前用户尾部'
    };
  }
  if(strategy==='native_5m'){
    return {
      value:'native_5m',
      label:'原生稳定缓存 5min',
      shortLabel:'原生5min',
      ttl:'5m',
      ttlLabel:'5m',
      retentionSeconds:300,
      sendText:'Claude /messages：断点跟着对话尾部走——固定 system + 工具尾 + 上一个真实用户读锚点 + 当前真实用户创建锚点，全部 5m；本轮提问自己也进缓存，停顿超过 5 分钟会重建',
      debugText:'5m system/工具 + 上一个与当前用户断点'
    };
  }
  if(strategy==='native_stable'){
    return {
      value:'native_stable',
      label:'原生稳定缓存 1h',
      shortLabel:'原生1h',
      ttl:'1h',
      ttlLabel:'1h',
      retentionSeconds:3600,
      sendText:'Claude /messages：固定 system + 最近两个完成助手锚点；旧锚点负责读取，最新锚点负责增量创建',
      debugText:'1h system + 最近两个助手锚点'
    };
  }
  if(strategy==='assistant_latest'){
    return {
      value:'assistant_latest',
      label:'助手断点',
      shortLabel:'助手',
      ttl:'5m',
      ttlLabel:'5m',
      retentionSeconds:300,
      sendText:'缓存断点放在最新助手消息后面；改删最新助手或插话会让该断点失效',
      debugText:'最新助手消息后断点'
    };
  }
  return {
    value:'single_5m',
    label:'5min 用户断点',
    shortLabel:'5min',
    ttl:'5m',
    ttlLabel:'5m',
    retentionSeconds:300,
    sendText:'缓存断点放在最新用户消息下面；5 分钟内必须一字不差，超过 5 分钟会重建',
    debugText:'最新用户消息下断点'
  };
}
function chatCacheStrategyTtlLabel(meta){
  return (meta&&meta.ttlLabel)||(meta&&meta.ttl)||'自动';
}
function chatCacheStrategyTtlDetail(meta){
  return 'cache_control TTL：'+chatCacheStrategyTtlLabel(meta)+'（只影响上游缓存有效期，不截断历史）';
}
function chatNormalizeRecallMode(value){
  return 'fact_only';
}
function chatNormalizeFactRecallMode(value){
  var mode=String(value||'').trim().toLowerCase();return mode==='c'?'c':mode==='b'?'b':'a';
}
function chatNormalizeRecallRecentRounds(value){
  var number=Math.round(Number(value));
  return isFinite(number)?Math.max(0,Math.min(100,number)):10;
}
function chatNormalizeTimeInjectionEveryRounds(value){
  var number=Math.round(Number(value));
  return isFinite(number)?Math.max(1,Math.min(1000,number)):1;
}
function chatFactRecallModeMeta(value){
  var mode=chatNormalizeFactRecallMode(value);
  if(mode==='c')return {value:'c',label:'C（事件脉络）',shortLabel:'C',debugText:'从 VPS 预加载事件中选择完整脉络，可零召回；使用召回 API，整理和加载在后台完成。未整理的旧材料暂从内存 Fact 补充。'};
  return mode==='b'
    ? {value:'b',label:'B（宽松）',shortLabel:'B',debugText:'宽松过滤 + 强制保底 + 模型精筛'}
    : {value:'a',label:'A（严格）',shortLabel:'A',debugText:'小模型先判定；PASS 立即停止；通过后最多注入 1 条高匹配 Fact'};
}
function chatFactRecallModeFromForm(fallback){
  var selected=document.querySelector('input[name="chat-fact-recall-mode"]:checked');
  return chatNormalizeFactRecallMode(selected?selected.value:fallback);
}
function chatSetFactRecallModeField(value){
  var mode=chatNormalizeFactRecallMode(value);
  document.querySelectorAll('input[name="chat-fact-recall-mode"]').forEach(function(input){
    input.checked=input.value===mode;
  });
  return mode;
}
function chatRecallModeMeta(value){
  return {value:'fact_only',label:'Fact 召回',shortLabel:'Fact',debugText:'只检索并注入有效独立 Fact'};
}
function chatRecallModeDisplayLabel(value){
  var raw=String(value||'').trim().toLowerCase().replace(/-/g,'_');
  return raw==='off'?'关闭':chatRecallModeMeta(raw).label;
}
function chatRecallModeFromForm(fallback){
  var selected=document.querySelector('input[name="chat-recall-mode"]:checked');
  return chatNormalizeRecallMode(selected?selected.value:fallback);
}
function chatSetRecallModeField(value){
  var mode=chatNormalizeRecallMode(value);
  document.querySelectorAll('input[name="chat-recall-mode"]').forEach(function(input){
    input.checked=input.value===mode;
  });
  return mode;
}
function chatRecallMeta(enabled,mode){
  var on=enabled!==false;
  var modeMeta=chatRecallModeMeta(mode);
  return on
    ? {enabled:true,label:'Fact 召回开启',debugText:modeMeta.debugText,mode:modeMeta.value,modeLabel:modeMeta.label}
    : {enabled:false,label:'Fact 召回关闭',debugText:'不加载 Fact、不调用召回 API、不注入记忆',mode:modeMeta.value,modeLabel:modeMeta.label};
}
function chatSessionRecall(session){
  session=session||chatCurrentSession();
  var messages=session.messages||[],lastUser=null;
  for(var i=messages.length-1;i>=0;i--){if(messages[i].role==='user'||messages[i].role==='pending_user'){lastUser=messages[i];break}}
  var saved=session.latestRecall;
  if(saved&&(!lastUser||(saved.turnId&&saved.turnId===lastUser.turnId)||saved.userTs===lastUser.ts))return saved;
  for(var j=messages.length-1;j>=0;j--){
    var message=messages[j];
    if(message===lastUser)break;
    if(message.role==='assistant'&&message.recall)return Object.assign({state:'ready'},message.recall);
  }
  return {state:lastUser?'empty':'idle',preview:'',chars:0};
}
function chatRenderSessionRecall(){
  var recall=chatSessionRecall(),el=document.getElementById('chat-memory-pack');
  if(el){
    el.value=String(recall.preview||'');
    el.placeholder=recall.state==='waiting'?'正在查询本轮 Fact…':recall.state==='off'?'本轮已关闭 Fact 召回':recall.state==='error'?'本轮召回失败，请查看调试详情':recall.state==='idle'?'发送消息后，这里会显示本窗口的本轮召回':'本轮没有命中可注入的 Fact';
  }
  var status=document.getElementById('chat-memory-pack-status');
  if(status)status.textContent=recall.preview?('本轮已召回 · '+String(recall.preview).length+' 字'):el?el.placeholder:'';
  return recall;
}
function chatStoreSessionRecall(sessionId,recall,userTs,turnId){
  var session=chatSessions.find(function(row){return row.id===sessionId});
  if(!session)return;
  session.latestRecall=Object.assign({},recall,{userTs:userTs,turnId:turnId||''});
  chatScheduleSessionSave(sessionId);
  if(sessionId===chatActiveSessionId)chatRenderSessionRecall();
}
function chatQuickFactMode(cfg){
  return chatNormalizeFactRecallMode((cfg||{}).factRecallMode);
}
function chatRenderQuickRecallControls(cfg){
  cfg=cfg||chatLoadConfig()||{};
  var recall=cfg.recall!==false;
  var factButton=document.getElementById('chat-quick-fact-toggle');
  var quickMode=chatQuickFactMode(cfg);
  var factOn=recall;
  var quickLabel=quickMode.toUpperCase();
  var quickName={a:'严格',b:'宽松',c:'事件脉络'}[quickMode];
  var control=document.querySelector('.chat-quick-fact-control');
  if(control)control.classList.toggle('is-on',factOn);
  if(factButton){
    factButton.classList.toggle('is-on',factOn);
    factButton.classList.toggle('is-off',!factOn);
    factButton.disabled=false;
    factButton.setAttribute('data-fact-mode',quickMode);
    factButton.setAttribute('aria-checked',factOn?'true':'false');
    factButton.setAttribute('aria-label','召回，'+quickLabel+' '+quickName);
    factButton.title=factOn?'关闭召回，保留 '+quickLabel+' '+quickName:'开启召回，'+quickLabel+' '+quickName;
  }
  var letter=document.getElementById('chat-quick-fact-letter');
  if(letter)letter.textContent=quickLabel;
  var arrow=document.getElementById('chat-quick-fact-menu-toggle');
  if(arrow)arrow.setAttribute('aria-label','选择召回类型，当前 '+quickLabel+' '+quickName);
  var caption=document.querySelector('#chat-quick-fact-menu .cr-caption');
  if(caption)caption.textContent=factOn?'召回类型':'选择类型并开启召回';
  document.querySelectorAll('#chat-quick-fact-menu [data-fact-mode]').forEach(function(option){
    option.setAttribute('aria-checked',option.getAttribute('data-fact-mode')===quickMode?'true':'false');
  });
}
function chatToggleQuickFactMenu(event){
  var menu=document.getElementById('chat-quick-fact-menu');
  if(menu&&!menu.hidden){
    if(event){event.preventDefault();event.stopPropagation()}
    chatCloseQuickFactMenu(true);
  }else{chatOpenQuickFactMenu(event)}
}
var chatQuickFactMenuEvents=null;
function chatPositionQuickFactMenu(){
  var menu=document.getElementById('chat-quick-fact-menu');
  var control=document.querySelector('.chat-quick-fact-control');
  if(!menu||menu.hidden||!control)return;
  var rect=control.getBoundingClientRect(),view=window.visualViewport;
  var left=view?view.offsetLeft:0,top=view?view.offsetTop:0;
  var width=view?view.width:window.innerWidth,height=view?view.height:window.innerHeight;
  var up=rect.top-top-16,down=top+height-rect.bottom-16;
  menu.style.maxWidth=Math.max(0,width-16)+'px';
  menu.style.maxHeight=Math.max(0,height-16)+'px';
  var above=up>=menu.scrollHeight+2||up>=down;
  menu.style.maxHeight=Math.max(0,above?up:down)+'px';
  menu.style.left=Math.max(left+8,Math.min(rect.right-menu.offsetWidth,left+width-menu.offsetWidth-8))+'px';
  menu.style.top=(above?rect.top-menu.offsetHeight-8:rect.bottom+8)+'px';
}
function chatOpenQuickFactMenu(event){
  if(event){event.preventDefault();event.stopPropagation()}
  var menu=document.getElementById('chat-quick-fact-menu');
  var button=document.getElementById('chat-quick-fact-menu-toggle');
  if(!menu||!button)return;
  chatRenderQuickRecallControls();
  if(menu.hidden){
    if(typeof menu.showPopover==='function')menu.setAttribute('popover','manual');
    menu.hidden=false;
    if(typeof menu.showPopover==='function')menu.showPopover();
    button.setAttribute('aria-expanded','true');
    chatPositionQuickFactMenu();
    chatQuickFactMenuEvents=new AbortController();
    var during={signal:chatQuickFactMenuEvents.signal};
    window.addEventListener('resize',chatPositionQuickFactMenu,during);
    window.addEventListener('scroll',chatPositionQuickFactMenu,{signal:during.signal,capture:true});
    if(window.visualViewport){
      window.visualViewport.addEventListener('resize',chatPositionQuickFactMenu,during);
      window.visualViewport.addEventListener('scroll',chatPositionQuickFactMenu,during);
    }
  }
  var selected=menu.querySelector('[aria-checked="true"]');
  if(selected){
    selected.focus({preventScroll:true});
    selected.scrollIntoView({block:'nearest'});
  }
}
function chatCloseQuickFactMenu(restoreFocus){
  var menu=document.getElementById('chat-quick-fact-menu');
  var button=document.getElementById('chat-quick-fact-menu-toggle');
  if(!menu||menu.hidden)return;
  if(chatQuickFactMenuEvents){chatQuickFactMenuEvents.abort();chatQuickFactMenuEvents=null}
  if(typeof menu.hidePopover==='function'&&menu.matches(':popover-open'))menu.hidePopover();
  menu.hidden=true;
  if(button){
    button.setAttribute('aria-expanded','false');
    if(restoreFocus)button.focus({preventScroll:true});
  }
}
function chatQuickFactKeydown(event){
  if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
  var menu=document.getElementById('chat-quick-fact-menu');
  if(!menu)return;
  if(event.key==='Tab'){
    if(!menu.hidden)chatCloseQuickFactMenu(true);
    return;
  }
  if(event.key==='Escape'){
    if(menu.hidden)return;
    chatCloseQuickFactMenu(true);
  }else if(['ArrowDown','ArrowUp','Home','End'].indexOf(event.key)>=0){
    if(menu.hidden){chatOpenQuickFactMenu(event);return}
    var options=Array.from(menu.querySelectorAll('[role="menuitemradio"]'));
    var current=options.indexOf(document.activeElement);
    var next=event.key==='Home'?0:event.key==='End'?options.length-1:
      (current+(event.key==='ArrowUp'?-1:1)+options.length)%options.length;
    if(options[next]){
      options[next].focus({preventScroll:true});
      options[next].scrollIntoView({block:'nearest'});
    }
  }else{return}
  event.preventDefault();
  event.stopPropagation();
}
function chatChooseQuickFactMode(value,event){
  if(event){event.preventDefault();event.stopPropagation()}
  if(['a','b','c'].indexOf(value)<0)return;
  var recallInput=document.getElementById('chat-recall-enabled');
  if(recallInput)recallInput.checked=true;
  chatSetFactRecallModeField(value);
  var saved=chatSaveRecallSetting(true);
  chatCloseQuickFactMenu(true);
  return saved;
}
document.addEventListener('pointerdown',function(event){
  if(event.target&&event.target.closest&&!event.target.closest('.chat-quick-fact-control'))chatCloseQuickFactMenu(false);
});
document.addEventListener('focusin',function(event){
  if(event.target&&event.target.closest&&!event.target.closest('.chat-quick-fact-control'))chatCloseQuickFactMenu(false);
});
document.addEventListener('click',function(event){
  if(event.target&&event.target.closest&&!event.target.closest('.chat-quick-fact-control'))chatCloseQuickFactMenu(false);
});
function chatQuickToggleFactMode(){
  chatCloseQuickFactMenu(false);
  var cfg=chatLoadConfig()||{};
  var quickMode=chatQuickFactMode(cfg);
  var factOn=cfg.recall!==false;
  var recallInput=document.getElementById('chat-recall-enabled');
  if(recallInput)recallInput.checked=!factOn;
  chatSetFactRecallModeField(quickMode);
  return chatSaveRecallSetting(true);
}
function chatRenderRecallState(statusText,statusKind){
  var cfg=chatLoadConfig()||{};
  var modeMeta=chatRecallModeMeta(cfg.recallMode);
  var meta=chatRecallMeta(cfg.recall!==false,modeMeta.value);
  var factMode=chatFactRecallModeMeta(cfg.factRecallMode);
  var input=document.getElementById('chat-recall-enabled');
  if(input)input.checked=meta.enabled;
  chatSetRecallModeField(modeMeta.value);
  chatSetFactRecallModeField(factMode.value);
  var control=document.getElementById('chat-recall-mode-control');
  if(control){
    control.classList.toggle('is-disabled',!meta.enabled);
    control.setAttribute('aria-disabled',meta.enabled?'false':'true');
  }
  document.querySelectorAll('input[name="chat-recall-mode"]').forEach(function(radio){radio.disabled=!meta.enabled});
  var factControl=document.getElementById('chat-fact-recall-mode-control');
  if(factControl){
    factControl.classList.toggle('is-disabled',!meta.enabled);
    factControl.setAttribute('aria-disabled',meta.enabled?'false':'true');
  }
  document.querySelectorAll('input[name="chat-fact-recall-mode"]').forEach(function(radio){radio.disabled=!meta.enabled});
  var detail=document.getElementById('chat-recall-mode-detail');
  if(detail)detail.textContent=meta.enabled
    ? '当前状态：'+factMode.label+'｜'+factMode.debugText
    : '当前状态：完全关闭，不读取或注入 Fact';
  var status=document.getElementById('chat-recall-save-status');
  if(status){
    status.textContent=statusText||('已保存：'+meta.label+'｜'+meta.debugText);
    status.className='chat-cache-save-status'+(statusKind?' '+statusKind:'');
  }
  chatRenderQuickRecallControls(cfg);
}
function chatRenderNcContextState(statusText,statusKind){
  var cfg=chatLoadConfig()||{};
  var enabled=cfg.ncContextInjection!==false;
  var every=chatNormalizeTimeInjectionEveryRounds(cfg.timeInjectionEveryRounds);
  var input=document.getElementById('chat-nc-context-injection');
  if(input)input.checked=enabled;
  var rounds=document.getElementById('chat-time-injection-every-rounds');
  if(rounds)rounds.value=String(every);
  var status=document.getElementById('chat-nc-context-save-status');
  if(status){
    status.textContent=statusText||('已保存：'+(enabled?'开启｜每 '+every+' 轮注入当前时间':'关闭｜不注入当前时间'));
    status.className='chat-cache-save-status'+(statusKind?' '+statusKind:'');
  }
}
function chatRenderBackendSwitchNotificationState(statusText,statusKind){
  var cfg=chatLoadConfig()||{};
  var enabled=cfg.backendSwitchNotification!==false;
  var input=document.getElementById('chat-backend-switch-notification');
  if(input)input.checked=enabled;
  var status=document.getElementById('chat-backend-switch-save-status');
  if(status){
    status.textContent=statusText||('已保存：'+(enabled?'开启｜切换时通知':'关闭｜切换时静默'));
    status.className='chat-cache-save-status'+(statusKind?' '+statusKind:'');
  }
}
function chatRenderCacheStrategyState(statusText,statusKind){
  var strategy=document.getElementById('chat-cache-strategy');
  var selected=chatNormalizeCacheStrategy(strategy?strategy.value:(chatLoadConfig().cacheStrategy||'single_5m'));
  var meta=chatCacheStrategyMeta(selected);
  var retention=document.getElementById('chat-recall-retention-seconds');
  if(strategy)strategy.value=meta.value;
  if(retention)retention.value=String(meta.retentionSeconds);
  var savedCfg=chatLoadConfig()||{};
  var savedMeta=chatCacheStrategyMeta(savedCfg.cacheStrategy);
  var recallMeta=chatRecallMeta(savedCfg.recall!==false,savedCfg.recallMode);
  var savedEl=document.getElementById('chat-cache-saved-mode');
  // 供应商自己维护了策略时，这里必须写出来：否则用户在面板选了 5min，
  // 实际按供应商那份走，看不到任何提示就会以为面板的选择坏了。
  var bound=providerNormalizeCacheStrategy(savedCfg.mainRouteCacheStrategy);
  var pollingOn=chatPollingEnabledForConfig(savedCfg);
  var boundOwner=savedCfg.chatApiSource==='chat_window_api'?'当前窗口供应商':'主链路供应商';
  var boundText=(bound&&!pollingOn)
    ?('｜'+boundOwner+'自带策略：'+chatCacheStrategyMeta(bound).label+'（本轮按它走，不看上面这个选择）')
    :'';
  if(savedEl)savedEl.textContent='已保存：'+savedMeta.label+'｜发送：'+savedMeta.debugText+'｜TTL：'+chatCacheStrategyTtlLabel(savedMeta)+boundText;
  var debugMode=document.getElementById('chat-debug-cache-mode');
  if(debugMode)debugMode.textContent='【已保存的设置】'+savedMeta.label+'｜发送：'+savedMeta.debugText+'｜旧召回保留：'+savedMeta.retentionSeconds+'s｜TTL：'+chatCacheStrategyTtlLabel(savedMeta)+boundText+'｜记忆召回：'+recallMeta.label+'（本轮实际生效值看下面的 🧊 缓存诊断）';
  var detail=document.getElementById('chat-cache-mode-detail');
  if(detail)detail.textContent='当前选择：'+meta.label+'｜发送：'+meta.sendText+'｜'+chatCacheStrategyTtlDetail(meta);
  var status=document.getElementById('chat-cache-save-status');
  if(status){
    status.textContent=statusText||'选择后会立即保存，也可点按钮确认。';
    status.className='chat-cache-save-status'+(statusKind?' '+statusKind:'');
  }
  var ccNative=typeof CKBackendRoute==='object'&&CKBackendRoute.current.mode==='vps'&&['claude_code_api','claude_code_subscription'].indexOf(CKBackendRoute.current.execution)>=0;
  if(strategy)strategy.disabled=false;
  var cacheSave=document.querySelector('.chat-cache-mode-actions .chat-cache-save-btn');
  if(cacheSave)cacheSave.disabled=false;
  if(ccNative){
    var effectiveMeta=chatCacheStrategyMeta(chatEffectiveCacheStrategy(savedCfg));
    var nativeTtl=effectiveMeta.ttl==='mixed'?'1h':effectiveMeta.ttl;
    var nativeNote='Claude Code 缓存时长跟随 CK：'+(nativeTtl==='1h'?'1 小时':nativeTtl==='5m'?'5 分钟':'上游自动缓存（不加显式断点）')+'。';
    if(savedEl)savedEl.textContent=nativeNote+boundText;
    if(debugMode)debugMode.textContent=nativeNote+'实际命中以本轮用量为准。';
    if(detail)detail.textContent='当前选择：'+meta.label+'。时长使用 Claude Code 官方设置，断点由它生成；1h+5m 在此路径使用主会话 1h，上游自动缓存不保证固定时长。'+boundText;
  }
  chatRenderRecallState();
  chatRenderNcContextState();
  chatRenderBackendSwitchNotificationState();
}
function chatComposeSystemPrompt(cfg){
  if(cfg&&cfg.systemPromptEnabled===false)return '';
  return String((cfg&&cfg.system)||'').trim();
}
function chatSystemPromptCacheTtl(strategy){
  return (!strategy||strategy==='prefix_24h'||strategy==='unknown')?86400000:
    (['native_stable','native_tiered'].includes(strategy)?3600000:300000);
}
function chatSystemPromptCacheWait(cfg,now){
  var until=0,count=0;
  (chatSessions||[]).forEach(function(session){
    var last=0;
    (session.messages||[]).forEach(function(message){
      if(chatIsRealMessage(message)&&!message.sendFailed)last=Math.max(last,Number(message.ts)||0);
    });
    var reference=Math.max(last,Number(session.systemPromptCacheRequestedAt)||0,chatCacheActivityReference(session,0).timestamp||0);
    if(!reference)return;
    var strategy=session.systemPromptCacheStrategy;
    if(!strategy){
      var provider=session.apiProviderId?findLibraryProvider(session.apiProviderId):null;
      strategy=providerCacheStrategy(provider)||chatCacheNoticeStrategy(cfg)||'unknown';
    }
    // 自动前缀缓存没有到期回执，按 24h 无请求保守等待；混合断点取 system 的 1h。
    var ttl=chatSystemPromptCacheTtl(strategy);
    var end=Math.max(reference+ttl,Number(session.systemPromptCacheUntil)||0);
    if(end>now){count++;until=Math.max(until,end)}
  });
  return {until:until,count:count};
}
var chatPromptDraftDirty={system:false,thinking:false};
function chatPromptFields(kind){
  return kind==='thinking'
    ?{key:'thinkingPrompt',draft:'thinkingPromptStandby',stamp:'thinkingPromptStandbySyncedAt',main:'chat-thinking-prompt',input:'chat-thinking-standby',label:'思考提示词'}
    :{key:'system',draft:'systemPromptStandby',stamp:'systemPromptStandbySyncedAt',main:'chat-system',input:'chat-system-standby',label:'系统提示词'};
}
function chatRenderPromptCounts(){
  ['chat-system','chat-system-standby','chat-thinking-prompt','chat-thinking-standby'].forEach(function(id){
    var field=document.getElementById(id),count=document.getElementById(id+'-count');
    if(field&&count)count.textContent='当前 '+Array.from(String(field.value||'')).length+' 字';
  });
}
function chatRenderPromptStandby(kind,cfg,message,state){
  var fields=chatPromptFields(kind),status=document.getElementById(fields.input+'-status');
  chatRenderPromptCounts();
  if(!status)return;
  cfg=cfg||chatLoadConfig();
  var standby=String(cfg[fields.draft]||'');
  if(!message){
    if(chatPromptDraftDirty[kind]){message='备选框有未保存的修改。';state='pending';}
    else if(standby===String(cfg[fields.key]||'')){
      message='同步成功 · 两框内容一致，备选内容已保留。';state='success';
      if(cfg[fields.stamp])message+=' '+new Date(cfg[fields.stamp]).toLocaleString('zh-CN',{hour12:false});
    }else if(!standby.trim()){
      message='备选框为空，不会自动清空正式提示词；需要清空时请点「立即同步」。';
    }else{
      var wait=chatSystemPromptCacheWait(cfg,Date.now());
      message=wait.count?'等待缓存到期 · '+wait.count+' 个窗口，最早 '+new Date(wait.until).toLocaleString('zh-CN',{hour12:false})+' 同步。':'已保存，等待空闲时自动同步。';
      state='pending';
    }
  }
  if(status.textContent!==message)status.textContent=message;
  status.dataset.state=state||'';
  chatRenderPromptSyncAll(cfg);
}
function chatRenderSystemPromptStandby(cfg,message,kind){
  chatRenderPromptStandby('system',cfg,message,kind);
  chatRenderPromptStandby('thinking',cfg);
}
function chatPromptStandbyEdited(kind){
  chatPromptDraftDirty[kind]=true;
  chatRenderPromptStandby(kind,null,'备选框有未保存的修改。保存后等待自动同步，或直接点「立即同步」。','pending');
}
function chatSystemPromptStandbyEdited(){
  chatPromptStandbyEdited('system');
}
function chatThinkingPromptStandbyEdited(){
  chatPromptStandbyEdited('thinking');
}
function chatStorePrompt(kind,text,promote){
  var fields=chatPromptFields(kind),cfg=chatLoadConfig();
  cfg[fields.draft]=text;
  if(promote){
    cfg[fields.key]=text;cfg[fields.stamp]=Date.now();
    if(kind==='thinking')cfg.fakeThinkingPrompt=text;
  }
  chatSaveConfigObject(cfg);
  var stored;
  try{stored=JSON.parse(localStorage.getItem(CHAT_CONFIG_KEY)||'{}')}catch(e){}
  if(!stored||stored[fields.draft]!==text||(promote&&stored[fields.key]!==text)){
    chatRenderPromptStandby(kind,cfg,'保存未成功：本地存储不可用，请重试。','error');return false;
  }
  chatPromptDraftDirty[kind]=false;
  if(promote)chatSetFieldValue(fields.main,text);
  chatRenderPromptStandby(kind,cfg);
  return true;
}
function chatSavePromptStandby(kind){
  var fields=chatPromptFields(kind),input=document.getElementById(fields.input);
  if(!input||!chatStorePrompt(kind,String(input.value||''),false))return false;
  chatMaybeSyncPrompt(kind);
  toast(fields.label+'备选内容已保存');
  return true;
}
async function chatSyncPromptNow(kind){
  var fields=chatPromptFields(kind),input=document.getElementById(fields.input);
  if(!input)return false;
  var text=String(input.value||'');
  var confirmed=await ckConfirmDialog('是否将备选内容立即同步到正式'+fields.label+'？'+(!text.trim()?'同步后正式提示词将为空。':'')+'确认后立即保存并生效，无需等待缓存到期。',{title:'同步'+fields.label,confirmText:'立即同步',cancelText:'取消'});
  if(!confirmed)return false;
  if(input.value!==text){toast('备选内容已变化，请重新确认同步');return false;}
  if(!chatStorePrompt(kind,text,true))return false;
  toast(fields.label+'已同步');return true;
}
function chatPromptSyncItems(cfg){
  return ['system','thinking'].map(function(kind){
    var fields=chatPromptFields(kind),input=document.getElementById(fields.input);
    return {kind:kind,fields:fields,text:String(input?input.value:(cfg[fields.draft]||''))};
  });
}
function chatRenderPromptSyncAll(cfg,message,state){
  var status=document.getElementById('chat-prompt-sync-all-status');
  if(!status)return;
  cfg=cfg||chatLoadConfig();
  if(!message){
    var pending=false,filled=false;
    message=chatPromptSyncItems(cfg).map(function(item){
      var fields=item.fields;
      if(!item.text.trim())return fields.label+'：备选为空，保留当前内容';
      filled=true;
      if(item.text===String(cfg[fields.key]||'')&&item.text===String(cfg[fields.draft]||''))return fields.label+'：已同步';
      pending=true;return fields.label+'：待同步';
    }).join('\n');
    state=pending?'pending':filled?'success':'';
  }
  if(status.textContent!==message)status.textContent=message;
  status.dataset.state=state||'';
}
function chatSyncAllPromptsNow(){
  var cfg=chatLoadConfig(),items=chatPromptSyncItems(cfg);
  var filled=items.filter(function(item){return item.text.trim()});
  var changes=filled.filter(function(item){
    var fields=item.fields;
    return cfg[fields.key]!==item.text||cfg[fields.draft]!==item.text||(item.kind==='thinking'&&cfg.fakeThinkingPrompt!==item.text);
  });
  if(!changes.length){
    filled.forEach(function(item){chatPromptDraftDirty[item.kind]=false;chatSetFieldValue(item.fields.main,item.text);chatRenderPromptStandby(item.kind,cfg)});
    chatRenderPromptSyncAll(cfg);
    toast(filled.length?'提示词已是最新状态':'备选框为空，请先填写备选内容');
    return filled.length>0;
  }
  var stamp=Date.now();
  changes.forEach(function(item){
    var fields=item.fields;
    cfg[fields.key]=item.text;cfg[fields.draft]=item.text;cfg[fields.stamp]=stamp;
    if(item.kind==='thinking')cfg.fakeThinkingPrompt=item.text;
  });
  // 两份提示词写入同一条配置，回读成功后才更新生效框。
  try{
    chatSaveConfigObject(cfg);
    var stored=JSON.parse(localStorage.getItem(CHAT_CONFIG_KEY)||'{}');
    if(!stored||changes.some(function(item){
      var fields=item.fields;
      return stored[fields.key]!==item.text||stored[fields.draft]!==item.text||stored[fields.stamp]!==stamp||(item.kind==='thinking'&&stored.fakeThinkingPrompt!==item.text);
    }))throw new Error('prompt_sync_not_saved');
  }catch(e){
    var message='同步未成功：本地存储不可用，备选内容已保留，请重试。';
    changes.forEach(function(item){chatRenderPromptStandby(item.kind,null,message,'error')});
    chatRenderPromptSyncAll(null,message,'error');toast('提示词同步未成功');return false;
  }
  filled.forEach(function(item){
    chatPromptDraftDirty[item.kind]=false;
    chatSetFieldValue(item.fields.main,item.text);
    chatRenderPromptStandby(item.kind,cfg);
  });
  chatRenderPromptSyncAll(cfg);
  toast(changes.map(function(item){return item.fields.label}).join('、')+'已同步，下一轮对话使用');
  return true;
}
function chatMaybeSyncPrompt(kind,options){
  options=options||{};
  var fields=chatPromptFields(kind),cfg=chatLoadConfig(),standby=String(cfg[fields.draft]||'');
  var draft=document.getElementById(fields.input);
  if(chatPromptDraftDirty[kind]||(draft&&draft.value!==standby)){
    chatRenderPromptStandby(kind,cfg,'有未保存的备选内容，保存后再检查同步。','pending');return false;
  }
  if(!standby.trim()||standby===String(cfg[fields.key]||'')){chatRenderPromptStandby(kind,cfg);return false}
  if(!chatSessionsReady||(chatSending&&!options.beforeRequest)||chatTrimBusy||chatTrimTransaction){
    chatRenderPromptStandby(kind,cfg,'等待当前任务完成后检查同步。','pending');return false;
  }
  var now=Date.now(),wait=chatSystemPromptCacheWait(cfg,now);
  if(wait.until>now){chatRenderPromptStandby(kind,cfg);return false}
  return chatStorePrompt(kind,standby,true);
}
function chatMaybeSyncSystemPrompt(options){
  if(chatSessions.some(chatWakeStatusStale))return false;
  var system=chatMaybeSyncPrompt('system',options);
  var thinking=chatMaybeSyncPrompt('thinking',options);
  return system||thinking;
}
function chatRequestUpstreamFormat(cfg,cacheStrategy){
  var strategy=chatNormalizeCacheStrategy(cacheStrategy);
  // native_* 的断点形状就是 Claude /messages。这个行为在供应商接口类型
  // 字段加入前就是如此，不能让 OpenAI 兼容类型把原生缓存降级成无断点的转换请求。
  if(strategy==='native_stable'||strategy==='native_tiered'||strategy==='native_5m')return 'anthropic';
  var apiType=String((cfg&&cfg.mainRouteApiType)||'').trim().toLowerCase();
  if(apiType==='claude')return 'anthropic';
  if(apiType==='openai')return 'openai';
  return '';
}
function chatNormalizeInjectionPosition(value,fallback){
  var raw=String(value||'').trim();
  var allowed={
    system_after_main:1,
    system_after_anchor:1,
    system_tail:1,
    latest_user_prefix:1,
    latest_user_suffix:1
  };
  return allowed[raw]?raw:fallback;
}
var CHAT_INJECTION_POSITION_LABELS={
  system_after_main:'系统提示词后',
  system_after_anchor:'首条锚点后',
  system_tail:'系统区底部',
  latest_user_prefix:'最新消息开头',
  latest_user_suffix:'最新消息结尾'
};
function chatInjectionPositionLabel(value,fallback){
  var raw=chatNormalizeInjectionPosition(value,fallback||'system_tail');
  return CHAT_INJECTION_POSITION_LABELS[raw]||raw;
}
function chatMainRouteConfig(){
  if(!apiProvidersLoaded){
    return {
      ok:false,
      provider:null,
      providerName:'',
      providerHost:'',
      apiBase:'',
      upstreamKey:'',
      model:'',
      apiType:'',
      source:'api_config_main_io',
      reason:'API 配置尚未读取'
    };
  }
  var slot=null,p=null,model='';
  try{
    slot=apiGroupSlot('main_io');
    p=findLibraryProvider(slot.current);
    model=String((slot&&slot.model)||(p&&p.model)||'').trim();
  }catch(e){}
  var route={
    ok:false,
    provider:p||null,
    providerName:p?providerDisplayName(p):'',
    providerHost:p?providerHost(p.url):'',
    apiBase:p?String(p.url||'').trim():'',
    upstreamKey:p?String(p.key||'').trim():'',
    model:model,
    apiType:p?providerNormalizeApiType(p.api_type,p.url):'openai',
    source:'api_config_main_io',
    reason:''
  };
  if(!p)route.reason='主链路未选择供应商';
  else if(!route.apiBase)route.reason='主链路供应商缺少 API URL';
  else if(!route.upstreamKey)route.reason='主链路供应商缺少 API Key';
  else if(!route.model)route.reason='主链路未选择模型';
  else route.ok=true;
  return route;
}
function chatSessionForRoute(cfg){
  var activeId=String(chatActiveSessionId||'');
  if(activeId){
    var active=chatSessions.find(function(session){return session&&String(session.id||'')===activeId});
    if(active)return active;
  }
  var sessionId=String((cfg&&cfg.sessionId)||'');
  return sessionId?chatSessions.find(function(session){return session&&String(session.id||'')===sessionId})||null:null;
}
function chatWindowApiRouteConfig(cfg){
  if(typeof CKBackendRoute==='object'&&typeof CKBackendRoute.isSubscription==='function'&&CKBackendRoute.isSubscription())return CKBackendRoute.subscriptionRoute();
  var main=chatMainRouteConfig();
  if(!apiProvidersLoaded)return main;
  var session=chatSessionForRoute(cfg);
  var providerId=String((session&&session.apiProviderId)||'').trim();
  if(!providerId)return main;
  var provider=findLibraryProvider(providerId);
  if(!provider)return main;
  var model=String((session&&session.apiModel)||provider.model||'').trim();
  var route={
    ok:false,
    provider:provider,
    providerName:providerDisplayName(provider),
    providerHost:providerHost(provider.url),
    apiBase:String(provider.url||'').trim(),
    upstreamKey:String(provider.key||'').trim(),
    model:model,
    apiType:providerNormalizeApiType(provider.api_type,provider.url),
    source:'chat_window_api',
    reason:''
  };
  if(!route.apiBase)route.reason='当前窗口供应商缺少 API URL';
  else if(!route.upstreamKey)route.reason='当前窗口供应商缺少 API Key';
  else if(!route.model)route.reason='当前窗口供应商未选择模型';
  else route.ok=true;
  return route;
}
function chatPollingEnabledForConfig(cfg){
  if(typeof CKBackendRoute==='object'&&typeof CKBackendRoute.isSubscription==='function'&&CKBackendRoute.isSubscription())return false;
  if(cfg&&cfg.chatApiSource==='chat_window_api')return false;
  try{return chatPollingView().enabled===true}catch(e){return false}
}
function chatApplyWindowRouteToConfig(cfg){
  return chatApplyMainRouteToConfig(cfg,chatWindowApiRouteConfig(cfg));
}
function chatWindowApiCurrentValues(){
  var editor=document.getElementById('chat-window-api-editor');
  var providerEl=editor&&editor.querySelector('.chat-window-api-provider');
  var modelEl=document.getElementById('chat-window-api-model');
  return {
    providerId:String((providerEl&&providerEl.value)||'').trim(),
    model:String((modelEl&&modelEl.value)||'').trim()
  };
}
function chatWindowApiSummary(providerId,model,dirty){
  var summary=document.getElementById('chat-window-api-summary');
  if(!summary)return;
  providerId=String(providerId||'').trim();
  model=String(model||'').trim();
  var provider=providerId?findLibraryProvider(providerId):null;
  if(provider){
    summary.textContent='本窗口使用：'+providerDisplayName(provider)+(model?' · '+model:' · 请补充模型')+(dirty?'（未保存）':'');
    summary.classList.remove('empty');
  }else if(providerId){
    summary.textContent='这个窗口保存的供应商已不在供应商库里，将回退主链路。';
    summary.classList.add('empty');
  }else{
    summary.textContent='未单独选择，跟随主链路 API。';
    summary.classList.add('empty');
  }
}
function chatWindowApiRenderModelOptions(provider,model){
  var modelEl=document.getElementById('chat-window-api-model');
  var list=document.getElementById('chat-window-api-models');
  if(!modelEl||!list)return;
  var models=cleanModelList(provider&&provider.models,provider&&provider.model);
  model=String(model||'').trim();
  if(model&&models.indexOf(model)<0)models.unshift(model);
  list.innerHTML=models.map(function(name){return '<option value="'+escAttr(name)+'"></option>'}).join('');
  modelEl.value=model;
}
function chatWindowApiDraftChanged(){
  var values=chatWindowApiCurrentValues();
  chatWindowApiSummary(values.providerId,values.model,true);
}
function chatWindowApiProviderChanged(providerId){
  var provider=findLibraryProvider(providerId);
  var model=provider?String(provider.model||cleanModelList(provider.models,provider.model)[0]||'').trim():'';
  chatWindowApiRenderModelOptions(provider,model);
  chatWindowApiSummary(providerId,model,true);
}
function chatRenderWindowApi(){
  var editor=document.getElementById('chat-window-api-editor');
  if(!editor)return;
  if(!apiProvidersLoaded){
    editor.innerHTML='<p class="chat-field-hint">'+esc(apiProvidersLoadError?('供应商库读取失败：'+apiProvidersLoadError):'正在读取供应商库...')+'</p>';
    chatWindowApiSummary('','',false);
    return;
  }
  var session=chatSessionForRoute(chatLoadConfig());
  var providerId=String((session&&session.apiProviderId)||'').trim();
  var model=String((session&&session.apiModel)||'').trim();
  var provider=providerId?findLibraryProvider(providerId):null;
  editor.innerHTML='<div class="chat-window-api-row"><span>供应商</span>'+
    providerPickerHtml(providerId,{scope:'window',valueClass:'chat-window-api-provider',allowEmpty:true,emptyLabel:'跟随主链路',title:'选择当前窗口 API'})+
    '</div>'+
    '<label>模型名<input id="chat-window-api-model" list="chat-window-api-models" autocomplete="off" autocapitalize="off" spellcheck="false" value="'+escAttr(model)+'" placeholder="留空使用供应商默认模型" oninput="chatWindowApiDraftChanged()"><datalist id="chat-window-api-models"></datalist></label>'+
    '<p class="chat-field-hint">供应商的 URL 和 Key 仍在「API 配置 → 供应商」里维护；这里每个窗口只保存选择。单独选择后，本窗口固定走这条 API，不参与全局聊天轮询。</p>'+
    '<div class="chat-actions"><button class="btn btn-blue btn-sm" type="button" onclick="chatSaveWindowApi()">保存当前窗口 API</button><button class="btn btn-outline btn-sm" type="button" onclick="chatResetWindowApi()">跟随主链路</button></div>';
  chatWindowApiRenderModelOptions(provider,model);
  chatWindowApiSummary(providerId,model,false);
}
function chatSaveWindowApi(){
  if(!apiProvidersLoaded){toast('供应商库还没读取完成');return}
  var session=chatSessionForRoute(chatLoadConfig());
  if(!session){toast('当前窗口还没准备好');return}
  var values=chatWindowApiCurrentValues();
  var provider=values.providerId?findLibraryProvider(values.providerId):null;
  if(values.providerId&&!provider){toast('这个供应商已经不在供应商库里了');return}
  if(provider&&!String(provider.url||'').trim()){toast('该供应商还没填 API URL，请到「供应商库」补全');return}
  if(provider&&!String(provider.key||'').trim()){toast('该供应商还没填 API Key，请到「供应商库」补全');return}
  if(provider&&!values.model)values.model=String(provider.model||cleanModelList(provider.models,provider.model)[0]||'').trim();
  if(provider&&!values.model){toast('该供应商还没有模型，请先填写模型名');return}
  if(provider){
    session.apiProviderId=values.providerId;
    session.apiModel=values.model;
  }else{
    delete session.apiProviderId;
    delete session.apiModel;
  }
  session.updated=Date.now();
  chatSaveSessions();
  var cfg=chatLoadConfig();
  chatWriteForm(cfg);
  chatUpdateRuntime(cfg);
  chatRenderSessions();
  toast(provider?'当前窗口 API 已保存：'+providerDisplayName(provider):'当前窗口已改为跟随主链路');
}
function chatResetWindowApi(){
  var session=chatSessionForRoute(chatLoadConfig());
  if(!session)return;
  delete session.apiProviderId;
  delete session.apiModel;
  session.updated=Date.now();
  chatSaveSessions();
  var cfg=chatLoadConfig();
  chatWriteForm(cfg);
  chatUpdateRuntime(cfg);
  chatRenderSessions();
  toast('当前窗口已跟随主链路');
}
function chatApplyMainRouteToConfig(cfg,route){
  cfg=cfg||chatDefaultConfig();
  route=route||chatMainRouteConfig();
  cfg.gatewayUrl=GRAPH_API_BASE;
  cfg.mcpUrl=API_BASE;
  cfg.apiBase='';
  cfg.upstreamKey='';
  cfg.model='';
  cfg.mainRouteProvider='';
  cfg.mainRouteProviderId='';
  cfg.mainRouteHost='';
  cfg.mainRouteApiType='';
  cfg.mainRouteCacheStrategy='';
  if(route.ok){
    cfg.apiBase=route.apiBase;
    cfg.upstreamKey=route.upstreamKey;
    cfg.model=route.model;
    cfg.mainRouteProvider=route.providerName;
    // 供应商 ID 才是算钱时唯一可靠的键：同一个站点挂两条（不同号、不同倍率）时，
    // 靠地址或显示名都会认错人，价格就会拿另一条的倍率算。
    cfg.mainRouteProviderId=String((route.provider&&route.provider.id)||'');
    cfg.mainRouteHost=route.providerHost;
    cfg.mainRouteApiType=providerNormalizeApiType(route.apiType||((route.provider||{}).api_type),route.apiBase);
    // 供应商自己维护的缓存策略（可选）。空＝跟随聊天面板下面选的那一个。
    cfg.mainRouteCacheStrategy=providerCacheStrategy(route.provider);
  }
  cfg.chatApiSource=route.source||'api_config_main_io';
  cfg.mainRouteReady=route.ok===true;
  cfg.mainRouteReason=route.reason||'';
  return cfg;
}
function chatSyncPanelKeyToApiStorage(key){
  var raw=key;
  if(raw===undefined){
    var el=document.getElementById('chat-panel-key');
    raw=el?el.value:'';
  }
  raw=String(raw||'').trim();
  if(panelAuthKey&&raw===panelAuthKey){
    try{localStorage.setItem(API_KEY_STORAGE,raw)}catch(e){}
  }
  return panelAuthKey||raw;
}
function chatRenderMainRouteSummary(){
  var el=document.getElementById('chat-main-route-summary');
  if(!el)return;
  if(typeof CKBackendRoute==='object'&&typeof CKBackendRoute.isSubscription==='function'&&CKBackendRoute.isSubscription()){el.textContent='Claude 订阅 · '+CKBackendRoute.subscriptionRoute().model+'；提示词与历史由 CK 管理，辅助 API 保持原配置。';el.classList.remove('empty');return}
  if(!apiProvidersLoaded){
    var hasKey=isPanelAuthenticated();
    var panelKeyEl=document.getElementById('chat-panel-key');
    if(panelKeyEl&&String(panelKeyEl.value||'').trim())hasKey=true;
    el.textContent=hasKey?'正在读取 API 配置的主链路...':'未读取 API 配置；当前浏览器没有保存面板 Key。';
    el.classList.add('empty');
    return;
  }
  var route=chatMainRouteConfig();
  if(route.ok){
    el.textContent='已同步：'+route.providerName+' · '+route.model+'；聊天仍通过 CK 网关，记忆召回按开关设置执行。';
    el.classList.remove('empty');
  }else{
    el.textContent='未就绪：'+route.reason+'。请到 API 配置 -> 主链路设置。';
    el.classList.add('empty');
  }
}
function chatOpenMainApiConfig(){
  chatTogglePlus(false);
  chatToggleSettings(false,true);
  switchPanelTab('apiconfig');
  switchApiTab('main');
}
function chatEnsureMainRouteReady(){
  chatSyncPanelKeyToApiStorage();
  if(typeof CKBackendRoute==='object'&&typeof CKBackendRoute.isSubscription==='function'&&CKBackendRoute.isSubscription()){
    var control=new AbortController(),timer=setTimeout(function(){control.abort()},20000);
    return CKBackendRoute.subscriptionStatus(CKBackendRoute.current,storedPanelKey(),window.fetch.bind(window),control.signal,typeof chatActiveSessionId==='string'?chatActiveSessionId:'').then(function(status){
      return status.ready?Object.assign(CKBackendRoute.subscriptionRoute(),{chatSync:status.chat_sync}):{ok:false,source:'claude_subscription',reason:status.message||'订阅未登录'};
    }).catch(function(){return {ok:false,source:'claude_subscription',connectionError:true,reason:'订阅连接暂时无法确认，请稍后重试；原网关未改变'}}).finally(function(){clearTimeout(timer)});
  }
  var p=apiProvidersLoaded?Promise.resolve(true):loadApiProviders();
  return Promise.resolve(p).then(function(ok){
    if(ok===false){
      chatRenderMainRouteSummary();
      return {ok:false,reason:'API 配置读取失败'};
    }
    var route=chatWindowApiRouteConfig(chatLoadConfig());
    chatRenderMainRouteSummary();
    return route;
  }).catch(function(){
    chatRenderMainRouteSummary();
    return {ok:false,reason:'API 配置读取失败'};
  });
}
function chatHandleMainRouteNotReady(route){
  if(route&&route.source==='claude_subscription'){chatSetStatus(route.reason);toast(route.reason);if(!route.connectionError)ckOpenBackendRoute();return}
  var windowRoute=route&&route.source==='chat_window_api';
  var reason=(route&&route.reason)||(windowRoute?'当前窗口 API 未配置':'主链路未配置');
  chatSetStatus(windowRoute?'当前窗口 API 未就绪':'主链路未配置');
  toast((windowRoute?'当前窗口 API 未就绪：':'主链路未配置：')+reason);
  if(windowRoute){
    chatTogglePlus(false);
    chatToggleSettings(false,true);
    switchPanelTab('apiconfig');
    switchApiTab('providers');
  }else chatOpenMainApiConfig();
}
function chatLoadConfig(){
  var cfg=chatDefaultConfig();
  var saved=null;
  try{
    var raw=localStorage.getItem(CHAT_CONFIG_KEY);
    if(raw){
      saved=JSON.parse(raw);
      Object.keys(saved||{}).forEach(function(k){cfg[k]=saved[k]});
      // v217 及以前只有按轮数模式。旧存档没有 mode 时保持原行为；新用户默认 5min。
      if(!Object.prototype.hasOwnProperty.call(saved||{},'autoCleanMode')&&
        Object.prototype.hasOwnProperty.call(saved||{},'autoCleanRounds'))cfg.autoCleanMode='rounds';
    }
  }catch(e){}

  ['recordsManualModel','factManualModel','eventManualModel'].forEach(function(k){delete cfg[k]});
  cfg.panelKey=storedPanelKey();
  try{
    var savedCacheStrategy=localStorage.getItem(CHAT_CACHE_STRATEGY_KEY);
    if(savedCacheStrategy)cfg.cacheStrategy=chatNormalizeCacheStrategy(savedCacheStrategy);
  }catch(e){}
  cfg.gatewayUrl=GRAPH_API_BASE;
  cfg.mcpUrl=API_BASE;
  if(!cfg.sessionId)cfg.sessionId=chatSessionId();
  cfg.worldbooks=chatNormalizeWorldbooks(cfg.worldbooks);
  cfg.ncContextInjection=cfg.ncContextInjection!==false;
  cfg.timeInjectionEveryRounds=chatNormalizeTimeInjectionEveryRounds(cfg.timeInjectionEveryRounds);
  cfg.backendSwitchNotification=cfg.backendSwitchNotification!==false;
  cfg.recall=cfg.recall!==false;
  cfg.recallMode=chatNormalizeRecallMode(cfg.recallMode);
  cfg.factRecallMode=chatNormalizeFactRecallMode(cfg.factRecallMode);
  cfg.recallRecentRounds=chatNormalizeRecallRecentRounds(cfg.recallRecentRounds);
  cfg.thinkingMode=chatNormalizeThinkingMode(
    Object.prototype.hasOwnProperty.call(saved||{},'thinkingMode')?cfg.thinkingMode:'',
    cfg.fakeThinking===true,
  );
  cfg.thinkingBudgetTokens=chatNormalizeThinkingBudget(cfg.thinkingBudgetTokens);
  cfg.thinkingEffort=chatNormalizeThinkingEffort(cfg.thinkingEffort);
  cfg.thinkingPrompt=chatThinkingPromptValue(saved||cfg);
  cfg.thinkingPromptEnabled=cfg.thinkingPromptEnabled!==false;
  cfg.fakeThinkingPrompt=cfg.thinkingPrompt;
  cfg.nativeThinkingVisible=cfg.nativeThinkingVisible!==false;
  cfg.retainNativeThinkingHistory=cfg.retainNativeThinkingHistory!==false;
  cfg.retainPseudoThinkingHistory=cfg.retainPseudoThinkingHistory!==false;
  cfg.retainImageTurnThinking=cfg.retainImageTurnThinking===true;
  cfg.retainRecallHistory=cfg.retainRecallHistory!==false;
  cfg.retainCurrentTimeHistory=cfg.retainCurrentTimeHistory!==false;
  cfg.retainTimeGapHistory=cfg.retainTimeGapHistory!==false;
  cfg.retainBackendSwitchHistory=cfg.retainBackendSwitchHistory!==false;
  cfg.fakeThinking=cfg.thinkingMode==='compat';
  cfg.splitAssistantReplies=chatNormalizeReplySplitMode(cfg.splitAssistantReplies);
  cfg.worldbookInjectionPosition=chatNormalizeInjectionPosition(cfg.worldbookInjectionPosition,'system_tail');
  cfg.thinkingInjectionPosition=chatNormalizeInjectionPosition(cfg.thinkingInjectionPosition,'system_after_anchor');
  cfg.dailyDigestEnabled=cfg.dailyDigestEnabled!==false;
  cfg.digestCycleCount=chatDigestCount(cfg.digestCycleCount);
  delete cfg.dailyDigestRetentionDays;delete cfg.dailyDigestDetailDays;delete cfg.dailyDigestRollupDays;
  cfg.newSessionDigestSyncEnabled=cfg.newSessionDigestSyncEnabled!==false;
  cfg.gatewayInternalRetryEnabled=cfg.gatewayInternalRetryEnabled===true;
  cfg.gatewayInternalRetryMax=Math.max(0,Math.min(5,Math.round(Number(cfg.gatewayInternalRetryMax)||0)));
  cfg.costPricing=chatNormalizeCostPricing(cfg.costPricing);
  cfg.costPricingDefaults=chatNormalizeCostDefaults(cfg.costPricingDefaults);
  cfg.recallBoxVisible=cfg.recallBoxVisible!==false;
  var trim=chatAutoTrimConfigFrom(cfg);
  cfg.autoTrimEnabled=trim.enabled;
  cfg.autoTrimKeepRounds=trim.keep;
  cfg.autoTrimMinimumRounds=trim.minimum;
  cfg.autoTrimPrefixSilent=trim.prefixSilent;
  cfg.autoTrimRoundLimitEnabled=trim.roundLimitEnabled;
  cfg.autoTrimRoundLimit=trim.roundLimit;
  var autoClean=chatAutoCleanConfigFrom(cfg);
  cfg.autoCleanEnabled=autoClean.enabled;
  cfg.autoCleanMode=autoClean.mode;
  cfg.autoCleanRounds=autoClean.rounds;
  cfg=chatApplyWindowRouteToConfig(cfg);
  cfg=chatApplyWindowTrimToConfig(cfg);
  cfg.thinkingMode=chatNormalizeThinkingMode(cfg.thinkingMode,cfg.fakeThinking===true);
  cfg.thinkingBudgetTokens=chatNormalizeThinkingBudget(cfg.thinkingBudgetTokens);
  cfg.thinkingEffort=chatNormalizeThinkingEffort(cfg.thinkingEffort);
  cfg.thinkingPrompt=chatThinkingPromptValue(cfg);
  cfg.thinkingPromptEnabled=cfg.thinkingPromptEnabled!==false;
  cfg.fakeThinkingPrompt=cfg.thinkingPrompt;
  cfg.nativeThinkingVisible=cfg.nativeThinkingVisible!==false;
  cfg.retainNativeThinkingHistory=cfg.retainNativeThinkingHistory!==false;
  cfg.retainPseudoThinkingHistory=cfg.retainPseudoThinkingHistory!==false;
  cfg.retainImageTurnThinking=cfg.retainImageTurnThinking===true;
  cfg.retainRecallHistory=cfg.retainRecallHistory!==false;
  cfg.retainCurrentTimeHistory=cfg.retainCurrentTimeHistory!==false;
  cfg.retainTimeGapHistory=cfg.retainTimeGapHistory!==false;
  cfg.retainBackendSwitchHistory=cfg.retainBackendSwitchHistory!==false;
  cfg.fakeThinking=cfg.thinkingMode==='compat';
  return cfg;
}
function chatSaveConfigObject(cfg){
  chatDisplayToggleInvalidate();
  cfg=cfg&&typeof cfg==='object'?Object.assign({},cfg):{};
  ['recordsManualModel','factManualModel','eventManualModel'].forEach(function(k){delete cfg[k]});
  cfg.gatewayUrl=GRAPH_API_BASE;
  cfg.mcpUrl=API_BASE;
  cfg.panelKey=chatSyncPanelKeyToApiStorage(cfg.panelKey);
  delete cfg.apiBase;
  delete cfg.upstreamKey;
  delete cfg.model;
  delete cfg.mainRouteProvider;
  delete cfg.mainRouteProviderId;
  delete cfg.mainRouteHost;
  delete cfg.mainRouteApiType;
  delete cfg.mainRouteCacheStrategy;
  delete cfg.mainRouteReady;
  delete cfg.mainRouteReason;
  delete cfg.chatApiSource;
  delete cfg.windowTrimOverride;
  delete cfg.windowTrimConfig;
  delete cfg.windowTrimFormRead;
  cfg.recall=cfg.recall!==false;
  cfg.systemPromptEnabled=cfg.systemPromptEnabled!==false;
  cfg.ncContextInjection=cfg.ncContextInjection!==false;
  cfg.timeInjectionEveryRounds=chatNormalizeTimeInjectionEveryRounds(cfg.timeInjectionEveryRounds);
  cfg.recallMode=chatNormalizeRecallMode(cfg.recallMode);
  cfg.recallRecentRounds=chatNormalizeRecallRecentRounds(cfg.recallRecentRounds);
  cfg.thinkingMode=chatNormalizeThinkingMode(cfg.thinkingMode,cfg.fakeThinking===true);
  cfg.thinkingBudgetTokens=chatNormalizeThinkingBudget(cfg.thinkingBudgetTokens);
  cfg.thinkingEffort=chatNormalizeThinkingEffort(cfg.thinkingEffort);
  cfg.fakeThinking=cfg.thinkingMode==='compat';
  cfg.backendSwitchNotification=cfg.backendSwitchNotification!==false;
  cfg.retainNativeThinkingHistory=cfg.retainNativeThinkingHistory!==false;
  cfg.retainPseudoThinkingHistory=cfg.retainPseudoThinkingHistory!==false;
  cfg.retainImageTurnThinking=cfg.retainImageTurnThinking===true;
  cfg.retainRecallHistory=cfg.retainRecallHistory!==false;
  cfg.retainCurrentTimeHistory=cfg.retainCurrentTimeHistory!==false;
  cfg.retainTimeGapHistory=cfg.retainTimeGapHistory!==false;
  cfg.retainBackendSwitchHistory=cfg.retainBackendSwitchHistory!==false;
  cfg.splitAssistantReplies=chatNormalizeReplySplitMode(cfg.splitAssistantReplies);
  var trim=chatAutoTrimConfigFrom(cfg);
  cfg.autoTrimEnabled=trim.enabled;
  cfg.autoTrimKeepRounds=trim.keep;
  cfg.autoTrimMinimumRounds=trim.minimum;
  cfg.autoTrimPrefixSilent=trim.prefixSilent;
  cfg.autoTrimRoundLimitEnabled=trim.roundLimitEnabled;
  cfg.autoTrimRoundLimit=trim.roundLimit;
  delete cfg.autoTrimThreshold;
  delete cfg.autoTrimDrop;
  var autoCleanSave=chatAutoCleanConfigFrom(cfg);
  cfg.autoCleanEnabled=autoCleanSave.enabled;
  cfg.autoCleanMode=autoCleanSave.mode;
  cfg.autoCleanRounds=autoCleanSave.rounds;
  cfg.dailyDigestEnabled=cfg.dailyDigestEnabled!==false;
  cfg.digestCycleCount=chatDigestCount(cfg.digestCycleCount);
  delete cfg.dailyDigestRetentionDays;delete cfg.dailyDigestDetailDays;delete cfg.dailyDigestRollupDays;
  cfg.newSessionDigestSyncEnabled=cfg.newSessionDigestSyncEnabled!==false;
  cfg.cacheStrategy=chatNormalizeCacheStrategy(cfg.cacheStrategy);
  cfg.allowFourthCacheBreakpoint=cfg.allowFourthCacheBreakpoint===true;
  cfg.gatewayInternalRetryEnabled=cfg.gatewayInternalRetryEnabled===true;
  cfg.gatewayInternalRetryMax=Math.max(0,Math.min(5,Math.round(Number(cfg.gatewayInternalRetryMax)||0)));
  cfg.costPricing=chatNormalizeCostPricing(cfg.costPricing);
  cfg.costPricingDefaults=chatNormalizeCostDefaults(cfg.costPricingDefaults);
  cfg.recallBoxVisible=cfg.recallBoxVisible!==false;
  try{localStorage.setItem(CHAT_CACHE_STRATEGY_KEY,cfg.cacheStrategy)}catch(e){}
  try{localStorage.setItem(CHAT_CONFIG_KEY,JSON.stringify(cfg))}catch(e){}
}
function chatMergeLiveToggleState(cfg){
  cfg=cfg&&typeof cfg==='object'?cfg:chatLoadConfig();
  var mcp=document.getElementById('chat-use-mcp');
  if(mcp)cfg.useMcp=mcp.checked===true;
  var backendNotice=document.getElementById('chat-backend-switch-notification');
  if(backendNotice)cfg.backendSwitchNotification=backendNotice.checked===true;
  var recall=document.getElementById('chat-recall-enabled');
  if(recall)cfg.recall=recall.checked===true;
  cfg.recallMode=chatRecallModeFromForm(cfg.recallMode);
  cfg.factRecallMode=chatFactRecallModeFromForm(cfg.factRecallMode);
  cfg.recallRecentRounds=chatNormalizeRecallRecentRounds(chatFieldValue('chat-recall-recent-rounds',cfg.recallRecentRounds));
  return cfg;
}
function chatStoreJson(key,value){
  try{
    localStorage.setItem(key,JSON.stringify(value));
    return true;
  }catch(e){
    return false;
  }
}
function chatLimitArray(list,max){
  list=Array.isArray(list)?list:[];
  max=Number(max||0);
  return max>0?list.slice(-max):list.slice();
}
function chatImageId(){
  chatImageSeq+=1;
  return 'img-'+Date.now().toString(36)+'-'+chatImageSeq.toString(36);
}
function chatNormalizeImageMime(mime,dataUrl){
  mime=String(mime||'').trim().toLowerCase();
  if(mime==='image/jpg')mime='image/jpeg';
  if(!mime&&dataUrl){
    var m=String(dataUrl||'').match(/^data:([^;,]+);base64,/i);
    if(m)mime=String(m[1]||'').toLowerCase();
  }
  if(mime==='image/jpg')mime='image/jpeg';
  return /^image\/(jpeg|png|gif|webp)$/i.test(mime)?mime:'';
}
function chatImageFingerprint(dataUrl){
  dataUrl=String(dataUrl||'');
  if(!dataUrl)return '';
  var len=dataUrl.length;
  // JPEG/PNG headers are near-identical across images; sample the tail where real pixel data differs.
  var tail=dataUrl.slice(-64);
  return 'img'+len.toString(36)+'-'+tail.replace(/[^A-Za-z0-9]/g,'').slice(-40);
}
function chatNormalizeImageAttachment(img){
  if(!img||typeof img!=='object')return null;
  var dataUrl=String(img.dataUrl||img.data_url||img.url||img.base64||'').trim();
  var mime=chatNormalizeImageMime(img.mime||img.mimeType||img.media_type,dataUrl);
  if(!mime||!/^data:image\/(jpeg|jpg|png|gif|webp);base64,/i.test(dataUrl))return null;
  return {
    id:String(img.id||img.key||chatImageFingerprint(dataUrl)||chatImageId()).slice(0,96),
    name:String(img.name||img.filename||'图片').slice(0,120),
    mime:mime,
    dataUrl:dataUrl,
    width:Math.max(0,Math.floor(Number(img.width||0)||0)),
    height:Math.max(0,Math.floor(Number(img.height||0)||0)),
    size:Math.max(0,Math.floor(Number(img.size||img.bytes||0)||0))
  };
}
function chatNormalizeImageList(list){
  return (Array.isArray(list)?list:[]).map(chatNormalizeImageAttachment).filter(Boolean).slice(0,CHAT_IMAGE_MAX_COUNT);
}
function chatMessageImages(m){
  return chatNormalizeImageList(m&&m.images);
}
function chatCloneImageListForVersion(list){
  return chatNormalizeImageList(list).map(function(img){
    return {
      id:img.id,
      name:img.name,
      mime:img.mime,
      dataUrl:img.dataUrl,
      width:img.width,
      height:img.height,
      size:img.size
    };
  });
}
function chatNormalizeMessageVersion(v){
  v=v&&typeof v==='object'?v:{};
  return {
    text:String(v.text||''),
    images:chatCloneImageListForVersion(v.images),
    ts:Number(v.ts||v.updated||v.editedAt||0)||0
  };
}
function chatMessageVersionHasContent(v){
  return !!(v&&(String(v.text||'').trim()||chatNormalizeImageList(v.images).length));
}
function chatMessageVersionFromMessage(m){
  return {
    text:String((m&&m.text)||''),
    images:chatCloneImageListForVersion(m&&m.images),
    ts:Number((m&&(m.updated||m.ts))||Date.now())||Date.now()
  };
}
function chatMessageVersionEqual(a,b){
  a=chatNormalizeMessageVersion(a);
  b=chatNormalizeMessageVersion(b);
  return a.text===b.text&&JSON.stringify(a.images)===JSON.stringify(b.images);
}
function chatStoredMessageVersions(m){
  return (Array.isArray(m&&m.versions)?m.versions:[]).map(chatNormalizeMessageVersion).filter(chatMessageVersionHasContent);
}
function chatPrepareMessageVersions(m){
  var versions=chatStoredMessageVersions(m);
  var current=chatMessageVersionFromMessage(m);
  if(!versions.length)versions=[current];
  var idx=Math.floor(Number(m&&m.versionIndex));
  if(idx<0||idx>=versions.length||!chatMessageVersionEqual(versions[idx],current)){
    var found=-1;
    for(var i=0;i<versions.length;i++){
      if(chatMessageVersionEqual(versions[i],current)){found=i;break;}
    }
    if(found>=0)idx=found;
    else{
      versions.push(current);
      idx=versions.length-1;
    }
  }
  return {versions:versions,index:idx};
}
function chatMessageVersionInfo(m){
  var versions=chatStoredMessageVersions(m);
  if(versions.length<=1)return {versions:versions,index:0,total:versions.length};
  var idx=Math.floor(Number(m&&m.versionIndex));
  if(!isFinite(idx)||idx<0||idx>=versions.length){
    var current=chatMessageVersionFromMessage(m);
    idx=versions.findIndex(function(v){return chatMessageVersionEqual(v,current)});
  }
  if(idx<0)idx=versions.length-1;
  return {versions:versions,index:idx,total:versions.length};
}
function chatApplyMessageVersion(m,versions,index){
  if(!m)return;
  versions=(versions||[]).map(chatNormalizeMessageVersion).filter(chatMessageVersionHasContent);
  if(!versions.length)return;
  index=Math.max(0,Math.min(versions.length-1,Math.floor(Number(index)||0)));
  var v=versions[index];
  m.versions=versions;
  m.versionIndex=index;
  m.text=String(v.text||'');
  if(v.images&&v.images.length)m.images=chatCloneImageListForVersion(v.images);
  else delete m.images;
  m.edited=versions.length>1||!!m.edited;
}
function chatResetUserMessageCacheState(m){
  if(!m||m.role!=='user')return;
  m.cacheHit=false;
  delete m.cacheRead;
  delete m.cacheCreate;
  delete m.cacheState;
  delete m.cacheInputTotal;
  delete m.cacheRatio;
}
function chatInvalidateTransportForEdit(){
  var s=chatCurrentSession();
  if(!s)return;
  if((s.transportMessages&&s.transportMessages.length)||s.transportUpdated){
    s.transportMessages=[];
    s.transportUpdated=0;
  }
}
function chatMessageHasContent(m){
  if(!m||typeof m!=='object')return false;
  return !!String(m.text||'').trim()||chatMessageImages(m).length>0;
}
function chatMessageDisplayText(m){
  var text=String((m&&m.text)||'').trim();
  if(text)return text;
  var images=chatMessageImages(m);
  return images.length?'[图片'+(images.length>1?'x'+images.length:'')+']':'';
}
function chatImageContentBlock(img){
  img=chatNormalizeImageAttachment(img);
  if(!img)return null;
  return {
    type:'image_url',
    image_url:{url:img.dataUrl},
    mime_type:img.mime,
    name:img.name||'图片'
  };
}
function chatMessageContentParts(m){
  var parts=[];
  var text=String((m&&m.text)||'').trim();
  if(text)parts.push({type:'text',text:text});
  chatMessageImages(m).forEach(function(img){
    var block=chatImageContentBlock(img);
    if(block)parts.push(block);
  });
  return parts;
}
function chatFlattenMessageImages(list){
  var out=[];
  (Array.isArray(list)?list:[]).forEach(function(m){
    chatMessageImages(m).forEach(function(img){
      if(out.length<CHAT_IMAGE_MAX_COUNT)out.push(img);
    });
  });
  return out;
}
function chatRenderImageGrid(images,opts){
  images=chatNormalizeImageList(images);
  if(!images.length)return '';
  opts=opts||{};
  var mode=opts.edit?'edit':(opts.draft?'draft':'');
  var cls='chat-image-grid count-'+images.length+(mode?' '+mode:'');
  return '<div class="'+cls+'">'+images.map(function(img){
    var title=img.name||'图片';
    var remove='';
    if(opts.draft)remove='<button class="chat-draft-image-remove" type="button" onclick="chatRemoveDraftImage(\''+escAttr(img.id)+'\')" title="移除图片">×</button>';
    if(opts.edit)remove='<button class="chat-edit-image-remove" type="button" onclick="chatRemoveEditImage(\''+escAttr(img.id)+'\')" title="删除图片">×</button>';
    var ratio=(img.width>0&&img.height>0)?(' style="--ck-image-ratio:'+img.width+'/'+img.height+'"'):'';
    var viewable=opts.draft||opts.edit?'':' viewable';
    var viewAttrs=viewable?' role="button" tabindex="0" aria-label="查看原图"':'';
    return '<div class="chat-image-thumb'+viewable+'"'+ratio+' title="'+escAttr(title)+'"'+viewAttrs+'><img src="'+escAttr(img.dataUrl)+'" alt="'+escAttr(title)+'" loading="lazy">'+remove+'</div>';
  }).join('')+'</div>';
}
function chatTextByteLength(text){
  text=String(text==null?'':text);
  if(typeof TextEncoder==='function')return new TextEncoder().encode(text).length;
  try{return unescape(encodeURIComponent(text)).length}catch(e){return text.length}
}
function chatFileTypeMeta(name){
  var value=String(name||'').toLowerCase();
  var ext=(value.match(/\.([a-z0-9+#-]{1,12})$/)||[])[1]||'';
  var codeExt={js:1,jsx:1,ts:1,tsx:1,py:1,java:1,c:1,cc:1,cpp:1,h:1,hpp:1,go:1,rs:1,rb:1,php:1,swift:1,kt:1,kts:1,sql:1,sh:1,bash:1,bat:1,ps1:1};
  var configExt={yaml:1,yml:1,toml:1,ini:1,conf:1,env:1};
  var markupExt={html:1,htm:1,css:1,scss:1,less:1,xml:1,svg:1};
  var tone='text';
  if(ext==='md'||ext==='markdown')tone='markdown';
  else if(ext==='json'||ext==='jsonl'||ext==='csv'||ext==='tsv')tone='data';
  else if(codeExt[ext])tone='code';
  else if(configExt[ext])tone='config';
  else if(markupExt[ext])tone='markup';
  var label=ext?ext.toUpperCase():'TXT';
  if(label.length>5)label=label.slice(0,5);
  return {ext:ext,label:label,tone:tone,typeName:ext?ext.toUpperCase():'TEXT'};
}
function chatNormalizeTaggedFileContent(raw){
  var content=String(raw==null?'':raw);
  if(content.indexOf('\r\n')===0)content=content.slice(2);
  else if(content.charAt(0)==='\n')content=content.slice(1);
  if(content.slice(-2)==='\r\n')content=content.slice(0,-2);
  else if(content.slice(-1)==='\n')content=content.slice(0,-1);
  return content;
}
function chatParseTaggedFileMessage(raw){
  var source=String(raw==null?'':raw).trim();
  var parts=[],files=[],cursor=0,m,re=/\[文件[：:]([^\]\r\n]+)\]([\s\S]*?)\[\/文件\]/g;
  while((m=re.exec(source))){
    if(m.index>cursor){
      var before=source.slice(cursor,m.index).replace(/^(?:\r?\n)+/,'').replace(/(?:\r?\n)+$/,'');
      if(before)parts.push({type:'text',text:before});
    }
    var file={name:String(m[1]||'').trim()||'未命名文件',content:chatNormalizeTaggedFileContent(m[2])};
    file.size=chatTextByteLength(file.content);
    file.type=chatFileTypeMeta(file.name);
    files.push(file);
    parts.push({type:'file',file:file,index:files.length-1});
    cursor=re.lastIndex;
  }
  if(!files.length)return null;
  if(cursor<source.length){
    var after=source.slice(cursor).replace(/^(?:\r?\n)+/,'').replace(/(?:\r?\n)+$/,'');
    if(after)parts.push({type:'text',text:after});
  }
  return {parts:parts,files:files};
}
function chatMessageFileCount(text){
  var parsed=chatParseTaggedFileMessage(text);
  return parsed?parsed.files.length:0;
}
function chatFileIconHtml(meta){
  return '<span class="chat-file-icon '+escAttr(meta.tone)+'" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4"/></svg><span>'+esc(meta.label)+'</span></span>';
}
function chatRenderFileCard(file,ctx){
  file=file||{};
  var meta=file.type||chatFileTypeMeta(file.name);
  var name=String(file.name||'未命名文件');
  var content=String(file.content||'');
  var messageIndex=ctx&&Number.isFinite(ctx.messageIndex)?String(ctx.messageIndex):'';
  var fileIndex=ctx&&Number.isFinite(ctx.fileIndex)?String(ctx.fileIndex):'';
  var attrs=(messageIndex!==''?' data-message-index="'+messageIndex+'"':'')+(fileIndex!==''?' data-file-index="'+fileIndex+'"':'');
  return '<div class="chat-file-card '+escAttr(meta.tone)+'"'+attrs+'>'+
    '<div class="chat-file-head">'+
      '<button class="chat-file-toggle" type="button" aria-expanded="false" title="展开文件内容">'+
        chatFileIconHtml(meta)+
        '<span class="chat-file-main"><b>'+esc(name)+'</b><small>'+esc(meta.typeName+' · '+chatFileSizeLabel(file.size))+'</small></span>'+
        '<span class="chat-file-chevron" aria-hidden="true">⌄</span>'+
      '</button>'+
      '<button class="chat-file-copy" type="button" title="复制文件全部内容" aria-label="复制 '+escAttr(name)+' 的全部内容">复制</button>'+
    '</div>'+
    '<div class="chat-file-content" hidden><pre><code>'+chatEsc(content)+'</code></pre></div>'+
  '</div>';
}
function chatInsertPunctuationWbrHtml(html){
  var s=String(html==null?'':html);
  if(!s)return '';
  // Preserve CJK kinsoku for a single punctuation mark while letting runs of
  // consecutive punctuation (e.g. "了！！！！！！！") wrap without pulling the whole run
  // to the next line and leaving a wide blank gap inside the bubble.
  return s.replace(
    /<[^>]+>|&(?:#\d+|#x[\da-fA-F]+|[a-zA-Z]+);|([！？。，、；：～!?,.;:~）)】》」』〉｝”’\)\]])(?=[！？。，、；：～!?,.;:~）)】》」』〉｝”’\)\]])|([…—]{2})(?=[…—]{2})/g,
    function(m,p,pair){return p?(p+'<wbr>'):(pair?(pair+'<wbr>'):m);}
  );
}
function chatRenderTaggedFileMessage(raw,mode,ctx){
  var parsed=chatParseTaggedFileMessage(raw);
  if(!parsed)return null;
  ctx=ctx||{};
  var html='<div class="chat-file-message">';
  parsed.parts.forEach(function(part){
    if(part.type==='file')html+=chatRenderFileCard(part.file,{messageIndex:ctx.messageIndex,fileIndex:part.index});
    else if(part.text){
      if(mode==='assistant')html+='<div class="chat-file-text chat-md">'+chatRenderMarkdown(part.text)+'</div>';
      else html+='<span class="chat-file-text chat-user-text">'+chatInsertPunctuationWbrHtml(esc(part.text))+'</span>';
    }
  });
  return html+'</div>';
}
function chatRenderUserMessageContent(m,messageIndex){
  var text=String((m&&m.text)||'').trim();
  var images=chatMessageImages(m);
  var html='';
  if(images.length)html+=chatRenderImageGrid(images);
  var tagged=chatRenderTaggedFileMessage(text,'user',{messageIndex:messageIndex});
  if(tagged!==null)html+=tagged;
  else if(text)html+='<span class="chat-user-text">'+chatInsertPunctuationWbrHtml(esc(text))+'</span>';
  return html;
}
function chatRenderDraftImages(){
  var wrap=document.getElementById('chat-draft-images');
  if(!wrap)return;
  var images=chatNormalizeImageList(chatDraftImages);
  chatDraftImages.splice.apply(chatDraftImages,[0,chatDraftImages.length].concat(images));
  if(!images.length){
    wrap.hidden=true;
    wrap.innerHTML='';
  }else{
    wrap.hidden=false;
    wrap.innerHTML=chatRenderImageGrid(images,{draft:true});
  }
  chatLayoutCompose({force:true});
}
function chatRemoveDraftImage(id){
  id=String(id||'');
  chatDraftImages=chatNormalizeImageList(chatDraftImages).filter(function(img){return img.id!==id});
  chatRenderDraftImages();
}
function chatRenderEditImages(){
  var wrap=document.getElementById('chat-edit-images');
  if(!wrap)return;
  var images=chatNormalizeImageList(chatEditingImages);
  chatEditingImages.splice.apply(chatEditingImages,[0,chatEditingImages.length].concat(images));
  if(chatEditingIndex<0||!images.length){
    wrap.hidden=true;
    wrap.innerHTML='';
  }else{
    wrap.hidden=false;
    wrap.innerHTML=chatRenderImageGrid(images,{edit:true});
  }
  chatLayoutCompose({force:true});
}
function chatRemoveEditImage(id){
  id=String(id||'');
  if(chatEditingIndex<0)return;
  chatEditingImages=chatNormalizeImageList(chatEditingImages).filter(function(img){return img.id!==id});
  chatRenderEditImages();
}
var chatImageViewerState={scale:1,x:0,y:0,dragging:false,startX:0,startY:0,baseX:0,baseY:0};
function chatEnsureImageViewer(){
  var el=document.getElementById('chat-image-viewer');
  if(el)return el;
  el=document.createElement('div');
  el.id='chat-image-viewer';
  el.className='chat-image-viewer';
  el.hidden=true;
  el.innerHTML='<div class="chat-image-viewer-stage"><img alt="原图"><div class="chat-image-viewer-controls"><button type="button" data-zoom="-1" title="缩小">−</button><button type="button" data-zoom="1" title="放大">＋</button><button type="button" data-close="1" title="关闭">×</button></div></div>';
  document.body.appendChild(el);
  el.addEventListener('click',function(e){
    if(e.target===el||e.target.getAttribute('data-close'))chatCloseImageViewer();
    var zoom=e.target.getAttribute&&e.target.getAttribute('data-zoom');
    if(zoom)chatImageViewerZoom(Number(zoom)>0?0.2:-0.2);
  });
  el.addEventListener('wheel',function(e){
    if(el.hidden)return;
    e.preventDefault();
    chatImageViewerZoom(e.deltaY<0?0.12:-0.12);
  },{passive:false});
  var img=el.querySelector('img');
  img.addEventListener('pointerdown',function(e){
    chatImageViewerState.dragging=true;
    chatImageViewerState.startX=e.clientX;
    chatImageViewerState.startY=e.clientY;
    chatImageViewerState.baseX=chatImageViewerState.x;
    chatImageViewerState.baseY=chatImageViewerState.y;
    try{img.setPointerCapture(e.pointerId)}catch(_e){}
  });
  img.addEventListener('pointermove',function(e){
    if(!chatImageViewerState.dragging)return;
    chatImageViewerState.x=chatImageViewerState.baseX+e.clientX-chatImageViewerState.startX;
    chatImageViewerState.y=chatImageViewerState.baseY+e.clientY-chatImageViewerState.startY;
    chatApplyImageViewerTransform();
  });
  function stopDrag(){chatImageViewerState.dragging=false}
  img.addEventListener('pointerup',stopDrag);
  img.addEventListener('pointercancel',stopDrag);
  return el;
}
function chatApplyImageViewerTransform(){
  var el=document.getElementById('chat-image-viewer');
  var img=el?el.querySelector('img'):null;
  if(!img)return;
  img.style.transform='translate3d('+chatImageViewerState.x+'px,'+chatImageViewerState.y+'px,0) scale('+chatImageViewerState.scale+')';
}
function chatOpenImageViewer(src,title){
  if(!src)return;
  var el=chatEnsureImageViewer();
  var img=el.querySelector('img');
  chatImageViewerState={scale:1,x:0,y:0,dragging:false,startX:0,startY:0,baseX:0,baseY:0};
  img.src=src;
  img.alt=title||'原图';
  el.hidden=false;
  document.body.classList.add('chat-image-viewing');
  chatApplyImageViewerTransform();
}
function chatCloseImageViewer(){
  var el=document.getElementById('chat-image-viewer');
  if(!el)return;
  el.hidden=true;
  document.body.classList.remove('chat-image-viewing');
  var img=el.querySelector('img');
  if(img)img.removeAttribute('src');
}
function chatImageViewerZoom(delta){
  chatImageViewerState.scale=Math.max(0.5,Math.min(4,chatImageViewerState.scale+delta));
  chatApplyImageViewerTransform();
}
function chatTakeDraftImages(){
  var images=chatNormalizeImageList(chatDraftImages);
  chatDraftImages=[];
  chatRenderDraftImages();
  return images;
}
function chatFileId(){
  chatFileSeq+=1;
  return 'file-'+Date.now().toString(36)+'-'+chatFileSeq.toString(36);
}
function chatFileSizeLabel(bytes){
  bytes=Math.max(0,Number(bytes)||0);
  if(bytes<1024)return bytes+' B';
  if(bytes<1024*1024)return (bytes/1024).toFixed(bytes>=10240?0:1)+' KB';
  return (bytes/(1024*1024)).toFixed(bytes>=10*1024*1024?0:1)+' MB';
}
function chatNormalizeFileAttachment(file){
  if(!file||typeof file!=='object')return null;
  var content=String(file.content==null?'':file.content);
  var size=Math.max(0,Math.floor(Number(file.size||0)||0));
  return {
    id:String(file.id||chatFileId()).slice(0,96),
    name:String(file.name||file.filename||'未命名文件').replace(/[\r\n]/g,' ').slice(0,240),
    size:size,
    content:content,
    oversized:size>CHAT_FILE_WARNING_BYTES
  };
}
function chatNormalizeFileList(list){
  return (Array.isArray(list)?list:[]).map(chatNormalizeFileAttachment).filter(Boolean);
}
function chatFormatFileBlock(file){
  file=chatNormalizeFileAttachment(file);
  if(!file)return '';
  return '[文件：'+file.name+']\n'+file.content+'\n[/文件]';
}
function chatComposeFileText(text,files){
  var parts=[];
  text=String(text||'').trim();
  if(text)parts.push(text);
  chatNormalizeFileList(files).forEach(function(file){
    var block=chatFormatFileBlock(file);
    if(block)parts.push(block);
  });
  return parts.join('\n\n');
}
function chatRenderDraftFiles(){
  var wrap=document.getElementById('chat-draft-files');
  if(!wrap)return;
  var files=chatNormalizeFileList(chatDraftFiles);
  chatDraftFiles.splice.apply(chatDraftFiles,[0,chatDraftFiles.length].concat(files));
  if(!files.length){
    wrap.hidden=true;
    wrap.innerHTML='';
  }else{
    wrap.hidden=false;
    wrap.innerHTML=files.map(function(file){
      var warning=file.oversized||file.size>CHAT_FILE_WARNING_BYTES;
      return '<div class="chat-draft-file'+(warning?' is-oversized':'')+'" title="'+escAttr(file.name)+'">'+
        '<span class="chat-draft-file-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4M8.5 12h7M8.5 15.5h5"/></svg></span>'+
        '<span class="chat-draft-file-main"><b>'+esc(file.name)+'</b><small>'+esc(chatFileSizeLabel(file.size))+(warning?' · 文件较大':'')+'</small></span>'+
        '<button class="chat-draft-file-remove" type="button" onclick="chatRemoveDraftFile(\''+escAttr(file.id)+'\')" aria-label="删除文件 '+escAttr(file.name)+'" title="删除文件">×</button>'+
        '</div>';
    }).join('');
  }
  chatLayoutCompose({force:true});
}
function chatRemoveDraftFile(id){
  id=String(id||'');
  chatDraftFiles=chatNormalizeFileList(chatDraftFiles).filter(function(file){return file.id!==id});
  chatRenderDraftFiles();
}
function chatTakeDraftFiles(){
  var files=chatNormalizeFileList(chatDraftFiles);
  chatDraftFiles=[];
  chatRenderDraftFiles();
  return files;
}
function chatReadTextFile(file){
  return new Promise(function(resolve,reject){
    var reader=new FileReader();
    reader.onload=function(){
      try{
        var bytes=new Uint8Array(reader.result||new ArrayBuffer(0));
        var decoder=new TextDecoder('utf-8',{fatal:true});
        var content=decoder.decode(bytes);
        if(content.charCodeAt(0)===0xFEFF)content=content.slice(1);
        var controls=0;
        for(var i=0;i<content.length;i++){
          var code=content.charCodeAt(i);
          if(code===0||(code<32&&code!==9&&code!==10&&code!==13&&code!==12))controls++;
        }
        if(content.indexOf('\0')>=0||(controls>0&&controls>Math.max(4,Math.floor(content.length*.02))))throw new Error('不支持该文件格式');
        resolve(chatNormalizeFileAttachment({id:chatFileId(),name:file.name,size:file.size,content:content}));
      }catch(err){reject(err&&err.message==='不支持该文件格式'?err:new Error('不支持该文件格式'))}
    };
    reader.onerror=function(){reject(new Error('不支持该文件格式'))};
    reader.onabort=function(){reject(new Error('不支持该文件格式'))};
    reader.readAsArrayBuffer(file);
  });
}
function chatPickFiles(){
  if(chatSending||chatFileReadingCount>0)return;
  var input=document.getElementById('chat-file-input');
  if(!input)return;
  chatTogglePlus(false);
  input.click();
}
async function chatOnFilesSelected(e){
  var input=e&&e.target;
  var files=Array.prototype.slice.call((input&&input.files)||[]).filter(Boolean);
  if(input)input.value='';
  if(!files.length)return;
  chatFileReadingCount+=1;
  var targetFiles=chatDraftFiles,sessionContext=chatActiveSessionId,sessionEpoch=chatAttachmentSessionEpoch;
  chatSetStatus('正在读取文件...');
  var added=0,oversized=0,dropped=0,rejected=[];
  for(var i=0;i<files.length;i++){
    try{
      var file=await chatReadTextFile(files[i]);
      if(!file)continue;
      if(chatActiveSessionId!==sessionContext||chatAttachmentSessionEpoch!==sessionEpoch||chatDraftFiles!==targetFiles){dropped+=1;continue;}
      chatDraftFiles.push(file);
      added+=1;
      if(file.size>CHAT_FILE_WARNING_BYTES)oversized+=1;
      chatRenderDraftFiles();
    }catch(err){
      rejected.push((files[i]&&files[i].name)||'该文件');
    }
  }
  chatFileReadingCount=Math.max(0,chatFileReadingCount-1);
  chatRenderDraftFiles();
  chatSetStatus();
  if(rejected.length){
    var rejectedLabel=rejected.slice(0,3).join('、')+(rejected.length>3?' 等 '+rejected.length+' 个文件':'');
    toast(rejectedLabel+'：不支持该文件格式'+(oversized?'\n文件过大，建议精简后再上传':''),5000);
  }
  else if(dropped)toast(dropped+' 个文件因切换窗口或清空附件已取消');
  else if(oversized)toast('文件过大，建议精简后再上传');
  else if(added)toast('已添加 '+added+' 个文件');
}
function chatReadFileAsDataUrl(file){
  return new Promise(function(resolve,reject){
    var reader=new FileReader();
    reader.onload=function(){resolve(String(reader.result||''))};
    reader.onerror=function(){reject(reader.error||new Error('读取图片失败'))};
    reader.onabort=function(){reject(new Error('图片读取已取消'))};
    reader.readAsDataURL(file);
  });
}
function chatLoadImageFromDataUrl(dataUrl){
  return new Promise(function(resolve,reject){
    var img=new Image();
    img.onload=function(){if(img.naturalWidth&&img.naturalHeight)resolve(img);else reject(new Error('图片没有可读取的画面'))};
    img.onerror=function(){reject(new Error('图片解码失败'))};
    img.src=dataUrl;
  });
}
function chatIsImageFile(file){
  if(!file)return false;
  var type=String(file.type||'').toLowerCase();
  return !type||type==='application/octet-stream'||/^image\//.test(type);
}
function chatReadImageMime(file){
  return new Promise(function(resolve,reject){
    var reader=new FileReader();
    reader.onload=function(){
      var b=new Uint8Array(reader.result||new ArrayBuffer(0)),s=String.fromCharCode.apply(null,b);
      if(b[0]===255&&b[1]===216&&b[2]===255)return resolve('image/jpeg');
      if(s.slice(0,8)==='\x89PNG\r\n\x1a\n')return resolve('image/png');
      if(/^GIF8[79]a/.test(s))return resolve('image/gif');
      if(s.slice(0,4)==='RIFF'&&s.slice(8,12)==='WEBP')return resolve('image/webp');
      if(s.slice(0,2)==='BM')return resolve('image/bmp');
      if(s.slice(0,4)==='II*\x00'||s.slice(0,4)==='MM\x00*')return resolve('image/tiff');
      if(s.slice(4,8)==='ftyp'){
        if(/avif|avis/.test(s.slice(8)))return resolve('image/avif');
        if(/heic|heix|hevc|hevx|heim|heis|mif1|msf1/.test(s.slice(8)))return resolve('image/heic');
      }
      var type=String(file.type||'').toLowerCase();
      resolve(/^image\//.test(type)?type:'');
    };
    reader.onerror=function(){reject(new Error('读取图片失败，请重新从相册选择'))};
    reader.onabort=function(){reject(new Error('图片读取已取消'))};
    reader.readAsArrayBuffer(file.slice(0,64));
  });
}
async function chatLoadImageFile(file,mime){
  var blob=mime&&mime!==file.type?new Blob([file],{type:mime}):file;
  var objectUrl='';
  // Decode the file directly first, without another full-size base64 copy.
  if(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function'){
    try{
      objectUrl=URL.createObjectURL(blob);
      return await chatLoadImageFromDataUrl(objectUrl);
    }catch(e){}
    finally{if(objectUrl)URL.revokeObjectURL(objectUrl)}
  }
  if(typeof createImageBitmap==='function'){
    try{return await createImageBitmap(blob,{imageOrientation:'from-image'})}catch(e){}
  }
  try{return await chatLoadImageFromDataUrl(await chatReadFileAsDataUrl(blob))}catch(e){}
  if(/hei[cf]/i.test(mime)||/\.hei[cf]$/i.test(String(file.name||'')))throw new Error('当前浏览器无法读取这张 HEIC/HEIF 照片，请在相册中导出为 JPEG 后再选择');
  throw new Error('这张图片无法读取，请重新从相册选择；若仍失败，请保存为 JPEG 或 PNG 后再发送');
}
function chatCanvasEncodeLoadedImage(img,maxDim,quality){
  var w=Math.max(1,Number(img.naturalWidth||img.width||0)||1);
  var h=Math.max(1,Number(img.naturalHeight||img.height||0)||1);
  var scale=Math.min(1,Number(maxDim||CHAT_IMAGE_MAX_DIMENSION)/Math.max(w,h));
  var tw=Math.max(1,Math.round(w*scale));
  var th=Math.max(1,Math.round(h*scale));
  var canvas=document.createElement('canvas');
  canvas.width=tw;
  canvas.height=th;
  var ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('图片处理内存不足，请关闭其他页面后重试');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,tw,th);
  ctx.drawImage(img,0,0,tw,th);
  return {dataUrl:canvas.toDataURL('image/jpeg',quality),width:tw,height:th};
}
async function chatEncodeImageFile(file){
  if(!chatIsImageFile(file))throw new Error('只能选择图片');
  if(Number(file.size||0)>CHAT_IMAGE_MAX_SOURCE_BYTES)throw new Error('图片太大');
  if(!Number(file.size||0))throw new Error('图片内容为空，请重新从相册选择');
  var mime=await chatReadImageMime(file);
  if(!mime)throw new Error('不支持的图片格式');
  var img=await chatLoadImageFile(file,mime);
  try{
    if(mime==='image/gif'){
      var source=await chatReadFileAsDataUrl(new Blob([file],{type:mime}));
      if(source.length>CHAT_IMAGE_MAX_DATA_URL_CHARS)throw new Error('GIF 太大');
      return chatNormalizeImageAttachment({id:chatImageId(),name:file.name,mime:mime,dataUrl:source,size:file.size,width:img.naturalWidth||img.width,height:img.naturalHeight||img.height});
    }
    var maxDim=CHAT_IMAGE_MAX_DIMENSION;
    var quality=CHAT_IMAGE_JPEG_QUALITY;
    var encoded=null;
    for(var attempt=0;attempt<4;attempt++){
      encoded=chatCanvasEncodeLoadedImage(img,maxDim,quality);
      if(encoded.dataUrl.length<=CHAT_IMAGE_MAX_DATA_URL_CHARS)break;
      maxDim=Math.max(960,Math.round(maxDim*.76));
      quality=Math.max(.72,quality-.06);
    }
    if(!encoded||!/^data:image\/jpeg;base64,/.test(encoded.dataUrl)||encoded.dataUrl.length>CHAT_IMAGE_MAX_DATA_URL_CHARS)throw new Error('图片压缩失败，请重新选择或缩小图片后再发送');
    return chatNormalizeImageAttachment({
      id:chatImageId(),
      name:file.name,
      mime:'image/jpeg',
      dataUrl:encoded.dataUrl,
      width:encoded.width,
      height:encoded.height,
      size:file.size
    });
  }finally{
    if(typeof img.close==='function')img.close();
    else img.src='';
  }
}
function chatPickImages(){
  if(chatSending||chatImageEncodingCount>0)return;
  var input=document.getElementById('chat-image-input');
  if(!input)return;
  chatTogglePlus(false);
  input.click();
}
function chatTakePhoto(){
  if(chatSending||chatImageEncodingCount>0)return;
  var input=document.getElementById('chat-camera-input');
  if(!input)return;
  chatTogglePlus(false);
  input.click();
}
async function chatOnImageFilesSelected(e){
  var input=e&&e.target;
  var files=Array.prototype.slice.call((input&&input.files)||[]);
  var selectedFirst=files[0];
  if(!files.length)return;
  var editing=chatEditingIndex>=0;
  var editContext=editing?chatEditingIndex:-1;
  var sessionContext=chatActiveSessionId,sessionEpoch=chatAttachmentSessionEpoch;
  var targetImages=editing?chatEditingImages:chatDraftImages;
  var room=CHAT_IMAGE_MAX_COUNT-chatNormalizeImageList(targetImages).length;
  if(room<=0){
    if(input)input.value='';
    toast('最多选择 '+CHAT_IMAGE_MAX_COUNT+' 张图片');
    return;
  }
  files=files.filter(chatIsImageFile).slice(0,room);
  if(!files.length){
    if(input)input.value='';
    toast('只能选择图片');
    return;
  }
  chatImageEncodingCount+=1;
  chatSetStatus('正在处理图片...');
  var added=0,dropped=0;
  for(var i=0;i<files.length;i++){
    try{
      var img=await chatEncodeImageFile(files[i]);
      if(!img)continue;
      // 编码是异步的：编码完成时用户可能已退出/切换编辑上下文，避免把图片塞进错误的目标。
      var stillEditing=chatEditingIndex>=0&&chatEditingIndex===editContext;
      if(chatActiveSessionId!==sessionContext||chatAttachmentSessionEpoch!==sessionEpoch||targetImages!==(editing?chatEditingImages:chatDraftImages)){dropped+=1;continue;}
      if(editing&&!stillEditing){dropped+=1;continue;}
      if(!editing&&chatEditingIndex>=0){dropped+=1;continue;}
      if(targetImages.length>=CHAT_IMAGE_MAX_COUNT){dropped+=1;continue;}
      if(editing)chatEditingImages.push(img);
      else chatDraftImages.push(img);
      added+=1;
      if(editing)chatRenderEditImages();
      else chatRenderDraftImages();
    }catch(err){
      toast((files[i]&&files[i].name?files[i].name+'：':'')+((err&&err.message)||'图片处理失败'));
    }
  }
  // Keep picked files attached until decoding ends; do not clear a newer selection.
  if(input&&input.files&&input.files[0]===selectedFirst)input.value='';
  chatImageEncodingCount=Math.max(0,chatImageEncodingCount-1);
  if(chatEditingIndex>=0)chatRenderEditImages();
  else chatRenderDraftImages();
  chatSetStatus();
  if(dropped)toast(added?('已添加 '+added+' 张，'+dropped+' 张因切换已取消'):(dropped+' 张图片因切换消息已取消'));
  else if(added)toast('已添加 '+added+' 张图片');
}
function chatIndexedDbSupported(){
  return typeof indexedDB!=='undefined';
}
function chatNormalizeSession(s){
  s=s&&typeof s==='object'?s:{};
  var id=String(s.id||chatSessionId());
  var created=Number(s.created||Date.now())||Date.now();
  var updated=Number(s.updated||created)||created;
  return {
    id:id,
    folderId:String(s.folderId||''),
    title:String(s.title||'未命名对话').slice(0,80),
    created:created,
    updated:updated,
    messages:Array.isArray(s.messages)?s.messages.slice():[],
    transportMessages:Array.isArray(s.transportMessages)?s.transportMessages.slice():[],
    transportUpdated:Number(s.transportUpdated||0)||0,
    lastChatActivityAt:Number(s.lastChatActivityAt)||0,
    timeReminderRoundCount:Number(s.timeReminderRoundCount)||0,
    replyDraft:s.replyDraft||null,
    dailyDigests:chatDailyDigestNormalize(s.dailyDigests),
    digestCycleMigration:s.digestCycleMigration||null,
    digestRollup:chatNormalizeDigestRollup(s.digestRollup),
    digestWork:chatDigestNormalizeWork(s.digestWork),
    digestOmittedCovered:chatDigestOmittedCoverage(s.digestOmittedCovered),
    digestCheckedDay:String(s.digestCheckedDay||''),
    digestRetryAfter:Number(s.digestRetryAfter)||0,
    digestPending:Array.isArray(s.digestPending)?s.digestPending:[],
    digestRemote:s.digestRemote||null,
    digestPreparingBase:s.digestPreparingBase||null,
    digestStaged:s.digestStaged||null,
    digestManualTrim:s.digestManualTrim||null,
    digestModelRun:s.digestModelRun||null,
    digestAutoArm:s.digestAutoArm||null,
    digestAutoArmTry:s.digestAutoArmTry||null,
    digestAutoSetting:s.digestAutoSetting||null,
    digestServerTrim:s.digestServerTrim||null,
    digestManualCompleted:s.digestManualCompleted||null,
    digestLastSync:s.digestLastSync||null,
    digestRecoveryCancelled:s.digestRecoveryCancelled||null,
    digestSettingsRequest:s.digestSettingsRequest||null,
    nativeThinkingCleanedAt:Number(s.nativeThinkingCleanedAt)||0,
    nativeThinkingSyncPending:Number(s.nativeThinkingSyncPending)||0,
    wakeEnabled:s.wakeEnabled===true,
    wakeSyncAt:Number(s.wakeSyncAt)||0,
    digestTrimDecision:s.digestTrimDecision||null,
    digestTransportEpoch:s.digestTransportEpoch||null,
    digestTransportSourceAt:Number(s.digestTransportSourceAt)||0,
    digestActivePack:s.digestActivePack||null,
    digestReadyTrims:Array.isArray(s.digestReadyTrims)?s.digestReadyTrims:[],
    digestRemoteConflict:s.digestRemoteConflict||null,
    digestManualPending:s.digestManualPending||null,
    digestSettingsPending:s.digestSettingsPending||null,
    digestSchedule:s.digestSchedule||null,
    latestRecall:s.latestRecall&&typeof s.latestRecall==='object'?JSON.parse(JSON.stringify(s.latestRecall)):null,
    apiProviderId:String(s.apiProviderId||'').trim(),
    apiModel:String(s.apiModel||'').trim(),
    trimOverrideEnabled:s.trimOverrideEnabled===true,
    trimConfig:chatNormalizeAutoTrimConfig(s.trimConfig),
    cacheRebuildPending:s.cacheRebuildPending===true,
    trimRetryAfter:Number(s.trimRetryAfter||0)||0,
    cacheFullCreatedAt:Number(s.cacheFullCreatedAt||0)||0,
    cacheFullCreateTokens:Number(s.cacheFullCreateTokens||0)||0,
    cacheLastReadAt:Number(s.cacheLastReadAt||0)||0,
    cacheLastReadTokens:Number(s.cacheLastReadTokens||0)||0,
    cacheGeneration:Number(s.cacheGeneration||0)||0,
    systemPromptCacheStrategy:String(s.systemPromptCacheStrategy||''),
    systemPromptCacheRequestedAt:Number(s.systemPromptCacheRequestedAt)||0,
    systemPromptCacheUntil:Number(s.systemPromptCacheUntil)||0,
    // 上一次（手动或自动）清理召回与图片时的真实轮号，按轮自动清理的基线。
    autoCleanLastRound:Number(s.autoCleanLastRound||0)||0,
    // 上一次清理时对应的缓存活动时间，按缓存过期自动清理的基线。
    autoCleanLastCacheActivityAt:Number(s.autoCleanLastCacheActivityAt||0)||0,
    firstUserText:String(s.firstUserText||'').slice(0,3000),
    firstUserTs:Number(s.firstUserTs||0)||0
  };
}
function chatOpenIndexedDb(){
  if(!chatIndexedDbSupported()){
    chatIndexedDbFailed=true;
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if(chatDb)return Promise.resolve(chatDb);
  if(chatDbOpenPromise)return chatDbOpenPromise;
  chatDbOpenPromise=new Promise(function(resolve,reject){
    var req;
    try{
      req=indexedDB.open(CHAT_INDEXEDDB_NAME,CHAT_INDEXEDDB_VERSION);
    }catch(e){
      chatIndexedDbFailed=true;
      reject(e);
      return;
    }
    req.onupgradeneeded=function(){
      var db=req.result;
      if(!db.objectStoreNames.contains(CHAT_INDEXEDDB_SESSION_STORE)){
        var store=db.createObjectStore(CHAT_INDEXEDDB_SESSION_STORE,{keyPath:'id'});
        try{store.createIndex('updated','updated',{unique:false})}catch(e){}
      }
    };
    req.onsuccess=function(){
      chatDb=req.result;
      chatDb.onversionchange=function(){
        try{chatDb.close()}catch(e){}
        chatDb=null;
        chatDbOpenPromise=null;
      };
      resolve(chatDb);
    };
    req.onerror=function(){
      reject(req.error||new Error('IndexedDB open failed'));
    };
    req.onblocked=function(){
      chatIndexedDbFailed=true;
      reject(new Error('IndexedDB upgrade blocked'));
    };
  });
  return chatDbOpenPromise.catch(function(err){
    chatDbOpenPromise=null;
    throw err;
  });
}
function chatLoadSessionsFromIndexedDb(){
  return chatOpenIndexedDb().then(function(db){
    return new Promise(function(resolve,reject){
      var tx=db.transaction(CHAT_INDEXEDDB_SESSION_STORE,'readonly');
      var store=tx.objectStore(CHAT_INDEXEDDB_SESSION_STORE);
      var req=store.getAll();
      req.onsuccess=function(){
        var list=(req.result||[]).map(chatNormalizeSession).filter(function(s){
          return s&&s.id&&!chatDeletedSessionIds[s.id];
        });
        list.sort(function(a,b){return (b.updated||0)-(a.updated||0)});
        resolve(list);
      };
      req.onerror=function(){reject(req.error||new Error('IndexedDB read failed'))};
    });
  });
}
function chatSaveSessionsToIndexedDb(snapshot,partial){
  if(!chatIndexedDbSupported()||chatIndexedDbFailed)return;
  // 权威存储写入门闩：全量加载完成前禁止写 IndexedDB，
  // 否则启动 race 窗口内的自动保存会用 localStorage 40 条摘要覆盖并删除全量历史。
  if(!chatSessionsReady){
    chatPendingIdbSave=true;
    return;
  }
  snapshot=(snapshot||chatSessionStorageData(CHAT_MAX_SESSIONS,CHAT_MAX_VISIBLE_MESSAGES,CHAT_MAX_TRANSPORT_MESSAGES)).map(chatNormalizeSession);
  // Serialize snapshots, including writes queued while the database is opening.
  // A newer checkpoint must never be overtaken by an older pending snapshot.
  var prior=chatSaveSessionsToIndexedDb.pending||Promise.resolve();
  var save=prior.catch(function(){}).then(function(){return chatOpenIndexedDb()}).then(function(db){
    return new Promise(function(resolve,reject){
      var keep={};
      snapshot.forEach(function(s){keep[s.id]=true});
      var tx=db.transaction(CHAT_INDEXEDDB_SESSION_STORE,'readwrite');
      var store=tx.objectStore(CHAT_INDEXEDDB_SESSION_STORE);
      snapshot.forEach(function(s){store.put(s)});
      if(!partial){
      var keysReq=store.getAllKeys();
      keysReq.onsuccess=function(){
        (keysReq.result||[]).forEach(function(id){
          if(!keep[id])store.delete(id);
        });
      };
      }
      tx.oncomplete=function(){resolve()};
      tx.onerror=function(){reject(tx.error||new Error('IndexedDB write failed'))};
      tx.onabort=function(){reject(tx.error||new Error('IndexedDB write aborted'))};
    });
  }).catch(function(e){
    chatIndexedDbFailed=true;
    if(window.console&&console.warn)console.warn('[CK chat] IndexedDB save failed:',e);
    chatNotifyPersistenceDegraded();
    chatSaveSessions();
  });
  chatSaveSessionsToIndexedDb.pending=save;
  return save;
}
function chatFieldValue(id,fallback){
  var el=document.getElementById(id);
  return el?el.value:fallback;
}
function chatFieldChecked(id,fallback){
  var el=document.getElementById(id);
  return el?el.checked:!!fallback;
}
function chatSetFieldValue(id,value){
  var el=document.getElementById(id);
  if(el)el.value=value;
}
function chatSetFieldChecked(id,value){
  var el=document.getElementById(id);
  if(el)el.checked=!!value;
}
function chatReadForm(){
  var saved=chatLoadConfig();
  var currentSession=chatSessionForRoute(saved);
  var defaultTrim=chatNormalizeAutoTrimConfig({
    enabled:saved.autoTrimEnabled!==false,
    prefixSilent:saved.autoTrimPrefixSilent===true,
    keep:saved.autoTrimKeepRounds||CHAT_AUTO_TRIM_DEFAULT_KEEP_ROUNDS,
    minimum:saved.autoTrimMinimumRounds,
    roundLimitEnabled:saved.autoTrimRoundLimitEnabled===true,
    roundLimit:saved.autoTrimRoundLimit||CHAT_AUTO_TRIM_DEFAULT_ROUND_LIMIT
  });
  var currentTrim=chatWindowTrimConfigFromSession(currentSession)||defaultTrim;
  var settings=document.querySelector('.chat-settings');
  var activePanel=document.querySelector('.chat-side-panel.active');
  var activePanelTab=activePanel&&activePanel.id?activePanel.id.replace(/^chat-side-/,''):'';
  var cacheStrategyValue=chatNormalizeCacheStrategy(chatFieldValue('chat-cache-strategy',saved.cacheStrategy||'single_5m'));
  var cacheMeta=chatCacheStrategyMeta(cacheStrategyValue);
  var trimCfg=chatNormalizeAutoTrimConfig({
    enabled:chatFieldChecked('chat-auto-trim-enabled',saved.autoTrimEnabled!==false),
    prefixSilent:chatFieldChecked('chat-auto-trim-prefix-silent',saved.autoTrimPrefixSilent===true),
    keep:chatFieldValue('chat-auto-trim-keep',saved.autoTrimKeepRounds||CHAT_AUTO_TRIM_DEFAULT_KEEP_ROUNDS),
    minimum:chatFieldValue('chat-auto-trim-minimum',saved.autoTrimMinimumRounds||30),
    roundLimitEnabled:chatFieldChecked('chat-auto-trim-round-limit-enabled',saved.autoTrimRoundLimitEnabled===true),
    roundLimit:chatFieldValue('chat-auto-trim-round-limit',saved.autoTrimRoundLimit||CHAT_AUTO_TRIM_DEFAULT_ROUND_LIMIT)
  });
  var cleanCfg=chatNormalizeAutoCleanConfig({
    enabled:chatFieldChecked('chat-auto-clean-enabled',saved.autoCleanEnabled===true),
    mode:chatFieldValue('chat-auto-clean-mode',saved.autoCleanMode||'cache_5m'),
    rounds:chatFieldValue('chat-auto-clean-rounds',saved.autoCleanRounds||CHAT_AUTO_CLEAN_DEFAULT_ROUNDS)
  });
  var cfg={
    gatewayUrl:GRAPH_API_BASE,
    panelKey:String(chatFieldValue('chat-panel-key',saved.panelKey||'')||'').trim(),
    apiBase:'',
    upstreamKey:'',
    model:'',
    sessionId:String(chatFieldValue('chat-session-id',saved.sessionId||chatSessionId())||saved.sessionId||chatSessionId()),
    system:String(saved.system||''),
    systemPromptEnabled:chatFieldChecked('chat-system-enabled',saved.systemPromptEnabled!==false),
    systemPromptStandby:String(saved.systemPromptStandby||''),
    systemPromptStandbySyncedAt:Number(saved.systemPromptStandbySyncedAt)||0,
    ncContextInjection:chatFieldChecked('chat-nc-context-injection',saved.ncContextInjection!==false),
    timeInjectionEveryRounds:chatNormalizeTimeInjectionEveryRounds(chatFieldValue('chat-time-injection-every-rounds',saved.timeInjectionEveryRounds)),
    minimalTimeEnabled:chatFieldChecked('chat-minimal-time-enabled',saved.minimalTimeEnabled===true),
    minimalTimeCleanEachRound:chatFieldChecked('chat-minimal-time-clean-each-round',saved.minimalTimeCleanEachRound===true),
    searchEnabled:chatFieldChecked('chat-search-enabled',saved.searchEnabled!==false),
    backendSwitchNotification:chatFieldChecked('chat-backend-switch-notification',saved.backendSwitchNotification!==false),
    recall:chatFieldChecked('chat-recall-enabled',saved.recall!==false),
    recallMode:chatRecallModeFromForm(saved.recallMode),
    factRecallMode:chatFactRecallModeFromForm(saved.factRecallMode),
    recallRecentRounds:chatNormalizeRecallRecentRounds(chatFieldValue('chat-recall-recent-rounds',saved.recallRecentRounds)),
    thinkingMode:chatNormalizeThinkingMode(
      chatFieldValue('chat-thinking-mode',saved.thinkingMode),
      saved.fakeThinking===true,
    ),
    thinkingBudgetTokens:chatNormalizeThinkingBudget(
      chatFieldValue('chat-thinking-budget',saved.thinkingBudgetTokens||4096)
    ),
    thinkingEffort:chatNormalizeThinkingEffort(chatFieldValue('chat-thinking-effort',saved.thinkingEffort)),
    thinkingPrompt:chatThinkingPromptValue(saved),
    thinkingPromptStandby:String(saved.thinkingPromptStandby||''),
    thinkingPromptStandbySyncedAt:Number(saved.thinkingPromptStandbySyncedAt)||0,
    thinkingPromptEnabled:chatFieldChecked('chat-thinking-prompt-enabled',saved.thinkingPromptEnabled!==false),
    fakeThinking:false,
    fakeThinkingPrompt:chatThinkingPromptValue(saved),
    nativeThinkingVisible:chatFieldChecked('chat-native-thinking-visible',saved.nativeThinkingVisible!==false),
    retainNativeThinkingHistory:chatFieldChecked('chat-retain-native-thinking-history',saved.retainNativeThinkingHistory!==false),
    retainPseudoThinkingHistory:chatFieldChecked('chat-retain-pseudo-thinking-history',saved.retainPseudoThinkingHistory!==false),
    retainImageTurnThinking:chatFieldChecked('chat-retain-image-turn-thinking',saved.retainImageTurnThinking===true),
    retainRecallHistory:chatFieldChecked('chat-retain-recall-history',saved.retainRecallHistory!==false),
    retainCurrentTimeHistory:chatFieldChecked('chat-retain-current-time-history',saved.retainCurrentTimeHistory!==false),
    retainTimeGapHistory:chatFieldChecked('chat-retain-time-gap-history',saved.retainTimeGapHistory!==false),
    retainBackendSwitchHistory:chatFieldChecked('chat-retain-backend-switch-history',saved.retainBackendSwitchHistory!==false),
    thinkingInjectionPosition:chatNormalizeInjectionPosition(chatFieldValue('chat-thinking-injection-position',saved.thinkingInjectionPosition),'system_after_anchor'),
    useMcp:chatFieldChecked('chat-use-mcp',saved.useMcp===true),
    mcpUserSet:true,
    mcpUrl:API_BASE,
    cacheStrategy:cacheStrategyValue,
    allowFourthCacheBreakpoint:chatFieldChecked('chat-allow-fourth-cache-breakpoint',saved.allowFourthCacheBreakpoint===true),
    gatewayInternalRetryEnabled:chatFieldChecked('chat-gateway-internal-retry-enabled',saved.gatewayInternalRetryEnabled===true),
    gatewayInternalRetryMax:Math.max(0,Math.min(5,Math.round(Number(chatFieldValue('chat-gateway-internal-retry-max',saved.gatewayInternalRetryMax===undefined?1:saved.gatewayInternalRetryMax))||0))),
    recallHistoryRetentionSeconds:cacheMeta.retentionSeconds,
    promptCacheTtl:cacheMeta.requestTtl!==undefined?cacheMeta.requestTtl:cacheMeta.ttl,
    splitAssistantReplies:chatNormalizeReplySplitMode(saved.splitAssistantReplies),
    autoTrimEnabled:trimCfg.enabled,
    autoTrimKeepRounds:trimCfg.keep,
    autoTrimMinimumRounds:trimCfg.minimum,
    autoTrimPrefixSilent:trimCfg.prefixSilent,
    autoTrimRoundLimitEnabled:trimCfg.roundLimitEnabled,
    autoTrimRoundLimit:trimCfg.roundLimit,
    autoCleanEnabled:cleanCfg.enabled,
    autoCleanMode:cleanCfg.mode,
    autoCleanRounds:cleanCfg.rounds,
    windowTrimOverride:chatFieldChecked('chat-window-trim-override',currentSession&&currentSession.trimOverrideEnabled===true),
    windowTrimConfig:chatNormalizeAutoTrimConfig({
      enabled:chatFieldChecked('chat-window-trim-enabled',currentTrim.enabled),
      prefixSilent:chatFieldChecked('chat-window-trim-prefix-silent',currentTrim.prefixSilent),
      keep:chatFieldValue('chat-window-trim-keep',currentTrim.keep),
      minimum:chatFieldValue('chat-window-trim-minimum',currentTrim.minimum),
      roundLimitEnabled:chatFieldChecked('chat-window-trim-round-limit-enabled',currentTrim.roundLimitEnabled),
      roundLimit:chatFieldValue('chat-window-trim-round-limit',currentTrim.roundLimit)
    }),
    windowTrimFormRead:true,
    settingsOpen:settings?settings.classList.contains('open'):false,
    chatSideTab:activePanelTab||saved.chatSideTab||'model',
    memoryPreview:chatFieldValue('chat-memory-pack',saved.memoryPreview||'')||'',
    worldbookInjectionPosition:chatNormalizeInjectionPosition(chatFieldValue('chat-worldbook-injection-position',saved.worldbookInjectionPosition),'system_tail'),
    dailyDigestEnabled:chatFieldChecked('chat-daily-digest-enabled',saved.dailyDigestEnabled!==false),
    digestCurrentModel:saved.digestCurrentModel===true,
    digestAutoWindow:saved.digestAutoWindow!==false,
    digestManualModel:saved.digestManualModel,
    digestModelPolicy:saved.digestModelPolicy,
    digestCycleCount:chatDigestOptions(saved).z,
    newSessionDigestSyncEnabled:chatFieldChecked('chat-new-session-digest-sync',saved.newSessionDigestSyncEnabled!==false),
    costPricing:chatReadCostPricing(saved.costPricing),
    costPricingDefaults:chatReadCostDefaults(saved.costPricingDefaults),
    billingEnabled:chatFieldChecked('chat-billing-enabled',saved.billingEnabled!==false),
    usageStatsEnabled:chatFieldChecked('chat-usage-stats-enabled',saved.usageStatsEnabled===true),
    recallBoxVisible:chatFieldChecked('chat-recall-box-visible',saved.recallBoxVisible!==false),
    worldbooks:chatNormalizeWorldbooks(saved.worldbooks)
  };
  cfg=chatMergeActiveWorldbookDraft(cfg);
  cfg=chatApplyWindowRouteToConfig(cfg);
  cfg.fakeThinking=cfg.thinkingMode==='compat';
  return cfg;
}
function chatWriteForm(cfg){
  cfg=chatApplyWindowRouteToConfig(cfg||chatLoadConfig());
  cfg=chatApplyWindowTrimToConfig(cfg);
  chatSetFieldValue('chat-gateway-url',GRAPH_API_BASE);
  chatSetFieldValue('chat-panel-key',cfg.panelKey||'');
  chatSetFieldValue('chat-session-id',cfg.sessionId||chatSessionId());
  chatSetFieldValue('chat-system',cfg.system||'');
  chatSetFieldChecked('chat-system-enabled',cfg.systemPromptEnabled!==false);
  if(!chatPromptDraftDirty.system)chatSetFieldValue('chat-system-standby',cfg.systemPromptStandby||'');
  if(!chatPromptDraftDirty.thinking)chatSetFieldValue('chat-thinking-standby',cfg.thinkingPromptStandby||'');
  chatRenderSystemPromptStandby(cfg);
  chatSetFieldChecked('chat-thinking-prompt-enabled',cfg.thinkingPromptEnabled!==false);
  chatSetFieldChecked('chat-nc-context-injection',cfg.ncContextInjection!==false);
  chatSetFieldValue('chat-time-injection-every-rounds',chatNormalizeTimeInjectionEveryRounds(cfg.timeInjectionEveryRounds));
  chatSetFieldChecked('chat-minimal-time-enabled',cfg.minimalTimeEnabled===true);
  chatSetFieldChecked('chat-minimal-time-clean-each-round',cfg.minimalTimeCleanEachRound===true);
  chatSetFieldChecked('chat-search-enabled',cfg.searchEnabled!==false);
  chatRenderSearchSetting(cfg);
  chatSetFieldChecked('chat-backend-switch-notification',cfg.backendSwitchNotification!==false);
  chatRenderSessionRecall();
  chatSetFieldChecked('chat-recall-enabled',cfg.recall!==false);
  chatSetRecallModeField(cfg.recallMode);
  chatSetFactRecallModeField(cfg.factRecallMode);
  chatSetFieldValue('chat-recall-recent-rounds',chatNormalizeRecallRecentRounds(cfg.recallRecentRounds));
  chatRenderThinkingControls(cfg);
  if(document.getElementById('chat-thinking-prompt'))document.getElementById('chat-thinking-prompt').value=chatThinkingPromptValue(cfg);
  chatRenderPromptCounts();
  if(document.getElementById('chat-native-thinking-visible'))document.getElementById('chat-native-thinking-visible').checked=cfg.nativeThinkingVisible!==false;
  chatSetFieldChecked('chat-retain-native-thinking-history',cfg.retainNativeThinkingHistory!==false);
  chatSetFieldChecked('chat-retain-pseudo-thinking-history',cfg.retainPseudoThinkingHistory!==false);
  chatSetFieldChecked('chat-retain-image-turn-thinking',cfg.retainImageTurnThinking===true);
  chatSetFieldChecked('chat-retain-recall-history',cfg.retainRecallHistory!==false);
  chatSetFieldChecked('chat-retain-current-time-history',cfg.retainCurrentTimeHistory!==false);
  chatSetFieldChecked('chat-retain-time-gap-history',cfg.retainTimeGapHistory!==false);
  chatSetFieldChecked('chat-retain-backend-switch-history',cfg.retainBackendSwitchHistory!==false);
  if(document.getElementById('chat-thinking-injection-position'))document.getElementById('chat-thinking-injection-position').value=chatNormalizeInjectionPosition(cfg.thinkingInjectionPosition,'system_after_anchor');
  chatSetFieldChecked('chat-use-mcp',cfg.useMcp===true);
  chatSetFieldValue('chat-mcp-url',API_BASE);
  var cacheMeta=chatCacheStrategyMeta(cfg.cacheStrategy);
  if(document.getElementById('chat-cache-strategy'))document.getElementById('chat-cache-strategy').value=cacheMeta.value;
  chatSetFieldChecked('chat-allow-fourth-cache-breakpoint',cfg.allowFourthCacheBreakpoint===true);
  chatSetFieldChecked('chat-gateway-internal-retry-enabled',cfg.gatewayInternalRetryEnabled===true);
  chatSetFieldValue('chat-gateway-internal-retry-max',Math.max(0,Math.min(5,Math.round(Number(cfg.gatewayInternalRetryMax)||0))));
  if(document.getElementById('chat-recall-retention-seconds'))document.getElementById('chat-recall-retention-seconds').value=String(cacheMeta.retentionSeconds);
  var defaultTrim=chatNormalizeAutoTrimConfig({
    enabled:cfg.autoTrimEnabled!==false,
    prefixSilent:cfg.autoTrimPrefixSilent===true,
    keep:cfg.autoTrimKeepRounds||CHAT_AUTO_TRIM_DEFAULT_KEEP_ROUNDS,
    minimum:cfg.autoTrimMinimumRounds,
    roundLimitEnabled:cfg.autoTrimRoundLimitEnabled===true,
    roundLimit:cfg.autoTrimRoundLimit||CHAT_AUTO_TRIM_DEFAULT_ROUND_LIMIT
  });
  var trimCfg=chatAutoTrimConfigFrom(cfg);
  chatSetFieldChecked('chat-auto-trim-enabled',defaultTrim.enabled);
  chatSetFieldChecked('chat-auto-trim-prefix-silent',defaultTrim.prefixSilent);
  chatSetFieldValue('chat-auto-trim-keep',defaultTrim.keep);
  chatSetFieldValue('chat-auto-trim-minimum',defaultTrim.minimum);
  chatSetFieldChecked('chat-auto-trim-round-limit-enabled',defaultTrim.roundLimitEnabled);
  chatSetFieldValue('chat-auto-trim-round-limit',defaultTrim.roundLimit);
  chatSetFieldChecked('chat-window-trim-override',cfg.windowTrimOverride===true);
  chatSetFieldChecked('chat-window-trim-enabled',trimCfg.enabled);
  chatSetFieldChecked('chat-window-trim-prefix-silent',trimCfg.prefixSilent);
  chatSetFieldValue('chat-window-trim-keep',trimCfg.keep);
  chatSetFieldValue('chat-window-trim-minimum',trimCfg.minimum);
  chatSetFieldChecked('chat-window-trim-round-limit-enabled',trimCfg.roundLimitEnabled);
  chatSetFieldValue('chat-window-trim-round-limit',trimCfg.roundLimit);
  chatRenderWindowTrimControls(cfg);
  var cleanCfg=chatAutoCleanConfigFrom(cfg);
  chatSetFieldChecked('chat-auto-clean-enabled',cleanCfg.enabled);
  chatSetFieldValue('chat-auto-clean-mode',cleanCfg.mode);
  chatSetFieldValue('chat-auto-clean-rounds',cleanCfg.rounds);
  chatRenderAutoCleanControls(cleanCfg);
  var costPricing=chatNormalizeCostPricing(cfg.costPricing);
  chatSetFieldValue('chat-cost-mode',costPricing.mode);
  chatSetFieldValue('chat-cost-currency',costPricing.currency);
  chatSetFieldValue('chat-cost-input-price',costPricing.inputPerMTokens);
  chatSetFieldValue('chat-cost-output-price',costPricing.outputPerMTokens);
  chatSetFieldValue('chat-cost-cache-read-price',costPricing.cacheReadPerMTokens);
  chatSetFieldValue('chat-cost-cache-create-5m-price',costPricing.cacheCreate5mPerMTokens);
  chatSetFieldValue('chat-cost-cache-create-1h-price',costPricing.cacheCreate1hPerMTokens);
  chatSetFieldValue('chat-cost-multiplier',costPricing.multiplier);
  chatRenderCostPricingModeHint(costPricing.mode);
  chatSyncCacheStrategyFields(true);
  chatSetFieldChecked('chat-billing-enabled',cfg.billingEnabled!==false);
  chatSetFieldChecked('chat-usage-stats-enabled',cfg.usageStatsEnabled===true);
  chatSetFieldChecked('chat-recall-box-visible',cfg.recallBoxVisible!==false);
  chatSetFieldChecked('chat-new-session-digest-sync',cfg.newSessionDigestSyncEnabled!==false);
  chatRenderCostDefaults(cfg.costPricingDefaults);
  chatApplyDisplayGateClasses();
  chatRenderTickLegend();
  chatRenderUsageLegend();
  chatUpdateSplitReplyButton(cfg);
  if(document.getElementById('chat-worldbook-injection-position'))document.getElementById('chat-worldbook-injection-position').value=chatNormalizeInjectionPosition(cfg.worldbookInjectionPosition,'system_tail');
  chatRenderDailyDigest(cfg);
  chatRenderWindowApi();
  chatRenderAutoCleanState(cfg);
  chatToggleSettings(!!cfg.settingsOpen,true);
  chatSwitchSideTab(cfg.chatSideTab||'model',true);
  chatRenderWorldbooks(cfg);
  chatRenderMainRouteSummary();
  chatRenderTrimState(cfg);
  chatUpdateRuntime(cfg);
}
function chatSyncCacheStrategyFields(silent){
  var strategy=document.getElementById('chat-cache-strategy');
  var retention=document.getElementById('chat-recall-retention-seconds');
  if(!strategy||!retention){chatRenderCacheStrategyState();return}
  var meta=chatCacheStrategyMeta(strategy.value);
  strategy.value=meta.value;
  retention.value=String(meta.retentionSeconds);
  chatRenderCacheStrategyState();
  if(!silent)chatSaveCacheStrategy(true);
}
function chatSetCacheStrategy(value){
  var strategy=document.getElementById('chat-cache-strategy');
  if(!strategy)return;
  strategy.value=chatNormalizeCacheStrategy(value);
  chatSyncCacheStrategyFields(false);
  chatUpdateRuntime(chatLoadConfig());
}
function chatSaveCacheStrategy(auto){
  var strategy=document.getElementById('chat-cache-strategy');
  var meta=chatCacheStrategyMeta(strategy?strategy.value:'single_5m');
  if(strategy)strategy.value=meta.value;
  var retention=document.getElementById('chat-recall-retention-seconds');
  if(retention)retention.value=String(meta.retentionSeconds);
  try{localStorage.setItem(CHAT_CACHE_STRATEGY_KEY,meta.value)}catch(e){}
  var cfg=chatSaveConfig(true);
  chatRenderCacheStrategyState('已保存成功：'+meta.label+'｜发送：'+meta.debugText+'｜TTL：'+chatCacheStrategyTtlLabel(meta),'ok');
  if(!auto)toast('缓存模式已保存：'+meta.label);
  return cfg;
}
function chatSaveRecallSetting(auto){
  var cfg=chatSaveConfig(true);
  var meta=chatRecallMeta(cfg.recall!==false,cfg.recallMode);
  chatRenderCacheStrategyState();
  chatRenderRecallState('已保存成功：'+meta.label+'｜'+meta.debugText,'ok');
  if(!auto)toast('Fact 召回已保存：'+meta.label);
  return cfg;
}
function chatSaveNcContextInjection(auto){
  var cfg=chatSaveConfig(true);
  var enabled=cfg.ncContextInjection!==false;
  var every=chatNormalizeTimeInjectionEveryRounds(cfg.timeInjectionEveryRounds);
  chatRenderNcContextState('已保存成功：'+(enabled?'开启｜每 '+every+' 轮注入当前时间':'关闭｜不注入当前时间'),'ok');
  if(!auto)toast('当前时间上下文已'+(enabled?'开启':'关闭'));
  return cfg;
}
function chatSaveBackendSwitchNotification(auto){
  var cfg=chatSaveConfig(true);
  var enabled=cfg.backendSwitchNotification!==false;
  chatRenderBackendSwitchNotificationState('已保存成功：'+(enabled?'开启｜切换时通知':'关闭｜切换时静默'),'ok');
  if(!auto)toast('后端切换通知已'+(enabled?'开启':'关闭'));
  return cfg;
}
function chatSetRecallEnabled(enabled,auto){
  var input=document.getElementById('chat-recall-enabled');
  if(input)input.checked=enabled!==false;
  return chatSaveRecallSetting(auto);
}
function chatSaveRecallMode(auto){
  var cfg=chatSaveConfig(true);
  var modeMeta=chatRecallModeMeta(cfg.recallMode);
  var recallMeta=chatRecallMeta(cfg.recall!==false,cfg.recallMode);
  chatRenderRecallState('已保存成功：'+recallMeta.label+'｜'+modeMeta.debugText,'ok');
  if(!auto)toast('召回模式已保存：'+modeMeta.label);
  return cfg;
}
function chatSetRecallMode(value,auto){
  chatSetRecallModeField(value);
  return chatSaveRecallMode(auto);
}
function chatSaveConfig(silent){
  var cfg=chatReadForm();
  chatSaveWindowTrimFromConfig(cfg);
  chatSaveConfigObject(cfg);
  if(!apiProvidersLoaded&&String(cfg.panelKey||'').trim())loadApiProviders({silentAuth:true});
  chatRenderMainRouteSummary();
  chatRenderTrimState(cfg);
  chatRenderWindowTrimControls(cfg);
  chatUpdateSplitReplyButton(cfg);
  chatUpdateRuntime(cfg);
  chatRenderCacheStrategyState();
  chatRenderRecallState();
  chatRenderNcContextState();
  chatRenderBackendSwitchNotificationState();
  chatRenderThinkingControls(cfg);
  chatRenderCostPricingModeHint(cfg.costPricing&&cfg.costPricing.mode);
  chatRenderSearchSetting(cfg);
  chatRenderDailyDigest(cfg);
  chatRenderAutoCleanState(cfg);
  chatRenderDebugRecords();
  chatRenderSystemPromptStandby(cfg);
  if(!chatSending&&chatMaybeSyncSystemPrompt()){
    var synced=chatLoadConfig();
    ['system','systemPromptStandbySyncedAt','thinkingPrompt','fakeThinkingPrompt','thinkingPromptStandbySyncedAt'].forEach(function(key){cfg[key]=synced[key]});
  }
  if(!silent)toast('聊天配置已保存');
  return cfg;
}
function chatSaveCostMode(){
  var cfg=chatSaveConfig(true);
  var mode=chatNormalizeCostMode(cfg.costPricing&&cfg.costPricing.mode);
  chatRenderCostPricingModeHint(mode);
  toast('计费方式已切换：'+chatCostModeLabel(mode));
  return cfg;
}
// 设置页那三个显示开关（计费总闸 / 用量统计 / 召回记忆框）：勾完立刻生效，不用再点保存。
function chatSaveDisplayToggles(){
  var cfg=chatSaveConfig(true);
  chatApplyDisplayGateClasses();
  chatRenderMessages({respectUserScroll:true});
  toast('计费'+(cfg.billingEnabled!==false?'已开启':'已关闭')+
    '｜用量统计'+(cfg.usageStatsEnabled===true?'已开启':'已关闭')+
    '｜召回记忆框'+(cfg.recallBoxVisible!==false?'已显示':'已隐藏'));
  return cfg;
}
/* ---- 默认价格：设置页「开启计费」下面那张卡 ---- */
// 只显示一个当前编辑器，其他条目收在下拉里。草稿仍然留在前端内存，
// 所以切换模板不会丢掉刚刚改过但尚未点击「保存默认价格」的数字。
function chatCostDefaultsDraftList(fallback){
  if(!Array.isArray(chatCostDefaultsDraft)){
    chatCostDefaultsDraft=chatNormalizeCostDefaults(fallback!==undefined?fallback:chatCostDefaults());
  }
  return chatCostDefaultsDraft;
}
function chatCostDefaultsCaptureEditor(){
  var box=document.getElementById('chat-cost-defaults');
  if(!box||box.getAttribute('data-rendered')!=='1'||!Array.isArray(chatCostDefaultsDraft))return;
  var index=Number(box.getAttribute('data-selected-index'));
  if(!isFinite(index)||index<0||index>=chatCostDefaultsDraft.length)return;
  var editor=box.querySelector('.chat-cost-default-editor');
  if(!editor)return;
  var entry=Object.assign({},chatCostDefaultsDraft[index]||{});
  var model=editor.querySelector('.chat-cost-default-model');
  if(model)entry.model=model.value;
  Array.prototype.forEach.call(editor.querySelectorAll('.chat-cost-default-input'),function(input){
    var field=input.getAttribute('data-price-field');
    if(field)entry[field]=input.value;
  });
  chatCostDefaultsDraft[index]=chatNormalizeCostDefaultEntry(entry);
}
function chatRenderCostDefaults(list,opts){
  var box=document.getElementById('chat-cost-defaults');
  if(!box)return;
  opts=opts||{};
  if(list!==undefined)chatCostDefaultsDraft=chatNormalizeCostDefaults(list);
  list=chatCostDefaultsDraftList(list!==undefined?list:chatCostDefaults());
  if(opts.selectedIndex!==undefined)chatCostDefaultsSelectedIndex=Number(opts.selectedIndex);
  if(!isFinite(chatCostDefaultsSelectedIndex)||chatCostDefaultsSelectedIndex<0)chatCostDefaultsSelectedIndex=0;
  if(chatCostDefaultsSelectedIndex>=list.length)chatCostDefaultsSelectedIndex=Math.max(0,list.length-1);
  // 渲染过的标记：没渲染过时容器里还是"读取中"，一行也没有——那不等于"用户删空了"。
  // 少这一步，第一次打开设置页就会把已维护的默认价格当成空的存回去。
  box.setAttribute('data-rendered','1');
  box.setAttribute('data-selected-index',String(chatCostDefaultsSelectedIndex));
  if(!list.length){
    box.innerHTML='<div class="chat-cost-default-empty">还没有默认价格。没维护过的 API 会按面板出厂单价算，'+
      '点下面「新增一条」按你自己的中转价填。</div>';
    return;
  }
  var selected=list[chatCostDefaultsSelectedIndex]||list[0];
  var options=list.map(function(entry,index){
    var name=entry.model||'兜底模板';
    var summary=entry.currency+' '+entry.input+' / '+entry.output+' · 倍率 '+entry.multiplier;
    return '<option value="'+index+'"'+(index===chatCostDefaultsSelectedIndex?' selected':'')+'>'+esc(name+' · '+summary)+'</option>';
  }).join('');
  var html='<div class="chat-cost-default-picker"><label>选择默认价格模板<select class="chat-cost-default-select" onchange="chatSelectCostDefault(this)">'+options+'</select></label>'+
    '<span class="chat-cost-default-count">'+list.length+' 条已维护</span></div>'+
    '<div class="chat-cost-default-editor" data-cost-default-index="'+chatCostDefaultsSelectedIndex+'">'+
      '<div class="chat-cost-default-head">'+
        '<label>模型关键字<input class="chat-cost-default-model" type="text" autocomplete="off" placeholder="留空＝兜底，例如 opus" value="'+escAttr(selected.model)+'"></label>'+
        '<button class="btn btn-red btn-sm" type="button" onclick="chatRemoveCostDefault('+chatCostDefaultsSelectedIndex+')">删除当前模板</button>'+
      '</div>'+
      '<div class="chat-cost-default-grid">'+
        '<label>币种<input class="chat-cost-default-input" type="text" maxlength="4" data-price-field="currency" value="'+escAttr(selected.currency)+'"></label>';
  CHAT_COST_DEFAULT_FIELDS.forEach(function(field){
    html+='<label>'+esc(field[1])+'<input class="chat-cost-default-input" type="number" min="0" step="0.0001" data-price-field="'+
      escAttr(field[0])+'" value="'+escAttr(String(selected[field[0]]))+'"></label>';
  });
  box.innerHTML=html+'</div></div>';
}
function chatSelectCostDefault(select){
  if(!select)return;
  chatCostDefaultsCaptureEditor();
  var raw=String(select.value===undefined||select.value===null?'':select.value).trim();
  if(!raw)return;
  var index=Math.floor(Number(raw));
  var list=chatCostDefaultsDraftList(chatCostDefaults());
  if(!isFinite(index)||index<0||index>=list.length)return;
  chatCostDefaultsSelectedIndex=index;
  chatRenderCostDefaults(list,{selectedIndex:index});
}
// 从 DOM 读回来。还没渲染过（容器不存在、或容器里还是"读取中"）时一律返回存档值，
// 别把已维护的价格清空；渲染过而一行都没有，才是用户真的删空了。
function chatReadCostDefaults(saved){
  var box=document.getElementById('chat-cost-defaults');
  if(!box||box.getAttribute('data-rendered')!=='1')return chatNormalizeCostDefaults(saved);
  var list=chatCostDefaultsDraftList(saved);
  chatCostDefaultsCaptureEditor();
  return chatNormalizeCostDefaults(list);
}
function chatAddCostDefault(){
  var list=chatReadCostDefaults(chatCostDefaults());
  if(list.length>=CHAT_COST_DEFAULT_MAX_ROWS){toast('默认价格最多 '+CHAT_COST_DEFAULT_MAX_ROWS+' 条');return}
  list.push(chatNormalizeCostDefaultEntry({}));
  chatCostDefaultsSelectedIndex=list.length-1;
  chatRenderCostDefaults(list,{selectedIndex:chatCostDefaultsSelectedIndex});
}
function chatRemoveCostDefault(index){
  var list=chatReadCostDefaults(chatCostDefaults());
  if(index<0||index>=list.length)return;
  list.splice(index,1);
  chatCostDefaultsSelectedIndex=Math.min(index,Math.max(0,list.length-1));
  chatRenderCostDefaults(list,{selectedIndex:chatCostDefaultsSelectedIndex});
}
function chatSaveCostDefaults(){
  var cfg=chatSaveConfig(true);
  var list=chatNormalizeCostDefaults(cfg.costPricingDefaults);
  chatCostDefaultsSelectedIndex=Math.min(chatCostDefaultsSelectedIndex,Math.max(0,list.length-1));
  chatRenderCostDefaults(list,{selectedIndex:chatCostDefaultsSelectedIndex});
  chatRenderMessages({respectUserScroll:true});
  toast(list.length?('默认价格已保存 '+list.length+' 条'):'默认价格已清空，按面板出厂单价算');
  return cfg;
}
// 用量统计开关和计费总闸共用 chatDisplayToggles() 那份缓存，见上面的说明。
// √ 的颜色说明。故意用 chatCacheTickHtml 现造真勾号，而不是在 HTML 里另抄一份 SVG——
// 抄一份就会出现"说明里的颜色和消息上的颜色不一样"这种最难查的偏差。
var CHAT_TICK_LEGEND_ROWS=[
  [
    'full',
    '湖蓝 · 双对号｜缓存命中，新建缓存较少。'
  ],
  [
    'partial',
    '青绿 · 双对号｜部分命中，同时新建了较多缓存。'
  ],
  [
    'created',
    '藤紫 · 单对号｜已创建缓存，本轮未读取；后续符合条件时可复用。'
  ],
  [
    'below_minimum',
    '琥珀 · 单对号｜输入不足约 4096 tokens，可能未达到缓存门槛。'
  ],
  [
    'miss',
    '莓红 · 单对号｜本轮未读取，也未创建缓存。'
  ],
  [
    'sent',
    '雾灰 · 单对号｜暂无缓存数据，尚不能判断是否命中。'
  ]
];
function chatRenderTickLegend(){
  var box=document.getElementById('chat-tick-legend');
  if(!box)return;
  box.innerHTML=CHAT_TICK_LEGEND_ROWS.map(function(row){
    var hit=row[0]==='full'||row[0]==='partial';
    return '<div class="chat-tick-legend-row">'+
      chatCacheTickHtml({cacheState:row[0],cacheHit:hit,cacheRead:hit?1:0})+
      '<span>'+esc(row[1])+'</span></div>';
  }).join('')+
  '<p class="chat-tick-legend-note">双对号表示本轮读到了缓存；单对号请按颜色区分创建、门槛、未命中或未知。颜色只说明缓存，不表示发送成功与否。'+
  '开启轮询后默认不显示，要看就去「聊天轮询」页勾上「显示 √」。</p>';
}
// 用量统计那一行的符号说明。符号本身取 CHAT_USAGE_SYMBOL_ROWS，
// 和消息上那一行是同一份数据，不会出现"说明里的符号和消息上不一样"。
function chatRenderUsageLegend(){
  var box=document.getElementById('chat-usage-legend');
  if(!box)return;
  box.innerHTML=CHAT_USAGE_SYMBOL_ROWS.map(function(row){
    return '<div class="chat-usage-legend-row">'+
      '<i aria-hidden="true">'+esc(row[0])+'</i>'+
      '<b>'+esc(row[1])+'</b>'+
      '<span>'+esc(row[2])+'</span></div>';
  }).join('')+
  '<p class="chat-tick-legend-note">这一行跟在助手最后一条消息的时间下面，顺序就是上面这个顺序。'+
  '数字是 token 数，不是钱；钱看它旁边的价格。</p>';
}
function chatOnMcpToggle(){
  var cfg=chatReadForm();
  cfg.useMcp=cfg.useMcp===true;
  cfg.mcpUserSet=true;
  chatSaveConfigObject(cfg);
  chatUpdateRuntime(cfg);
  chatRenderDebugRecords();
}
function chatNormalizeReplySplitMode(value){
  // 保留旧存档的 true（分段）/ false（整段），新增 auto，不改已有选择。
  return value==='auto'?'auto':value!==false;
}
function chatNextReplySplitMode(value){
  var mode=chatNormalizeReplySplitMode(value);
  return mode===true?'auto':mode==='auto'?false:true;
}
function chatReplySplitModeLabel(value){
  var mode=chatNormalizeReplySplitMode(value);
  return mode==='auto'?'自动':mode?'分段':'整段';
}
function chatIsMarkdownTableSeparator(line){
  var s=String(line||'').trim();
  if(!s||s.indexOf('|')<0)return false;
  var closedOuter=/^\|.*\|$/.test(s);
  var inner=s.replace(/^\|/,'').replace(/\|$/,'');
  var cells=inner.split('|');
  if(!closedOuter&&cells.length<2)return false;
  return cells.length>0&&cells.every(function(cell){return /^\s*:?-{1,}:?\s*$/.test(cell)});
}
function chatIsMarkdownTableStart(lines,index){
  if(!Array.isArray(lines)||index<0||index+1>=lines.length)return false;
  var head=String(lines[index]||'');
  if(head.indexOf('|')<0||!/[^\s|]/.test(head))return false;
  return chatIsMarkdownTableSeparator(lines[index+1]);
}
function chatHasMarkdownTable(text){
  var lines=String(text||'').replace(/\r\n/g,'\n').split('\n');
  var inFence=false,fenceChar='',fenceLen=0;
  for(var i=0;i<lines.length;i++){
    var line=lines[i];
    var mark=line.match(/^\s*(`{3,}|~{3,})/);
    if(mark){
      var ch=mark[1].charAt(0),len=mark[1].length;
      if(!inFence){inFence=true;fenceChar=ch;fenceLen=len;continue;}
      if(ch===fenceChar&&len>=fenceLen&&line.trim().length===len){
        inFence=false;fenceChar='';fenceLen=0;continue;
      }
    }
    if(inFence)continue;
    if(chatIsMarkdownTableStart(lines,i))return true;
    if(/^\s*>/.test(line)&&i+1<lines.length&&/^\s*>/.test(lines[i+1])){
      var qPair=[line.replace(/^\s*(?:>\s?)+/,''),lines[i+1].replace(/^\s*(?:>\s?)+/,'')];
      if(chatIsMarkdownTableStart(qPair,0))return true;
    }
  }
  return false;
}
function chatShouldSplitAssistantReply(text,mode){
  if(mode===false)return false;
  // 只要正文包含 Markdown 表格，无论当前是分段还是自动模式、无论字数多少，都必须整段渲染。
  if(chatHasMarkdownTable(text))return false;
  if(mode!=='auto')return true;
  // 正文满 10 个非空行也合并，保留原始换行；空行不增加行数。
  var lines=String(text||'').split(/\r\n|\r|\n/),lineCount=0;
  for(var i=0;i<lines.length;i++){
    if(lines[i].trim()&&++lineCount>=CHAT_AUTO_WHOLE_REPLY_LINES)return false;
  }
  // 只数正文中的汉字、各语言字母和数字；Unicode 字符按一个字计数。
  // 标点、符号和空白不计；到门槛即停止，长回复无需在每帧扫描全文。
  var count=0,letterOrNumber=/[\p{L}\p{N}]/u;
  for(var character of String(text||'')){
    if(letterOrNumber.test(character)&&++count>=CHAT_AUTO_WHOLE_REPLY_CHARS)return false;
  }
  return true;
}
function chatUpdateSplitReplyButton(cfg){
  var btn=document.getElementById('chat-split-replies-btn');
  if(!btn)return;
  cfg=cfg||chatLoadConfig();
  var mode=chatNormalizeReplySplitMode(cfg.splitAssistantReplies),on=mode!==false;
  btn.classList.toggle('chat-toggle-on',on);
  btn.classList.toggle('chat-toggle-off',!on);
  btn.removeAttribute('aria-pressed');
  btn.setAttribute('data-reply-mode',mode==='auto'?'auto':on?'split':'whole');
  btn.title='回复显示：'+chatReplySplitModeLabel(mode)+(mode==='auto'?'（满'+CHAT_AUTO_WHOLE_REPLY_LINES+'行、满'+CHAT_AUTO_WHOLE_REPLY_CHARS+'字或含表格整段；空行不计行数，标点和空白不计字数）':mode?'（含表格整段）':'')+'；点击切换为'+chatReplySplitModeLabel(chatNextReplySplitMode(mode));
  btn.setAttribute('aria-label',btn.title);
  var label=btn.querySelector('b');
  if(label)label.textContent=chatReplySplitModeLabel(mode);
}
function chatToggleSplitReplies(){
  var cfg=chatMergeLiveToggleState(chatLoadConfig());
  cfg.splitAssistantReplies=chatNextReplySplitMode(cfg.splitAssistantReplies);
  chatSaveConfigObject(cfg);
  chatUpdateSplitReplyButton(cfg);
  toast('小克回复：'+chatReplySplitModeLabel(cfg.splitAssistantReplies)+(cfg.splitAssistantReplies==='auto'?'（满'+CHAT_AUTO_WHOLE_REPLY_LINES+'行、满'+CHAT_AUTO_WHOLE_REPLY_CHARS+'字或含表格整段；空行不计行数，标点和空白不计字数）':cfg.splitAssistantReplies?'（含表格整段）':''));
}
function chatEndpoint(cfg){
  var base=(cfg.gatewayUrl||GRAPH_API_BASE).trim().replace(/\/+$/,'');
  if(/\/ck\/chat$/.test(base))return base;
  return base+'/ck/chat';
}
function chatDebugEndpoint(cfg){
  var base=(cfg.gatewayUrl||GRAPH_API_BASE).trim().replace(/\/+$/,'');
  if(/\/ck\/chat$/.test(base))base=base.replace(/\/ck\/chat$/,'');
  return base+'/ck/debug';
}
function chatWorldbooksEndpoint(cfg){
  var base=(cfg.gatewayUrl||GRAPH_API_BASE).trim().replace(/\/+$/,'');
  if(/\/ck\/chat$/.test(base))base=base.replace(/\/ck\/chat$/,'');
  return base+'/ck/worldbooks';
}
function chatSaveFactRecallMode(auto){
  var cfg=chatSaveConfig(true);
  var modeMeta=chatFactRecallModeMeta(cfg.factRecallMode);
  chatRenderRecallState('已保存成功：召回模式 '+modeMeta.label+'｜'+modeMeta.debugText,'ok');
  if(!auto)toast('召回模式已保存：'+modeMeta.label);
  return cfg;
}
function chatSetFactRecallMode(value,auto){
  chatSetFactRecallModeField(value);
  return chatSaveFactRecallMode(auto);
}
// 等待期间的真实进度。网关本来就在发 meta/memory/delta 事件，以前只记进调试日志，
// 界面上从「正在请求网关」到「正在渲染回复」之间十几二十秒一个字都不变，看着像卡死。
// 显示位置在标题栏右上角；中间那句「对方正在输入...」保持原样，一个字不加。
// 文案必须短：右上角要和两颗图标按钮抢地方，手机上放不下长句子。
var chatTrimBusy=false;
var chatStreamProgress=null;
var chatStreamProgressTimer=0;
function chatStreamProgressStart(){
  chatStreamProgress={stage:'连接中',startTs:Date.now()};
  if(chatStreamProgressTimer)clearInterval(chatStreamProgressTimer);
  // 每秒重画一次：就算网关半天不发事件，秒数也在动，用户能看出还在跑。
  chatStreamProgressTimer=setInterval(chatStreamProgressRender,1000);
  chatStreamProgressRender();
}
var chatSubRefreshLastTs=0;
function chatRefreshSubscriptionStatusSoon(){
  if(typeof window.ckRefreshSubscription!=='function')return;
  var now=Date.now();if(now-chatSubRefreshLastTs<2500)return;
  chatSubRefreshLastTs=now;
  try{window.ckRefreshSubscription();}catch(e){}
}
function chatStreamProgressSet(stage,startTs){
  if(!chatStreamProgress)return;
  var next=String(stage||'');
  if(!next)return;
  chatStreamProgress.updatedTs=Date.now();
  var validStart=typeof startTs==='number'&&isFinite(startTs)&&startTs>0;
  if(next===chatStreamProgress.stage){
    if(validStart&&Math.abs(chatStreamProgress.startTs-startTs)>5000)chatStreamProgress.startTs=startTs;
    if(next==='正在记忆'||validStart)chatStreamProgressRender();
    return;
  }
  chatStreamProgress.stage=next;
  if(validStart)chatStreamProgress.startTs=startTs;
  chatStreamProgressRender();
}
function chatStreamProgressTool(data){
  if(!data||data.name!=='update_active_memory')return false;
  var status=String(data.status||'');
  if(data.is_error||status==='error')chatStreamProgressSet('记忆未保存');
  else if(status==='generating')chatStreamProgressSet('正在记忆');
  else if(status==='running')chatStreamProgressSet(data.input&&data.input.action==='keep'?'核对记忆':'保存记忆');
  else if(status==='done')chatStreamProgressSet(data.saved===true?'记忆已保存':data.unchanged===true?'正在写':'记忆已处理');
  else chatStreamProgressSet('正在记忆');
  return true;
}
function chatStreamProgressStop(){
  chatStreamProgress=null;
  if(chatStreamProgressTimer){clearInterval(chatStreamProgressTimer);chatStreamProgressTimer=0;}
  chatStreamProgressRender();
}
function chatStreamProgressText(){
  if(!chatStreamProgress)return '';
  var seconds=Math.max(0,Math.round((Date.now()-chatStreamProgress.startTs)/1000));
  var idle=Math.max(0,Math.round((Date.now()-(chatStreamProgress.updatedTs||chatStreamProgress.startTs))/1000));
  if(idle>=15&&chatStreamProgress.stage==='正在记忆')return '等待记忆继续 '+idle+'s';
  if(idle>=15&&['正在写','正在思考'].includes(chatStreamProgress.stage))return '等待上游继续 '+idle+'s';
  return chatStreamProgress.stage+' '+seconds+'s';
}
function chatStreamProgressRender(){
  var wait=document.getElementById('chat-background-wait');
  if(wait){wait.textContent=chatStreamProgress&&chatStreamProgress.backgroundWait||'';wait.hidden=!wait.textContent;}
  var el=document.getElementById('chat-head-progress');
  if(!el)return;
  var detail=chatStreamProgressText();
  el.textContent=detail;
  if(detail)el.removeAttribute('hidden');
  else el.setAttribute('hidden','');
}
function chatBackgroundWaitState(value){
  if(!chatStreamProgress)return;
  value=value||{};
  var name=value.purpose==='memory'?'记忆':value.purpose==='digest'?'总结':value.purpose==='wake'?'缓存唤醒':'后台';
  if(value.state==='waiting'){
    var waited=Math.max(0,Math.floor(Number(value.waited_seconds)||0));
    delete chatStreamProgress.backgroundWait;
    chatStreamProgressSet('等'+name,Date.now()-waited*1000);
    if(waited>=5)chatSetStatus('等待本次'+name+'调用结束 · 你的消息尚未发送 · 已等待 '+waited+'秒',Date.now()-waited*1000);
  }else if(value.state==='ready'){
    delete chatStreamProgress.backgroundWait;
    var now=Date.now();
    chatStreamProgress.startTs=now;
    chatStreamProgressSet('等待回复',now);
    chatSetStatus('等待回复',now);
    chatRefreshSubscriptionStatusSoon();
  }
  chatStreamProgressRender();
}
function chatSetStatus(text,progressStartTs){
  var str=String(text||'');
  if(typeof chatUpdateWaitActions==='function')chatUpdateWaitActions(str);
  var bgMatch=str.match(/^等待本次(记忆|总结|缓存唤醒|后台)调用结束/);
  var recoveryStages=['等记忆','等总结','等缓存唤醒','等后台','等待回复','正在思考','正在回复','同步回复','重连中','检查状态','补收中'];
  if(bgMatch){
    if(!chatStreamProgress)chatStreamProgressStart();chatStreamProgressSet('等'+bgMatch[1],progressStartTs);
  }else if(/等待回复|后台请求尚未返回正文/.test(str)){
    if(!chatStreamProgress)chatStreamProgressStart();chatStreamProgressSet('等待回复',progressStartTs);
  }else if(/小克正在思考/.test(str)){
    if(!chatStreamProgress)chatStreamProgressStart();chatStreamProgressSet('正在思考',progressStartTs);
  }else if(/小克仍在生成回复|后台仍在生成/.test(str)){
    if(!chatStreamProgress)chatStreamProgressStart();chatStreamProgressSet('正在回复',progressStartTs);
  }else if(/回复已生成，正在同步|后台正在保存|小克已回复，正在同步/.test(str)){
    if(!chatStreamProgress)chatStreamProgressStart();chatStreamProgressSet('同步回复',progressStartTs);
  }else if(/网络暂时中断|补收连接重试|补收连接未连通/.test(str)){
    if(!chatStreamProgress)chatStreamProgressStart();chatStreamProgressSet('重连中',progressStartTs);
  }else if(/正在检查回复状态|正在确认这一轮|正在补收|连接恢复中/.test(str)){
    if(!chatStreamProgress)chatStreamProgressStart();
    if(['连接中','检查状态','补收中','重连中'].includes(chatStreamProgress.stage))chatStreamProgressSet('检查状态',progressStartTs);
  }else if(!chatSending&&chatStreamProgress&&recoveryStages.includes(chatStreamProgress.stage))chatStreamProgressStop();
  var el=document.getElementById('chat-status');
  if(!el)return;
  if(bgMatch){el.textContent='等待本次'+bgMatch[1]+'结束';return}
  if(/^(?:稍等重试|暂未回复|请检查订阅|等待订阅|订阅出口检查未通过|请先整理对话历史|请检查历史思考设置|请检查模型设置)/.test(str)){el.textContent=str;return}
  if(/回复已生成，正在同步|后台正在保存|小克已回复，正在同步/.test(str)){el.textContent='正在同步回复...';return}
  if(/网络暂时中断|补收连接重试|补收连接未连通/.test(str)){el.textContent='连接恢复中...';return}
  if(/正在检查回复状态|正在确认这一轮/.test(str)){el.textContent='正在检查状态...';return}
  var waiting=/请求网关|正在请求|对方正在输入|等待回复|发送中|消息已发送|后台请求尚未返回正文|小克正在思考|小克仍在生成回复|后台仍在生成/.test(str);
  el.innerHTML=waiting?'对方正在输入...':'<span class="chat-online-dot"></span>在线';
}
function chatWorldbookPack(cfg){
  cfg=cfg||chatLoadConfig();
  var books=chatNormalizeWorldbooks(cfg.worldbooks).filter(function(w){return w.enabled&&w.content.trim()});
  books.sort(function(a,b){return (a.priority||100)-(b.priority||100)||String(a.name).localeCompare(String(b.name))});
  if(!books.length)return '';
  return books.map(function(w,i){
    return '【世界书 '+(i+1)+'：'+w.name+'】\n'+w.content.trim();
  }).join('\n\n---\n\n');
}
function chatMergeActiveWorldbookDraft(cfg){
  cfg=cfg&&typeof cfg==='object'?cfg:chatLoadConfig();
  cfg.worldbooks=chatNormalizeWorldbooks(cfg.worldbooks);
  if(!chatWorldbookActiveId)return cfg;
  var book=cfg.worldbooks.find(function(w){return w.id===chatWorldbookActiveId});
  var name=document.getElementById('chat-worldbook-name');
  var enabled=document.getElementById('chat-worldbook-enabled');
  var priority=document.getElementById('chat-worldbook-priority');
  var content=document.getElementById('chat-worldbook-content');
  if(!book||!name||!enabled||!priority||!content)return cfg;
  book.name=String(name.value||'未命名世界书').trim().slice(0,40)||'未命名世界书';
  book.enabled=enabled.checked===true;
  book.priority=Math.max(0,Math.min(999,Number(priority.value)||0));
  book.content=String(content.value||'');
  return cfg;
}
function chatRenderWorldbooks(cfg){
  cfg=cfg||chatLoadConfig();
  var list=document.getElementById('chat-worldbook-list');
  var count=document.getElementById('chat-worldbook-count');
  if(!list)return;
  var books=chatNormalizeWorldbooks(cfg.worldbooks);
  if(!chatWorldbookActiveId&&books.length)chatWorldbookActiveId=books[0].id;
  if(chatWorldbookActiveId&&!books.some(function(w){return w.id===chatWorldbookActiveId}))chatWorldbookActiveId=books.length?books[0].id:'';
  var enabled=books.filter(function(w){return w.enabled&&w.content.trim()}).length;
  if(count)count.textContent=enabled+' 个启用（共 '+books.length+' 条）';
  // 以前这里是一条一行的按钮列表：维护到 100 条整页就长得没法用了。
  // 改成一个下拉框，无论多少条都只占一行；下面那一行是「新增世界书」。
  // onchange 仍然走 chatSelectWorldbook，切换前把表单里的改动回写进上一条那套逻辑不变。
  list.innerHTML=books.length?(
    '<div class="chat-worldbook-select-row">'+
      '<label for="chat-worldbook-select">选择</label>'+
      '<select id="chat-worldbook-select" class="chat-worldbook-select" aria-label="选择要编辑的世界书" onchange="chatSelectWorldbook(this.value)">'+
      books.map(function(w){
        return '<option value="'+escAttr(w.id)+'"'+(w.id===chatWorldbookActiveId?' selected':'')+'>'+
          esc(w.name||'未命名世界书')+' · '+(w.enabled?'启用':'停用')+' · 优先级 '+(w.priority==null?100:w.priority)+'</option>';
      }).join('')+
      '</select>'+
    '</div>'
  ):'<div class="chat-worldbook-empty">还没有世界书，点下面的「新增世界书」开一条。</div>';
  var active=books.find(function(w){return w.id===chatWorldbookActiveId})||null;
  var name=document.getElementById('chat-worldbook-name');
  var enabledInput=document.getElementById('chat-worldbook-enabled');
  var priority=document.getElementById('chat-worldbook-priority');
  var content=document.getElementById('chat-worldbook-content');
  if(name)name.value=active?active.name:'';
  if(enabledInput)enabledInput.checked=active?active.enabled:false;
  if(priority)priority.value=active?active.priority:100;
  if(content)content.value=active?active.content:'';
  var editor=document.getElementById('chat-worldbook-editor');
  if(editor)editor.hidden=!active;
  var title=document.getElementById('chat-worldbook-editor-title');
  if(title)title.textContent=active?active.name:'条目内容';
  chatWorldbookContentCount();
}
async function chatLoadWorldbooksRemote(silent){
  var cfg=chatLoadConfig();
  var startingBooks=JSON.stringify(chatNormalizeWorldbooks(cfg.worldbooks));
  if(!cfg.panelKey){
    if(!silent)toast('先填写面板 Key 才能同步世界书');
    return false;
  }
  try{
    var resp=await panelDataFetch(chatWorldbooksEndpoint(cfg),{
      cache:'no-store'
    });
    if(!resp.ok)throw new Error('HTTP '+resp.status);
    var data=await resp.json();
    if(!data||data.ok===false||!Array.isArray(data.worldbooks))throw new Error('世界书数据格式不正确');
    var remote=chatNormalizeWorldbooks(data.worldbooks);
    var fresh=chatLoadConfig();
    if(fresh.panelKey!==cfg.panelKey||chatWorldbooksEndpoint(fresh)!==chatWorldbooksEndpoint(cfg)||JSON.stringify(chatNormalizeWorldbooks(fresh.worldbooks))!==startingBooks){
      if(!silent)toast('同步期间内容或账号已修改，已保留本机内容');
      return false;
    }
    var local=chatNormalizeWorldbooks(fresh.worldbooks);
    if(!remote.length&&local.length){
      return await chatSaveWorldbooksRemote(local,true);
    }
    fresh.worldbooks=remote;
    chatSaveConfigObject(fresh);
    chatRenderWorldbooks(fresh);
    chatUpdateRuntime(fresh);
    if(!silent)toast('世界书已从网关同步');
    return true;
  }catch(e){
    if(!silent)toast('世界书同步失败：'+String((e&&e.message)||e));
    return false;
  }
}
async function chatSaveWorldbooksRemote(worldbooks,silent){
  var cfg=chatLoadConfig();
  cfg.worldbooks=chatNormalizeWorldbooks(worldbooks||cfg.worldbooks);
  chatSaveConfigObject(cfg);
  if(!cfg.panelKey){
    if(!silent)toast('已保存在本机；填写面板 Key 后可同步到 GitHub');
    return false;
  }
  try{
    var resp=await panelDataFetch(chatWorldbooksEndpoint(cfg),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({worldbooks:cfg.worldbooks})
    });
    var data=await resp.json().catch(function(){return {}});
    if(!resp.ok||data.ok===false)throw new Error(data.error||('HTTP '+resp.status));
    if(!silent)toast('世界书已保存到 GitHub');
    return true;
  }catch(e){
    if(!silent)toast('世界书保存到 GitHub 失败：'+String((e&&e.message)||e));
    return false;
  }
}
function chatWorldbookContentCount(){
  var text=document.getElementById('chat-worldbook-content'),count=document.getElementById('chat-worldbook-chars');
  if(count)count.textContent=(text?text.value.length:0)+' 字';
}
function chatSelectWorldbook(id){
  var cfg=chatMergeActiveWorldbookDraft(chatLoadConfig());
  chatSaveConfigObject(cfg);
  chatWorldbookActiveId=String(id||'');
  chatRenderWorldbooks(cfg);
}
function chatAddWorldbook(){
  var cfg=chatReadForm();
  var book={id:chatWorldbookId(),name:'新世界书',enabled:true,priority:100,content:''};
  cfg.worldbooks=chatNormalizeWorldbooks(cfg.worldbooks);
  cfg.worldbooks.push(book);
  chatWorldbookActiveId=book.id;
  chatSaveConfigObject(cfg);
  chatRenderWorldbooks(cfg);
  chatSaveWorldbooksRemote(cfg.worldbooks,true);
  toast('已新增世界书');
}
async function chatSaveWorldbook(){
  var cfg=chatReadForm();
  cfg.worldbooks=chatNormalizeWorldbooks(cfg.worldbooks);
  if(!chatWorldbookActiveId&&cfg.worldbooks.length)chatWorldbookActiveId=cfg.worldbooks[0].id;
  var book=cfg.worldbooks.find(function(w){return w.id===chatWorldbookActiveId});
  if(!book){
    book={id:chatWorldbookId(),name:'新世界书',enabled:true,priority:100,content:''};
    cfg.worldbooks.push(book);
    chatWorldbookActiveId=book.id;
  }
  var nameEl=document.getElementById('chat-worldbook-name');
  var enabledEl=document.getElementById('chat-worldbook-enabled');
  var priorityEl=document.getElementById('chat-worldbook-priority');
  var contentEl=document.getElementById('chat-worldbook-content');
  book.name=(((nameEl&&nameEl.value)||'').trim()||'未命名世界书').slice(0,40);
  book.enabled=enabledEl?enabledEl.checked:(book.enabled!==false);
  book.priority=Math.max(0,Math.min(999,Number(priorityEl&&priorityEl.value)||0));
  book.content=(contentEl&&contentEl.value)||'';
  chatSaveConfigObject(cfg);
  chatRenderWorldbooks(cfg);
  chatUpdateRuntime(cfg);
  await chatSaveWorldbooksRemote(cfg.worldbooks,false);
}
async function chatDeleteWorldbook(){
  if(!chatWorldbookActiveId)return;
  var cfg=chatReadForm();
  cfg.worldbooks=chatNormalizeWorldbooks(cfg.worldbooks).filter(function(w){return w.id!==chatWorldbookActiveId});
  chatWorldbookActiveId=cfg.worldbooks.length?cfg.worldbooks[0].id:'';
  chatSaveConfigObject(cfg);
  chatRenderWorldbooks(cfg);
  chatUpdateRuntime(cfg);
  await chatSaveWorldbooksRemote(cfg.worldbooks,false);
}
function chatDebugPrune(list){
  var cutoff=Date.now()-CHAT_DEBUG_TTL;
  return chatDebugKeepRecords(chatDebugNormalizeRecords((Array.isArray(list)?list:[]).filter(function(x){return x&&Number(x.ts||0)>=cutoff})),500);
}
function chatDebugKeepRecords(list,limit){
  if(list.length<=limit)return list;
  var important=list.filter(function(r){return r.event==='digest_batch'||r.event==='digest_result'||r.event==='trim_result'||r.event==='daily_digest'}).slice(-Math.min(100,Math.floor(limit/2)));
  var protectedRows=new Set(important),others=list.filter(function(r){return !protectedRows.has(r)}).slice(-(limit-important.length));
  var selected=new Set(important.concat(others));return list.filter(function(r){return selected.has(r)});
}
function chatDebugStableValue(value){
  if(Array.isArray(value))return value.map(chatDebugStableValue);
  if(value&&typeof value==='object'){
    var out={};
    Object.keys(value).sort().forEach(function(key){out[key]=chatDebugStableValue(value[key])});
    return out;
  }
  return value;
}
function chatDebugFactRecallSignature(record){
  if(!record||((record.event!=='memory')&&(record.event!=='debug')))return '';
  var data=record.data&&typeof record.data==='object'?record.data:{};
  var diag=data.recall_diag&&typeof data.recall_diag==='object'?data.recall_diag:null;
  if(!diag||!Object.keys(diag).length)return '';
  return JSON.stringify(chatDebugStableValue(diag));
}
function chatDebugFactRecallPriority(record){
  if(!record)return 0;
  if(record.event==='debug'&&record.data&&String(record.data.recall_query||'').trim())return 3;
  if(record.event==='debug')return 2;
  return 1;
}
function chatDebugCacheDiagKey(record){
  if(!record||record.event!=='debug')return '';
  var data=record.data&&typeof record.data==='object'?record.data:{};
  if(!data.cache_anchors&&!data.canonical_changes)return '';
  if(chatDebugFactRecallSignature(record))return '';
  var id=String(data.debug_id||'').trim();
  return id?('cache-diag:'+id):'';
}
function chatDebugMergeCacheDiag(base,next){
  var merged={};
  Object.keys(base||{}).forEach(function(key){merged[key]=base[key]});
  var baseData=(base&&base.data&&typeof base.data==='object')?base.data:{};
  var nextData=(next&&next.data&&typeof next.data==='object')?next.data:{};
  var data={};
  Object.keys(baseData).forEach(function(key){data[key]=baseData[key]});
  Object.keys(nextData).forEach(function(key){
    var value=nextData[key];
    if(value===undefined||value===null||value==='')return;
    data[key]=value;
  });
  merged.data=data;
  merged.ts=Math.max(Number((base&&base.ts)||0),Number((next&&next.ts)||0))||merged.ts;
  return merged;
}
function chatDebugNormalizeRecords(list){
  var out=[],factIndexes={},cacheIndexes={};
  (Array.isArray(list)?list:[]).forEach(function(record){
    if(!record||typeof record!=='object')return;
    var cacheKey=chatDebugCacheDiagKey(record);
    if(cacheKey){
      var cacheIndex=cacheIndexes[cacheKey];
      if(cacheIndex===undefined){
        cacheIndexes[cacheKey]=out.length;
        out.push(record);
        return;
      }
      out[cacheIndex]=chatDebugMergeCacheDiag(out[cacheIndex],record);
      return;
    }
    var signature=chatDebugFactRecallSignature(record);
    if(!signature){out.push(record);return;}
    var existingIndex=factIndexes[signature];
    if(existingIndex===undefined){
      factIndexes[signature]=out.length;
      out.push(record);
      return;
    }
    if(chatDebugFactRecallPriority(record)>chatDebugFactRecallPriority(out[existingIndex]))out[existingIndex]=record;
  });
  return out;
}
function chatLoadDebugRecords(){
  try{
    chatDebugRecords=chatDebugPrune(JSON.parse(localStorage.getItem(CHAT_DEBUG_KEY)||'[]'));
    chatSaveDebugRecords();
  }catch(e){chatDebugRecords=[]}
  chatRenderDebugRecords();
}
function chatSaveDebugRecords(){
  chatDebugRecords=chatDebugPrune(chatDebugRecords);
  if(chatStoreJson(CHAT_DEBUG_KEY,chatDebugRecords))return;
  chatDebugRecords=chatDebugKeepRecords(chatDebugRecords,80);
  chatStoreJson(CHAT_DEBUG_KEY,chatDebugRecords);
}
function chatDebugLine(record){
  var d=new Date(record.ts||Date.now());
  var tm=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+':'+String(d.getSeconds()).padStart(2,'0');
  var text=record.text||'';
  if(record&&record.event&&record.event!=='gateway'&&record.data&&typeof record.data==='object'){
    try{text=chatFormatDebug(record.event,record.data)}catch(e){}
  }
  return '['+tm+'] '+text;
}
function chatDebugRecordKind(record,text){
  var ev=record&&record.event?String(record.event):'';
  text=String(text||'');
  if(ev==='intent_rewrite'||text.indexOf('🧠 意图改写')>=0)return 'intent';
  if(ev==='usage'||text.indexOf('用量统计')>=0)return 'usage';
  if(ev==='done'||text.indexOf('请求完成')>=0)return 'done';
  if(text.indexOf('缓存诊断')>=0||text.indexOf('缓存读取')>=0||text.indexOf('缓存创建')>=0||text.indexOf('CACHE')>=0)return 'cache';
  if(ev==='error'||text.indexOf('请求错误')>=0)return 'error';
  if((ev==='digest_batch'||ev==='digest_result'||ev==='trim_result')&&record.data&&record.data.ok===false)return 'error';
  if(text.indexOf('当日截断总结失败')>=0||text.indexOf('总结更新失败')>=0)return 'error';
  return 'info';
}
function chatIntentRewriteFromDebug(data){
  if(!data||typeof data!=='object')return null;
  var source=data.intent_rewrite;
  if(!source&&data.recall_diag&&typeof data.recall_diag==='object')source=data.recall_diag.rewrite;
  if(!source||typeof source!=='object')return null;
  var out={};
  Object.keys(source).forEach(function(k){out[k]=source[k]});
  if(out.original_query===undefined)out.original_query=data.recall_query||'';
  if(out.semantic_query===undefined&&out.rewritten_query!==undefined)out.semantic_query=out.rewritten_query;
  if(out.rewritten_query===undefined&&out.semantic_query!==undefined)out.rewritten_query=out.semantic_query;
  if(out.debug_id===undefined)out.debug_id=data.debug_id||'';
  if(out.elapsed_ms===undefined&&data.recall_diag&&Array.isArray(data.recall_diag.phases)){
    var phase=data.recall_diag.phases.find(function(item){return item&&item.name==='意图改写'});
    if(phase&&phase.seconds!==undefined)out.elapsed_ms=Math.round(Number(phase.seconds||0)*1000);
  }
  return out;
}
function chatIntentOneLine(value,fallback){
  var text=String(value===undefined||value===null?'':value).replace(/\s+/g,' ').trim();
  return text||fallback||'无';
}
function chatFormatIntentRewrite(data){
  data=data&&typeof data==='object'?data:{};
  var original=chatIntentOneLine(data.original_query,'无');
  var semantic=chatIntentOneLine(data.semantic_query!==undefined?data.semantic_query:data.rewritten_query,'（无语义查询）');
  var keywords=Array.isArray(data.keywords)?data.keywords.map(function(x){return chatIntentOneLine(x,'')}).filter(Boolean).join('、'):'无';
  function listText(value){
    return Array.isArray(value)?(value.map(function(x){return chatIntentOneLine(x,'')}).filter(Boolean).join('、')||'无'):'无';
  }
  var topics=listText(data.topics);
  var situations=listText(data.situations);
  var entities=listText(data.entities);
  var timeScope=chatIntentOneLine(data.time_scope,'未知');
  var intent=chatIntentOneLine(data.intent,'未知');
  var sourceNames={remote_analyzer:'远程分析器',local_structured:'本地结构化',local_structured_fallback:'远程失败后的本地结构化',local_intent_gate:'本地意图门',pending:'待处理'};
  var source=sourceNames[data.source]||chatIntentOneLine(data.source,'未知');
  var routeNames={original:'原始句',exact:'精确核心词',semantic:'语义查询',context:'最近上下文'};
  var routes=Array.isArray(data.embedding_queries)?data.embedding_queries:[];
  var routeText=routes.length?routes.map(function(item){
    item=item&&typeof item==='object'?item:{};
    return (routeNames[item.kind]||item.kind||'未知')+'＝'+chatIntentOneLine(item.query,'无');
  }).join('｜'):'无';
  var need=data.need_recall===false?'否':(data.need_recall===true?'是':'未知');
  var confidence=Number(data.confidence);
  var confidenceText=isFinite(confidence)?Math.max(0,Math.min(1,confidence)).toFixed(2):'未知';
  var elapsed=data.elapsed_ms;
  if(elapsed===undefined||elapsed===null)elapsed=data.rewrite_elapsed_ms;
  if(elapsed===undefined||elapsed===null){
    var seconds=Number(data.elapsed_seconds);
    elapsed=isFinite(seconds)?Math.round(seconds*1000):'-';
  }
  var elapsedText=elapsed==='-'?'未知':Math.max(0,Math.round(Number(elapsed)||0))+'ms';
  var status=chatIntentOneLine(data.status,data.used===true?'已完成':'未改写（回退原始查询）');
  var failureCode=chatIntentOneLine(data.failure_code,'无');
  var failureReason=chatIntentOneLine(data.failure_reason,'无');
  var decision=chatIntentOneLine(data.decision_reason||data.local_intent_reason,'无');
  var flags=[];
  if(data.requested===false)flags.push('未请求远程改写');
  if(data.downgraded)flags.push('已降级');
  if(data.model_veto_ignored)flags.push('忽略模型误否决');
  if(data.dual_hit_count!==undefined)flags.push('多路共同命中 '+(Number(data.dual_hit_count)||0)+' 条');
  return '🧠 意图改写｜'+status+'\n'
    +'📝 原始 query：'+original+'\n'
    +'✍️ 语义 query：'+semantic+'\n'
    +'🧭 结构化意图：'+intent+'｜时间 '+timeScope+'\n'
    +'🏷️ 主题：'+topics+'\n'
    +'🎬 场景：'+situations+'\n'
    +'👤 实体：'+entities+'\n'
    +'🔑 提取关键词：'+keywords+'\n'
    +'🛣️ Embedding 路由：'+routeText+'\n'
    +'🎯 是否需要召回：'+need+'\n'
    +'🎚️ 改写确信度：'+confidenceText+'\n'
    +'🧩 改写来源：'+source+'｜决策 '+decision+(flags.length?'｜'+flags.join('｜'):'')+'\n'
    +'⚠️ 失败诊断：'+failureCode+(failureReason!=='无'?'｜'+failureReason:'')+'\n'
    +'⏱️ 改写耗时：'+elapsedText;
}
function chatIntentRewriteSignature(data){
  data=data&&typeof data==='object'?data:{};
  return [data.debug_id||'',data.original_query||'',data.semantic_query||data.rewritten_query||'',data.need_recall,data.confidence,data.elapsed_ms,JSON.stringify(data.embedding_queries||[]),JSON.stringify(data.topics||[]),JSON.stringify(data.situations||[])].join('|');
}
function chatHasIntentRewriteRecord(data){
  var sig=chatIntentRewriteSignature(data);
  return chatDebugRecords.some(function(record){
    return record&&record.event==='intent_rewrite'&&chatIntentRewriteSignature(record.data)===sig;
  });
}
function chatDecorateDebugBody(html,record){
  var amountInfo=chatDebugRecordCostAmount(record);
  if(amountInfo&&amountInfo.text){
    var safeAmount=esc(amountInfo.text);
    var amountClass='chat-cost-amount'+(amountInfo.status==='unknown'?' chat-cost-amount-unknown':'')+(amountInfo.status==='estimated'?' chat-cost-amount-estimated':'')+(amountInfo.status==='calculated'?' chat-cost-amount-calculated':'');
    html=html.replace(safeAmount,'<strong class="'+amountClass+'">'+safeAmount+'</strong>');
  }
  html=html.replace(/(缓存读取[:：]\s*)([0-9][0-9,]*)/g,'$1<span class="chat-debug-cache-number">$2</span>');
  html=html.replace(/(缓存创建[:：]\s*)([0-9][0-9,]*)/g,'$1<span class="chat-debug-cache-number">$2</span>');
  html=html.replace(/(cache_read(?:_input)?_tokens[=:：]\s*)([0-9][0-9,]*)/gi,'$1<span class="chat-debug-cache-number">$2</span>');
  html=html.replace(/(cache_creation(?:_input)?_tokens[=:：]\s*)([0-9][0-9,]*)/gi,'$1<span class="chat-debug-cache-number">$2</span>');
  return html;
}
var CHAT_DEBUG_TOPICS=[
  {key:'request',label:'请求与传输'},
  {key:'cache',label:'缓存'},
  {key:'recall',label:'召回与 Fact'},
  {key:'timing',label:'计时'},
  {key:'usage',label:'用量与计费'},
  {key:'trim',label:'截断与总结'},
  {key:'error',label:'错误'},
  {key:'other',label:'其他'}
];
function chatDebugTopicLabel(topic){
  for(var i=0;i<CHAT_DEBUG_TOPICS.length;i++){if(CHAT_DEBUG_TOPICS[i].key===topic)return CHAT_DEBUG_TOPICS[i].label}
  return '其他';
}
function chatDebugTopicRank(topic){
  for(var i=0;i<CHAT_DEBUG_TOPICS.length;i++){if(CHAT_DEBUG_TOPICS[i].key===topic)return i}
  return CHAT_DEBUG_TOPICS.length;
}
function chatDebugRecordTopic(record,text){
  var ev=record&&record.event?String(record.event):'';
  var data=(record&&record.data&&typeof record.data==='object')?record.data:{};
  text=String(text||'');
  if(ev==='error')return 'error';
  if(ev==='meta'||ev==='tool')return 'request';
  if(ev==='usage'||ev==='done')return 'usage';
  if(ev==='latency')return 'timing';
  if(ev==='intent_rewrite'||ev==='memory')return 'recall';
  if(ev==='daily_digest'||ev==='daily_digest_wait'||ev==='daily_digest_edit')return 'trim';
  if(ev==='digest_batch'||ev==='digest_result'||ev==='trim_result')return 'trim';
  if(ev==='auto_clean')return 'recall';
  if(ev==='gateway')return 'other';
  if(ev==='debug'){
    if(data.mode==='new_session')return 'request';
    if(data.timing_summary||data.timing_stages)return 'timing';
    if(data.latency_probe)return 'timing';
    if(data.mcp_error)return 'request';
    if(data.cache_anchors||data.canonical_changes)return 'cache';
    if(data.fact_stats_queued||data.recall_error||data.recall_query||data.memory_chars!==undefined)return 'recall';
  }
  if(text.indexOf('截断')>=0||text.indexOf('总结')>=0)return 'trim';
  if(text.indexOf('缓存')>=0)return 'cache';
  if(text.indexOf('Fact')>=0||text.indexOf('召回')>=0)return 'recall';
  return 'other';
}
function chatDebugRoundOpener(record){
  if(!record)return false;
  if(record.event==='meta')return true;
  return record.event==='debug'&&record.data&&record.data.mode==='new_session';
}
function chatDebugGroupedIndexes(list){
  // 调试台是流式日志，到达顺序天生打散：缓存诊断被意图改写和 Fact 召回顶开，
  // 三条计时也各来各的。这里按「一轮请求」切段，段内按主题稳定排序，
  // 让同类紧挨在一起；每条记录自己的时间戳仍然如实显示。
  list=Array.isArray(list)?list:[];
  var segments=[],current=null;
  list.forEach(function(record,index){
    if(!current||chatDebugRoundOpener(record)){current=[];segments.push(current)}
    current.push(index);
  });
  var out=[];
  segments.forEach(function(indexes){
    indexes.map(function(index){
      var record=list[index];
      var text='';
      try{text=chatDebugLine(record)}catch(e){text=''}
      return {index:index,topic:chatDebugRecordTopic(record,text)};
    }).map(function(item,order){
      item.order=order;
      return item;
    }).sort(function(a,b){
      var diff=chatDebugTopicRank(a.topic)-chatDebugTopicRank(b.topic);
      return diff!==0?diff:(a.order-b.order);
    }).forEach(function(item){out.push(item)});
  });
  return out;
}
function chatDebugRecordHtml(record,index){
  var line=chatDebugLine(record);
  var m=line.match(/^\[([0-9:]+)\]\s*([\s\S]*)$/);
  var time=m?m[1]:'--:--:--';
  var body=m?m[2]:line;
  var kind=chatDebugRecordKind(record,body);
  var html=record&&record.event==='debug'&&record.data&&record.data.request_details
    ?chatFormatRequestAccountingHtml(record.data)
    :chatDecorateDebugBody(esc(body),record);
  if(chatDebugRecordTopic(record,body)==='cache'){
    var foldKey=String((record.data||{}).debug_id||record.ts||index);
    html='<details class="chat-cache-diagnostic-fold" data-cache-diag-key="'+esc(foldKey)+'"><summary>🧊 缓存诊断 <span>点击展开 / 收起</span></summary>'+html+'</details>';
  }
  return '<div class="chat-debug-record chat-debug-'+kind+'"><span class="chat-debug-time">['+esc(time)+']</span><button class="chat-debug-copy" type="button" data-debug-copy-index="'+index+'" aria-label="复制此调试模块" title="复制此调试模块"><svg class="chat-debug-copy-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="1.5"/><path d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8"/></svg><svg class="chat-debug-copy-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.2 4.2L19 6.5"/></svg></button><div class="chat-debug-body">'+html+'</div></div>';
}
function chatRenderDebugRecords(){
  var el=document.getElementById('chat-debug');
  if(!el)return;
  var opened=new Set(Array.from(el.querySelectorAll('details[data-cache-diag-key][open]')).map(function(node){return node.dataset.cacheDiagKey}));
  chatDebugRecords=chatDebugPrune(chatDebugRecords);
  if(!chatDebugRecords.length){
    el.innerHTML='<div class="chat-debug-empty">暂无调试记录。这里会保留最近一天的聊天调试信息。</div>';
    chatScrollDebugBottom();
    return;
  }
  var html='',lastTopic='';
  chatDebugGroupedIndexes(chatDebugRecords).forEach(function(item){
    if(item.topic!==lastTopic){
      html+='<div class="chat-debug-topic"><span>'+esc(chatDebugTopicLabel(item.topic))+'</span></div>';
      lastTopic=item.topic;
    }
    html+=chatDebugRecordHtml(chatDebugRecords[item.index],item.index);
  });
  el.innerHTML=html;
  el.querySelectorAll('details[data-cache-diag-key]').forEach(function(node){node.open=opened.has(node.dataset.cacheDiagKey)});
  chatScrollDebugBottom();
}
function chatScrollDebugBottom(){
  var el=document.getElementById('chat-debug');
  if(!el)return;
  function scroll(){el.scrollTop=el.scrollHeight}
  scroll();
  if(chatDebugScrollRaf&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(chatDebugScrollRaf);
  if(typeof requestAnimationFrame==='function'){
    chatDebugScrollRaf=requestAnimationFrame(function(){
      scroll();
      chatDebugScrollRaf=requestAnimationFrame(scroll);
    });
  }
  clearTimeout(chatDebugScrollTimer);
  chatDebugScrollTimer=setTimeout(scroll,260);
}
function chatFormatRecallDiag(data){
  data=data||{};
  var diag=(data.recall_diag&&typeof data.recall_diag==='object')?data.recall_diag:null;
  if(!diag)return '🧠 Fact 召回｜本轮注入 '+(data.memory_chars||0)+' 字';
  var recallMode=diag.recall_mode||data.recall_mode||'fact_only';
  var modeMeta=chatRecallModeMeta(recallMode);
  var sources=(diag.sources&&typeof diag.sources==='object')?diag.sources:{};
  var hasSources=Object.keys(sources).length>0;
  if(!hasSources){
    var skipped=diag.low_information_skipped?'｜低信息消息，已跳过查询':'';
    return '🧠 Fact 召回｜本轮注入 '+(data.memory_chars||diag.memory_chars||0)+' 字'+skipped;
  }
  var final=(diag.final_injected&&typeof diag.final_injected==='object')?diag.final_injected:{};
  var counts=(diag.counts&&typeof diag.counts==='object')?diag.counts:{};
  var phases=Array.isArray(diag.phases)?diag.phases:[];
  function sec(v){
    var n=Number(v||0);
    if(!isFinite(n))n=0;
    return n.toFixed(3)+'秒';
  }
  function src(key,title,unit){
    var item=(sources[key]&&typeof sources[key]==='object')?sources[key]:{};
    var count=item.count;
    if(count===undefined||count===null)count=item.total||0;
    return title+' '+count+(unit||'条')+'（'+(item.source||'未知')+'，'+sec(item.seconds)+'）';
  }
  var factStore=(sources.fact_store&&typeof sources.fact_store==='object')?sources.fact_store:{};
  var factVectors=(sources.fact_vectors&&typeof sources.fact_vectors==='object')?sources.fact_vectors:{};
  var phaseText=phases.filter(function(p){return p&&typeof p==='object'}).map(function(p){
    return String(p.name||'未知阶段')+' '+sec(p.seconds);
  }).join('｜')||'无';
  var lines=['🧠 Fact 召回｜'+modeMeta.label+'｜本轮注入 '+(data.memory_chars||diag.memory_chars||0)+' 字｜总耗时 '+sec(diag.total_seconds)];
  var factSelection=(diag.fact_selection&&typeof diag.fact_selection==='object')?diag.fact_selection:{};
  var candidateSources=(diag.candidate_sources&&typeof diag.candidate_sources==='object')?diag.candidate_sources:{};
  var filterReasons=(diag.filter_reasons&&typeof diag.filter_reasons==='object')?diag.filter_reasons:{};
  var selectedStats=(diag.selected_fact_stats&&typeof diag.selected_fact_stats==='object')?diag.selected_fact_stats:{};
  var sourceNames={vector_original:'原始向量',vector_exact:'精确核心词向量',vector_semantic:'语义向量',vector_context:'上下文向量',vector_expand_1:'扩展向量1',vector_expand_2:'扩展向量2',vector_expanded:'扩大向量',lexical_ngram:'中文词法',lexical_exact_rare:'稀有词精确命中',keyword_fallback:'关键词',exact_original:'原句精确路由',quoted_phrase:'用户引用短语',exact_phrase:'精确短语',exact_phrase_weak:'单轴短语',exact_alias:'对象/别名',fact_field:'属性',exact_number:'数字/型号',polarity_match:'极性一致',polarity_conflict:'极性冲突',explicit_all:'完整查询'};
  var reasonNames={duplicate_version_group:'版本组重复',result_limit:'结果上限',polarity_conflict:'极性冲突',insufficient_topic_evidence:'缺少主题证据',missing_target_axis:'缺少目标主题轴',missing_speech_evidence:'正文没有“说什么”证据',missing_query_anchor:'缺少查询锚点',current_property_not_asserted:'正文未明确陈述当前属性',time_scope_today_mismatch:'不符合今天时间范围',time_scope_recent_mismatch:'不符合近期时间范围',stale_current_state:'当前状态已陈旧',insufficient_hybrid_evidence:'词法/向量联合证据不足',below_quality_floor:'低于质量门槛',near_duplicate:'正文近重复',character_budget:'字符预算'};
  var sourceText=Object.keys(candidateSources).map(function(key){return (sourceNames[key]||key)+' '+candidateSources[key]}).join('｜')||'无';
  var filterText=Object.keys(filterReasons).map(function(key){return (reasonNames[key]||key)+' '+filterReasons[key]}).join('｜')||'无';
  var selectedKeys=Array.isArray(diag.selected_fact_keys)?diag.selected_fact_keys:[];
  var seenGroups={};
  var evidenceText=Object.keys(selectedStats).map(function(key){
    var stat=selectedStats[key]||{};
    var group=String(stat.version_group_id||key);
    if(seenGroups[group])return '';
    seenGroups[group]=true;
    var matched=(Array.isArray(stat.match_sources)?stat.match_sources:[]).slice(0,3).map(function(source){return sourceNames[source]||source}).join('+');
    return key+' '+Number(stat.score||0).toFixed(3)+(matched?'（'+matched+'）':'');
  }).filter(Boolean).slice(0,5).join('｜')||'无';
  var rewrite=(diag.rewrite&&typeof diag.rewrite==='object')?diag.rewrite:{};
  var embeddingRoutes=Array.isArray(rewrite.embedding_queries)?rewrite.embedding_queries:[];
  var routeNames={original:'原始句',exact:'精确词',semantic:'语义',context:'上下文'};
  var embeddingText=embeddingRoutes.map(function(item){
    item=item&&typeof item==='object'?item:{};
    return (routeNames[item.kind]||item.kind||'未知')+'＝'+String(item.query||'').replace(/\s+/g,' ').slice(0,90);
  }).join('｜')||'无';
  var lexicalQuery=(diag.lexical_query&&typeof diag.lexical_query==='object')?diag.lexical_query:{};
  var lexicalText='核心词 '+((lexicalQuery.core_terms||[]).join('、')||'无')+'｜锚点 '+((lexicalQuery.query_anchors||[]).join('、')||'无');
  var preview=Array.isArray(diag.candidate_preview)?diag.candidate_preview:[];
  var candidateText=preview.slice(0,8).map(function(item){
    item=item&&typeof item==='object'?item:{};
    var vectors=(item.vector_scores&&typeof item.vector_scores==='object')?item.vector_scores:{};
    var ranks=(item.vector_ranks&&typeof item.vector_ranks==='object')?item.vector_ranks:{};
    var vectorText=Object.keys(vectors).slice(0,4).map(function(key){
      var rank=ranks[key]?('#'+ranks[key]):'';
      return (routeNames[key]||key)+' '+Number(vectors[key]||0).toFixed(3)+rank;
    }).join('，')||'无向量';
    var verdict=item.selected?'入选':(reasonNames[item.rejection_reason]||item.rejection_reason||'未入选');
    var content=String(item.content_preview||'').replace(/\s+/g,' ').slice(0,96);
    return (item.selected?'✅ ':'❌ ')+(item.fact_id||'-')+'｜'+verdict+'｜证据 '+(item.evidence_class||'-')+'｜总分 '+Number(item.score||0).toFixed(3)+'｜相似 '+Number(item.similarity||0).toFixed(3)+'｜词法 '+Number(item.lexical_score||0).toFixed(3)+'｜路由 '+(item.route_count||Object.keys(vectors).length)+'｜'+vectorText+(content?'｜'+content:'');
  }).join('\n')||'无候选';
  var factGeneration=String(diag.fact_generation||factStore.generation||'');
  var vectorGeneration=String(diag.vector_generation||factVectors.generation||'');
  var pathB=String(diag.fact_recall_path||'').toLowerCase()==='b';
  var rewriteOutput=(diag.rewrite_output&&typeof diag.rewrite_output==='object')?diag.rewrite_output:{};
  var pathBRewrite=pathB?JSON.stringify(rewriteOutput):'';
  var exemptionEvents=Array.isArray(diag.exemption_events)?diag.exemption_events:[];
  var fallbackRecovered=Array.isArray(diag.fallback_recovered)?diag.fallback_recovered:[];
  var refine=(diag.refine&&typeof diag.refine==='object')?diag.refine:{};
  var pathBExemptions=exemptionEvents.map(function(item){
    return (item.fact_id||'-')+' '+Number(item.score||0).toFixed(3)+'｜'+(item.reason||'-')+'｜'+((item.waived_rules||[]).join(',')||'-');
  }).join('；')||'无';
  var pathBFallback=fallbackRecovered.map(function(item){
    return (item.fact_id||'-')+' '+Number(item.score||0).toFixed(3)+'｜从 '+(item.recovered_from||'-')+' 捞回';
  }).join('；')||'未触发';
  var refineCandidates=Array.isArray(refine.candidates)?refine.candidates:[];
  var pathBRefine=refineCandidates.map(function(item){
    return '#'+(item.number||'-')+' '+(item.fact_id||'-')+' '+Number(item.score||0).toFixed(3);
  }).join('；')||'无候选';
  pathBRefine+='｜返回 '+((refine.returned_ids||[]).join(',')||'无')+'｜'+(refine.status||'-');
  function shortGeneration(value){return value?value.slice(0,12):'-'}
  lines.push('📦 Fact 数据｜'+src('fact_store','正文')+'｜'+src('fact_vectors','向量')+'｜有效 '+(factStore.active||counts.entity_fact_entries||0)+' 条｜generation '+shortGeneration(factGeneration)+'/'+shortGeneration(vectorGeneration)+'｜索引 '+(diag.fact_index_version||'-'));
  lines.push('✍️ 检索改写｜'+String(rewrite.semantic_query||'无')+'｜来源 '+String(rewrite.source||'未知'));
  lines.push('🛣️ 向量查询｜'+embeddingText);
  lines.push('🔤 词法查询｜'+lexicalText);
  lines.push('🔎 候选生成｜精确 '+(counts.exact_candidates||0)+'｜向量 '+(counts.vector_matched||0)+'｜关键词 '+(counts.keyword_matched||0)+'｜扩大 '+(counts.expanded_vector_added||0)+'｜版本组 '+(counts.fact_version_groups||0));
  lines.push('🧷 候选证据｜'+sourceText);
  lines.push('🛡 过滤原因｜'+filterText);
  lines.push('🎯 最终注入｜Fact 版本组 '+(final.entity_facts||0)+'｜无命中 '+(diag.fact_miss?'是':'否')+'｜字符 '+(factSelection.selected_chars||0)+'/'+(factSelection.char_budget||0));
  lines.push('📐 质量门槛｜分数 '+Number(factSelection.score_floor||0).toFixed(3)+'｜最多 '+(factSelection.selected_limit||0)+' 组｜过滤 '+(diag.dropped_by_budget||0));
  lines.push('🔑 入选证据｜'+evidenceText);
  lines.push('🧪 候选逐条诊断｜\n'+candidateText);
  if(pathB){
    lines.push('🅱️ B 改写完整 JSON｜'+pathBRewrite);
    lines.push('🪶 B 过滤豁免｜'+pathBExemptions);
    lines.push('🛟 B 强制保底｜'+pathBFallback);
    lines.push('🧹 B 精筛｜'+pathBRefine);
  }
  lines.push('🔑 Fact keys｜'+selectedKeys.length+' 个'+(selectedKeys.length?'｜'+selectedKeys.slice(0,8).join('，'):''));
  lines.push('⏱ 耗时明细｜'+phaseText);
  lines.push('🧮 明细合计 '+sec(diag.phase_sum_seconds)+'｜实际总耗时 '+sec(diag.total_seconds));
  return lines.join('\n');
}
function chatFormatFactStatsLine(data){
  data=data&&typeof data==='object'?data:{};
  return '📈 Fact 召回统计｜最终注入 '+(data.fact_stats_count||0)+' 条｜模式：'+chatRecallModeDisplayLabel(data.recall_mode)+'｜epoch '+(data.recall_mode_epoch||0)+'｜异步写入';
}
var CHAT_DIAG_TOKEN_LABELS={
  body:'正文/其他文本',native_thinking:'原生思考正文',pseudo_thinking:'伪思考',
  signature:'原生思考签名',redacted_thinking:'加密思考',recall:'召回',
  backend_switch:'后端切换通知',worldbook:'世界书',memory_pack:'固定记忆包',
  daily_digest:'当日截断总结',session_anchor:'会话首条锚点',
  thinking_instruction:'思考提示词',tool_call:'工具调用参数',tool_result:'工具返回结果',
  tools_schema:'工具定义',image:'图片',document:'文档',unknown_block:'其他非文本块'
};
var CHAT_DIAG_HIDDEN_PARTS={
  current_time:true,time_gap:true,context_wrapper:true,reply_target:true,
  time_reply_hint:true,time_protocol:true
};
var CHAT_DIAG_REQUEST_AREAS={
  system:'系统区',history:'历史区',current:'当前用户消息',
  continuation:'本轮工具续传',tools:'工具定义'
};
function chatDiagTokenText(value,fallback){
  if(value===null||value===undefined||value==='')return fallback||'未记录';
  var n=Number(value);
  return isFinite(n)?dsNum(Math.round(n))+' token':(fallback||'未记录');
}
function chatDiagSnapshotToken(row){
  if(!row)return '未记录';
  if(row.estimated_tokens===null)return '—';
  return chatDiagTokenText(row.estimated_tokens);
}
function chatDiagActualToken(value){
  return value===null||value===undefined?'未返回':chatDiagTokenText(value);
}
function chatDiagNumber(value){
  return value===null||value===undefined?'未返回':String(value);
}
function chatDiagPolicy(value){
  return value===false?'关闭':value===true?'保留':'未记录';
}
function chatDiagPartLabel(kind){
  return CHAT_DIAG_TOKEN_LABELS[kind]||kind;
}
function chatDiagStatus(data){
  return ({complete:'已完成',failed:'失败',upstream_returned:'已收到上游返回'}[data&&data.diagnostic_status]||'等待上游用量');
}
function chatDiagUsageLine(prefix,usage){
  var u=usage||{};
  return prefix+'输入总计 '+chatDiagActualToken(u.input_total)+' = 普通输入 '+chatDiagActualToken(u.input_uncached)+
    ' + 缓存读取 '+chatDiagActualToken(u.cache_read)+' + 缓存创建 '+chatDiagActualToken(u.cache_create)+
    '\n  输出合计 '+chatDiagActualToken(u.output)+'｜原生思考（输出子集）'+chatDiagActualToken(u.thinking)+
    '｜缓存命中率 '+(u.cache_hit_percent===null||u.cache_hit_percent===undefined?'未返回':u.cache_hit_percent+'%')+
    '\n  缓存创建分档：5m '+chatDiagActualToken(u.cache_create_5m)+' / 1h '+chatDiagActualToken(u.cache_create_1h);
}
function chatDiagShouldHidePart(kind){
  return !!CHAT_DIAG_HIDDEN_PARTS[kind];
}
function chatDiagCacheSummary(data){
  data=data&&typeof data==='object'?data:{};
  var meta=chatCacheStrategyMeta(data.cache_strategy||'single_5m');
  var compare=data.cache_fingerprint&&data.cache_fingerprint.compare_previous;
  var compareText=compare&&typeof compare==='object'
    ?(compare.common_prefix_token_estimate!==undefined
      ?'可复用前缀约 '+chatDiagTokenText(compare.common_prefix_token_estimate)+'（'+(compare.common_prefix_segments||0)+' 段）'
      :'上一轮前缀暂无比较')
    :'上一轮前缀暂无比较';
  return meta.label+'｜TTL '+(data.prompt_cache_ttl||'上游决定')+'｜'+compareText;
}
function chatFormatRequestAccounting(data){
  data=data&&typeof data==='object'?data:{};
  var request=data.request_details||{};
  var lines=['🧊 缓存诊断｜请求 '+(data.debug_id||'-')+'｜'+(request.model||'-')+'｜'+chatDiagStatus(data)];
  lines.push('📊 实际用量（上游 usage）');
  if(data.diagnostic_usage_total)lines.push(chatDiagUsageLine('  整次聊天累计：',data.diagnostic_usage_total));
  else lines.push('  尚无完整累计用量；未返回的字段不会记作 0。');
  lines.push('  缓存创建含新尾部写入及重建；创建量大于 0 不代表整段缓存失效。');
  lines.push('📋 历史保留设置（仅控制下一轮发送历史）');
  [
    ['原生思考','retain_native_thinking_history'],['伪思考','retain_pseudo_thinking_history'],
    ['召回','retain_recall_history'],['后端切换通知','retain_backend_switch_history']
  ].forEach(function(entry){lines.push('  '+entry[0]+'：'+chatDiagPolicy(data[entry[1]]));});
  lines.push('  本轮思考模式：'+(request.thinking_type||'off')+'｜固定预算 '+chatDiagNumber(request.thinking_budget)+
    '｜最大输出 '+chatDiagNumber(request.max_output_tokens)+' token');
  var cleanup=data.history_cleanup;
  if(cleanup){
    lines.push('🧹 清理账单（新用户轮次开始时执行一次）');
    lines.push('  来源 '+(data.history_source||'-')+'｜读取 '+(cleanup.before&&cleanup.before.messages||0)+' 条 → 清理后 '+(cleanup.after&&cleanup.after.messages||0)+' 条');
    lines.push('  清理前 '+chatDiagSnapshotToken(cleanup.before)+' → 清理后 '+chatDiagSnapshotToken(cleanup.after)+'｜移除 '+chatDiagSnapshotToken(cleanup.removed));
    lines.push('  网关上下文处理：'+(cleanup.strip_all_context?'整块清理（模式切换/召回关闭/策略或空闲到期）':'按各历史开关过滤')+
      '｜原生思考清理 '+chatDiagNumber((cleanup.native||{}).messages)+' 条消息 / '+chatDiagNumber((cleanup.native||{}).blocks)+' 块'+
      '｜伪思考清理 '+chatDiagNumber((cleanup.pseudo||{}).messages)+' 条消息 / '+chatDiagNumber((cleanup.pseudo||{}).spans)+' 段');
    var keys=['native_thinking','pseudo_thinking','recall','backend_switch','signature','redacted_thinking'];
    Object.keys((cleanup.removed||{}).parts||{}).forEach(function(k){
      if(keys.indexOf(k)<0&&!chatDiagShouldHidePart(k))keys.push(k);
    });
    keys.forEach(function(k){
      var before=((cleanup.before||{}).parts||{})[k];
      var after=((cleanup.after||{}).parts||{})[k];
      var removed=((cleanup.removed||{}).parts||{})[k];
      lines.push('  '+chatDiagPartLabel(k)+'：'+chatDiagSnapshotToken(before)+' → '+chatDiagSnapshotToken(after)+'｜移除 '+chatDiagSnapshotToken(removed));
    });
  }else lines.push('🧹 清理账单：旧日志未记录。');
  var describeRequest=function(snapshot,prefix){
    snapshot=snapshot||{};
    lines.push(prefix+chatDiagSnapshotToken(snapshot)+'｜'+(snapshot.messages||0)+' 条消息');
    Object.keys(CHAT_DIAG_REQUEST_AREAS).forEach(function(key){
      var area=(snapshot.areas||{})[key];
      if(!area)return;
      lines.push('  '+CHAT_DIAG_REQUEST_AREAS[key]+'合计：'+chatDiagSnapshotToken(area));
      Object.keys(area.parts||{}).forEach(function(kind){
        if(chatDiagShouldHidePart(kind))return;
        lines.push('    '+chatDiagPartLabel(kind)+'：'+chatDiagSnapshotToken(area.parts[kind]));
      });
    });
  };
  lines.push('🧾 输入 token 明细（网关组装后的请求，各区域互不重复）');
  describeRequest(request,'  请求合计：');
  var latest=(request.areas||{}).current||{},history=(request.areas||{}).history||{};
  lines.push('📥 本轮动态注入 / 最终历史残留（仅保留可发送内容）');
  ['recall','backend_switch','native_thinking','pseudo_thinking'].forEach(function(kind){
    lines.push('  '+chatDiagPartLabel(kind)+'：本轮 '+chatDiagSnapshotToken((latest.parts||{})[kind])+'｜最终历史 '+chatDiagSnapshotToken((history.parts||{})[kind]));
  });
  var rounds=Array.isArray(data.diagnostic_rounds)?data.diagnostic_rounds:[];
  rounds.forEach(function(round){
    lines.push('📝 上游第 '+round.round+' 次调用（'+(round.round===1?'首次请求':'工具续轮')+'，'+(round.ok?'成功':'失败')+'）');
    lines.push(chatDiagUsageLine('  ',round.usage));
    lines.push('  输出 token 明细（思考已包含在输出合计内）：');
    Object.keys((round.output||{}).parts||{}).forEach(function(kind){
      if(chatDiagShouldHidePart(kind))return;
      lines.push('    '+chatDiagPartLabel(kind)+'：'+chatDiagSnapshotToken(round.output.parts[kind]));
    });
    if(rounds.length>1)describeRequest(round.request,'  此次输入：');
  });
  if(rounds.length>1)lines.push('  多次调用的输入分别计费；上方整次累计已相加，历史清理只执行一次。');
  (data.diagnostic_failed_attempts||[]).forEach(function(attempt,index){
    lines.push('失败候选 '+(index+1)+'（未计入成功轮次累计）');
    lines.push(chatDiagUsageLine('  已收到的用量：',attempt.usage));
    lines.push('  未返回的用量无法确认，不能据此认定没有计费。');
  });
  lines.push('请求拆分 token 为网关侧计算值；实际计费以每次上游 usage 为准。签名、加密思考和图片不强行换算。');
  var boundaryLabels={cache_1h:'1h 缓存活动边界',round_limit:'达到真实轮数上限',manual_trim:'手动完整轮次截断',manual_sync:'手动截断（旧记录）',pending_rebuild:'已准备操作后的下一条消息'};
  lines.push('缓存设置：'+chatDiagCacheSummary(data)+'｜重建边界 '+(boundaryLabels[data.cache_rebuild_boundary]||'未触发')+
    '｜策略召回保留基线 '+chatDiagNumber(data.recall_history_retention_seconds)+' 秒｜空闲 '+chatDiagNumber(data.idle_seconds)+' 秒');
  lines.push('召回路径：'+(data.fact_recall_mode?chatFactRecallModeMeta(data.fact_recall_mode).label:'未记录')+
    '｜召回状态：'+(data.recall_enabled===false?'关闭':(data.gateway_context_injected?'已注入':'无注入')));
  lines.push('缓存锚点：'+(data.cache_anchors||[]).join('，'));
  lines.push('历史冻结/恢复记录：'+(data.canonical_changes||[]).join('；'));
  return lines.join('\n');
}
function chatDiagHtmlTable(title,rows){
  if(!rows.length)return '';
  var html='<section class="chat-debug-sheet-section"><div class="chat-debug-sheet-section-title">'+esc(title)+'</div>'+
    '<div class="chat-debug-sheet-table-wrap"><table class="chat-debug-sheet-table"><thead><tr><th>区域</th><th>项目</th><th>数量 / 值</th><th>状态 / 说明</th></tr></thead><tbody>';
  rows.forEach(function(row){
    html+='<tr><td data-label="区域">'+esc(row.area||'')+'</td><td data-label="项目">'+esc(row.item||'')+'</td>'+
      '<td data-label="数量 / 值" class="chat-debug-sheet-token">'+esc(row.token||'—')+'</td><td data-label="状态 / 说明">'+esc(row.note||'')+'</td></tr>';
  });
  return html+'</tbody></table></div></section>';
}
function chatFormatRequestAccountingHtml(data){
  data=data&&typeof data==='object'?data:{};
  var request=data.request_details||{},rows=[],usage=data.diagnostic_usage_total||{};
  function add(area,item,token,note){rows.push({area:area,item:item,token:token,note:note||''});}
  add('实际用量','输入总计',chatDiagActualToken(usage.input_total),'普通 '+chatDiagActualToken(usage.input_uncached)+' / 读取 '+chatDiagActualToken(usage.cache_read)+' / 创建 '+chatDiagActualToken(usage.cache_create));
  add('实际用量','输出合计',chatDiagActualToken(usage.output),'原生思考（输出子集） '+chatDiagActualToken(usage.thinking));
  add('实际用量','缓存命中率',usage.cache_hit_percent===null||usage.cache_hit_percent===undefined?'未返回':usage.cache_hit_percent+'%','5m 创建 '+chatDiagActualToken(usage.cache_create_5m)+' / 1h 创建 '+chatDiagActualToken(usage.cache_create_1h));
  Object.keys(CHAT_DIAG_REQUEST_AREAS).forEach(function(key){
    var area=(request.areas||{})[key];
    if(!area)return;
    add('输入 · '+CHAT_DIAG_REQUEST_AREAS[key],'区域合计',chatDiagSnapshotToken(area),'请求组装区');
    Object.keys(area.parts||{}).forEach(function(kind){
      if(chatDiagShouldHidePart(kind))return;
      add('输入 · '+CHAT_DIAG_REQUEST_AREAS[key],'↳ '+chatDiagPartLabel(kind),chatDiagSnapshotToken(area.parts[kind]),'分项');
    });
  });
  var cleanup=data.history_cleanup;
  if(cleanup){
    add('历史清理','清理前',chatDiagSnapshotToken(cleanup.before),'读取 '+((cleanup.before||{}).messages||0)+' 条消息');
    add('历史清理','清理后',chatDiagSnapshotToken(cleanup.after),'保留 '+((cleanup.after||{}).messages||0)+' 条消息');
    add('历史清理','移除',chatDiagSnapshotToken(cleanup.removed),'本轮历史预处理');
    ['native_thinking','pseudo_thinking','recall','backend_switch','signature','redacted_thinking'].forEach(function(kind){
      var removed=((cleanup.removed||{}).parts||{})[kind];
      if(removed)add('历史清理','↳ 移除 '+chatDiagPartLabel(kind),chatDiagSnapshotToken(removed),'分项');
    });
  }
  var fp=data.cache_fingerprint&&typeof data.cache_fingerprint==='object'?data.cache_fingerprint:{};
  var cmp=fp.compare_previous&&typeof fp.compare_previous==='object'?fp.compare_previous:{};
  var reusable=Array.isArray(cmp.reusable_breakpoints)?cmp.reusable_breakpoints:[];
  add('缓存','策略 / TTL',chatDiagCacheSummary(data),'断点 '+((data.cache_anchors||[]).join('，')||'无'));
  var boundaryLabels={cache_1h:'1h 缓存活动边界',round_limit:'达到真实轮数上限',manual_trim:'手动完整轮次截断',manual_sync:'手动截断（旧记录）',pending_rebuild:'已准备操作后的下一条消息'};
  add('缓存','重建边界',boundaryLabels[data.cache_rebuild_boundary]||'未触发','空闲 '+chatDiagNumber(data.idle_seconds)+' 秒');
  add('缓存','召回路径',data.fact_recall_mode?chatFactRecallModeMeta(data.fact_recall_mode).label:'未记录',data.recall_enabled===false?'关闭':(data.gateway_context_injected?'已注入':'无注入'));
  add('缓存','相同前缀',cmp.common_prefix_token_estimate!==undefined?chatDiagTokenText(cmp.common_prefix_token_estimate):'未记录',(cmp.common_prefix_segments||0)+' 段');
  add('缓存','上一轮可复用断点',reusable.length+' 个',reusable.length?'可继续读取':'本轮可能重建');
  add('缓存','清理状态',data.strip_old_recall?'已清理旧动态历史':'按保留策略处理','canonical '+(data.canonical_sessions_cleared||0));
  (Array.isArray(data.diagnostic_rounds)?data.diagnostic_rounds:[]).forEach(function(round){
    var u=round.usage||{};
    add('上游第 '+round.round+' 次','输入 / 输出',chatDiagActualToken(u.input_total)+' / '+chatDiagActualToken(u.output),round.ok?'成功':'失败');
  });
  var status=chatDiagStatus(data);
  var meta=chatCacheStrategyMeta(data.cache_strategy||'single_5m');
  var chips=[
    ['请求',data.debug_id||'-'],['模型',request.model||'-'],['状态',status],
    ['策略',meta.label],['TTL',data.prompt_cache_ttl||'上游决定'],
    ['消息',(request.messages||0)+' 条']
  ];
  var chipHtml=chips.map(function(pair){
    return '<span class="chat-debug-sheet-chip"><b>'+esc(pair[0])+'</b><span>'+esc(String(pair[1]))+'</span></span>';
  }).join('');
  return '<div class="chat-debug-sheet" data-debug-sheet="cache"><div class="chat-debug-sheet-head">'+
    '<div><strong>🧊 缓存诊断</strong><small>只显示 token 与缓存状态</small></div>'+
    '<div class="chat-debug-sheet-chip-row">'+chipHtml+'</div></div>'+
    chatDiagHtmlTable('用量与请求拆分',rows)+
    '<div class="chat-debug-sheet-note">请求拆分 token 为网关侧计算值；实际计费以每次上游 usage 为准。</div></div>';
}
function chatFormatDigestDiagnostic(ev,data){
  var trigger={manual_trim:'手动截断',round_limit:'轮数上限',cache_1h:'空闲边界',daily_update:'手动当日总结',daily_rollover:'跨日补总结'}[data.trigger]||data.trigger||'-';
  if(ev==='trim_result')return (data.ok?'✂️ 截断完成':'⚠️ 截断未完成')+'｜'+trigger+'｜'+(data.before||0)+' → '+(data.after||0)+' 轮｜'+(data.ok?'移除 '+(data.dropped||0)+' 轮，保留 '+(data.after||0)+' 轮':'原历史已保留｜'+(data.error||'总结未完成'))+(data.request_id?'｜关联请求 '+data.request_id:'');
  if(ev==='digest_result')return (data.ok?'✅ 总结已保存':'⚠️ 总结未保存')+'｜'+trigger+(data.ok?'｜现有 '+(data.entries||0)+' 个日期的总结':'｜'+(data.error||'校验未通过')+'｜原内容已保留')+(data.request_id?'｜关联请求 '+data.request_id:'');
  var phases={started:'开始',generated:'生成成功（尚待保存）',checkpoint:'批次进度已保存',reused:'复用已完成批次（未调用模型）',failed:'失败',cancelled:'已取消',server:'服务器生成成功（保存/截断结果以本地记录为准）'};
  var stage=data.mode==='cycle_final'?'本次总结与上一份简版':data.mode==='cycle_part'?'本次总结分批处理':data.mode==='daily_part'?'对话总结':'历史总结记录';
  var lines=[(data.ok===false?'❌ ':'🗂 ')+'截断总结｜'+(data.phase==='server'&&data.ok===false?'服务器生成失败':phases[data.phase]||'批次结果')+'｜'+stage+'｜'+(data.day_key||data.start_day||'-')+'｜'+trigger];
  if(data.batch)lines.push('批次 '+data.batch+'/'+(data.batches||data.batch)+'｜输入 '+(data.input_messages||0)+' 条 / '+(data.input_chars||data.source_chars||0)+' 字');
  else lines.push('输入 '+(data.input_messages||0)+' 条 / '+(data.input_chars||data.source_chars||0)+' 字');
  if(data.provider_model||data.model)lines.push('模型：'+(data.provider_model||[data.provider,data.model].filter(Boolean).join('/')));
  if(data.http_status!=null)lines.push('总结接口 HTTP '+data.http_status);
  if(data.duration_ms!=null||data.client_duration_ms!=null)lines.push('耗时：'+(data.duration_ms!=null?'服务器 '+data.duration_ms+'ms':'')+(data.client_duration_ms!=null?' / 设备等待 '+data.client_duration_ms+'ms':''));
  if(data.attempt_count!=null)lines.push('实际模型请求 '+data.attempt_count+' 次｜重试 '+(data.retry_count||0)+' 次');
  (Array.isArray(data.attempts)?data.attempts:[]).forEach(function(a){lines.push('第 '+a.number+' 次：'+(a.http_status!=null?'上游 HTTP '+a.http_status:'未收到上游 HTTP 响应')+'｜'+a.duration_ms+'ms｜输出上限 '+a.max_tokens+' tokens｜等待上限 '+a.timeout_seconds+'s'+(a.finish_reason?'｜结束原因 '+a.finish_reason:'')+(a.error?'｜'+a.error:'')+(a.usage?'｜输入 '+(a.usage.prompt_tokens??'-')+' / 输出 '+(a.usage.completion_tokens??'-')+' tokens':''))});
  if(data.output_chars!=null)lines.push('总结正文 '+data.output_chars+' 字'+(data.budget_chars?'｜本阶段上限 '+data.budget_chars+' 字':''));
  if(data.error)lines.push('原因：'+data.error+(data.error_code?' ['+data.error_code+']':''));
  if(data.history_preserved)lines.push('原历史和已完成批次保留');
  if(data.request_id||data.event_id)lines.push('请求编号：'+(data.request_id||data.event_id));
  return lines.join('\n');
}
function chatFormatDebug(ev,data){
  if(ev==='digest_batch'||ev==='digest_result'||ev==='trim_result')return chatFormatDigestDiagnostic(ev,data||{});
  data=data||{};
  if(ev==='intent_rewrite')return chatFormatIntentRewrite(data);
  if(ev==='latency'){
    function latencyValue(value){return value===undefined||value===null?'-':value}
    if(data.phase==='network'){
      return '⏱ 首字网络｜请求编号 '+(data.debug_id||'-')+'｜面板发起请求→收到响应头 '+latencyValue(data.request_to_headers_ms)+'ms｜收到响应头→收到首个网络数据块 '+latencyValue(data.headers_to_first_chunk_ms)+'ms｜网关发出首个增量→面板收到首个增量 '+latencyValue(data.gateway_t4_to_panel_delta_ms)+'ms｜传输方式：HTTP 流式响应（SSE）';
    }
    return '⌨️ 首字渲染｜请求编号 '+(data.debug_id||'-')+'｜收到首个增量→页面显示首字 '+latencyValue(data.first_delta_to_render_ms)+'ms｜流结束→页面显示首字 '+latencyValue(data.stream_done_to_render_ms)+'ms｜页面显示首字时刻 '+(data.panel_first_rendered_char_ms||'-');
  }
  if(data&&data.mode==='new_session'){
    return '🆕 新会话｜会话：'+(data.session_id||'-')+'｜历史：空';
  }
  function anchorsZh(list){
    return (Array.isArray(list)?list:[]).map(function(x){
      return String(x).replace(/system/g,'系统').replace(/tools/g,'工具').replace(/messages/g,'消息').replace(/content/g,'内容');
    }).join('，');
  }
  function fingerprintZh(fp){
    if(!fp||typeof fp!=='object')return '';
    var cmp=(fp.compare_previous&&typeof fp.compare_previous==='object')?fp.compare_previous:{};
    var status=cmp.status==='same'?'和上一轮完全相同':(cmp.status==='partial'?'部分可复用':(cmp.status==='changed'?'前缀全变':'首次记录'));
    var changes=Array.isArray(cmp.changes)?cmp.changes:[];
    var stable=Array.isArray(cmp.stable_matches)?cmp.stable_matches:[];
    var reusable=Array.isArray(cmp.reusable_breakpoints)?cmp.reusable_breakpoints:[];
    // 这三项才是「本轮该不该命中」的判据：和上一轮逐段对齐后的最长相同前缀、
    // 第一处变化在哪一段、上一轮哪些断点还落在这段相同前缀里。
    var commonText=cmp.common_prefix_bytes!==undefined
      ?('｜相同前缀 ~'+(cmp.common_prefix_token_estimate||0)+' token（'+(cmp.common_prefix_segments||0)+' 段）')
      :'';
    var firstChangeText=cmp.first_change_label?('｜首个变化：'+cmp.first_change_label):'';
    var reusableText=cmp.common_prefix_bytes===undefined
      ?''
      :(reusable.length
        ?('｜上一轮断点仍可读 '+reusable.length+' 个：'+reusable.slice(0,3).join('，'))
        :'｜上一轮断点全部作废（本轮必然整段重建）');
    var changeText=changes.length?'｜变化：'+changes.slice(0,4).join('；'):'';
    var stableText=stable.length?'｜稳定：'+stable.slice(0,4).join('，'):'';
    var bps=Array.isArray(fp.breakpoint_summary)?fp.breakpoint_summary:[];
    var details=Array.isArray(fp.breakpoints)?fp.breakpoints:[];
    var sizes=details.map(function(x){
      return String(x.label||'-')+':~'+(x.prefix_token_estimate||0)+' token';
    });
    var sizeText=sizes.length?'｜断点累计 '+sizes.slice(0,4).join('，'):'';
    var breakpointText=details.length
      ?details.map(function(x){return String(x.label||'-')+(x.ttl?'@'+x.ttl:'')}).join('，')
      :bps.map(function(x){return String(x).replace(/@\d+B/g,'')}).join('，');
    return '｜'+status+commonText+firstChangeText+reusableText+stableText+changeText+'｜请求 '+(fp.request_hash||'-')+'（哈希不含断点标记）｜断点 '+(breakpointText||'-')+sizeText;
  }
  if(ev==='meta'){
    var source=data.history_source||'';
    var sourceText=source.indexOf('client_transport:')===0?'面板隐藏缓存历史':(source.indexOf('client_window:')===0?'同窗口全量上下文':(source==='client_history'?'面板当前窗口':'网关会话'));
    var mcpCache=data.mcp_cache?('｜MCP缓存：'+data.mcp_cache+(data.mcp_cache_age_seconds?(' '+data.mcp_cache_age_seconds+'s'):'')):'';
    var requestTools=data.mcp_tools_in_request;
    var requestToolsText=requestTools!==undefined?('｜本轮上游tools：'+(requestTools||0)):'';
    var mcpText=data.mcp_enabled?('｜MCP：'+(data.mcp_source||'unknown')+' '+(data.mcp_tools||0)+' 个工具'+requestToolsText+mcpCache):'｜MCP：关闭';
    var windowText=data.window_history_supplied?('｜窗口历史：'+(data.window_history_messages||0)+' 条'):'';
     var thinkingMode=data.thinking_mode||(
       data.native_thinking_enabled?'native':(data.ck_thinking_enabled?'compat':'off')
     );
     var thinkingText=thinkingMode==='native'
       ?('｜思考：原生 '+(data.native_thinking_budget_tokens||0)+' tokens')
       :(thinkingMode==='adaptive'?('｜思考：自适应 · '+chatNormalizeThinkingEffort(data.thinking_effort)):(thinkingMode==='compat'?('｜思考：兼容 '+(data.ck_thinking_prompt_chars||0)+'字'):'｜思考：关'));
    var injectionText=data.injection_positions?('｜注入：世界书 '+(data.injection_positions.worldbook||'-')+' / 思考链 '+(data.injection_positions.thinking||'-')+' / 当日总结 '+(data.injection_positions.daily_digest||'-')):'';
    var dailyDigestText=data.daily_digest_chars?('｜当日截断总结：'+data.daily_digest_chars+' 字'):'';
    var targetText=data.reply_target_chars!==undefined?('｜回复目标：最新 '+(data.reply_target_chars||0)+'字'):'';
    var backendNoticeState=data.backend_switch_notification_enabled===false?'通知关闭':(data.backend_switch_notification_injected?'已注入切换通知':(data.backend_switch_detected?'切换但静默':'未切换'));
    var backendText=data.backend_name?('｜后端：'+data.backend_name+' · '+(data.backend_model||data.model||'-')+'（'+backendNoticeState+'）'):'';
    return '🧭 请求信息｜会话：'+(data.session_id||'-')+'｜模型：'+(data.model||'-')+backendText+'｜历史来源：'+sourceText+'｜历史条数：'+(data.history_messages||0)+windowText+'｜首条锚点：'+(data.session_anchor_chars||0)+' 字｜世界书：'+(data.worldbook_chars||0)+' 字'+dailyDigestText+thinkingText+injectionText+targetText+mcpText;
  }
  if(ev==='memory'){
    return chatFormatRecallDiag(data);
  }
  if(ev==='usage'){
    var read=chatUsageCacheRead(data);
    var create=chatUsageCacheCreate(data);
    var rounds=data.upstream_rounds?('｜上游轮次：'+data.upstream_rounds+'｜命中轮次：'+(data.cache_hit_rounds||0)):'';
    var usageCost=chatFormatUsageCost(data);
    var costBreakdown=chatUsageCostBreakdown(data);
    var provider=data.provider_name?('｜后端：'+data.provider_name):'';
    return '📊 用量统计｜缓存命中：'+read+'｜缓存创建：'+create+'｜输入（未命中）：'+chatUsageInputBillable(data)+'｜输入总量：'+chatUsageInputTotal(data)+'｜输出：'+(data.output_tokens||0)+provider+(usageCost?'｜'+usageCost:'')+'｜'+costBreakdown+rounds;
  }
  if(ev==='done'){
    var u=data.usage||{};
    var doneRounds=data.upstream_rounds?('｜上游轮次：'+data.upstream_rounds+'｜命中轮次：'+(data.cache_hit_rounds||0)):'';
    var doneCostText=chatFormatUsageCost(u);
    // 分步耗时只在专门那条「⏱ 网关分步耗时」里出现；用户明确要求请求完成这一条
    // 下面不要再跟一串 timing，别再把 data.timing_summary 接回来。
    return '✅ 请求完成｜会话：'+(data.session_id||'-')+'｜助手回复 '+(data.assistant_chars||0)+' 字'+(doneCostText?'｜'+doneCostText:'')+'｜缓存命中：'+chatUsageCacheRead(u)+'｜缓存创建：'+chatUsageCacheCreate(u)+'｜输入（未命中）：'+chatUsageInputBillable(u)+'｜输入总量：'+chatUsageInputTotal(u)+'｜输出：'+chatUsageNumber(u,'output_tokens','completion_tokens')+doneRounds+'｜隐藏历史：'+(data.transport_messages_count||0)+' 条/'+(data.transport_messages_bytes||0)+' B';
  }
  if(ev==='error'){
    return '❌ 请求错误｜'+(data.error||data.message||JSON.stringify(data));
  }
  if(ev==='tool'){
    var status=chatToolStatusLabel(data.status,data.is_error);
    var sec=data.seconds!==undefined?('｜耗时：'+Number(data.seconds||0).toFixed(2)+'s'):'';
    var chars=data.result_chars?('｜结果：'+data.result_chars+'字'):'';
    return '🛠 工具调用｜'+(data.name||'未知工具')+'｜'+status+'｜来源：'+(data.source||'internal')+sec+chars;
  }
  if(ev==='daily_digest_refresh')return '🗂 '+(data.message||'总结检查完成');
  if(ev==='daily_digest'){
    if(data.ok===false)return '⚠️ 总结更新失败'+(Number(data.messages)>0?'｜本批 '+data.messages+' 条消息':'')+'｜'+(data.error||'未知原因')+'｜原内容已保留';
    if(data.skipped)return '🗂 当日截断总结｜跳过：'+(data.skipped==='expired_day'
      ?('内容属于 '+(data.day_key||'-')+'，放到今天已经过期')
      :data.skipped);
    return '🗂 当日截断总结｜'+(data.merged?'并入上一条':'新增一条')+'｜'+(data.range||'-')+'｜'+(data.chars||0)+' 字｜覆盖 '+(data.rounds||0)+' 轮｜当日共 '+(data.entries||0)+' 条｜'+(data.provider_model||'-')+'｜'+(data.duration_ms||0)+'ms';
  }
  if(ev==='daily_digest_wait'){
    var waitLabel={
      ok:'总结已赶上本轮请求',
      skipped:'本次没有可总结内容',
      timeout:'总结接口超时，保留原历史并跳过截断',
      failed:'总结失败，保留原历史发送，至少 1h 后再试',
      stopped:'已被停止，不再等待'
    }[String(data.outcome||'')]||String(data.outcome||'-');
    return '⏳ 截断总结等待｜'+waitLabel+'｜等了 '+(data.wait_ms||0)+'ms｜触发：'+(data.trigger||'-')+'｜计划整理 '+(data.dropped||0)+' 轮';
  }
  if(ev==='daily_digest_edit'){
    return '✍️ 当日截断总结｜手工编辑已保存｜'+(data.mode==='merge'?'合并成一条':'按时段替换')+
      '｜'+(data.before||0)+' 条 → '+(data.after||0)+' 条｜下一轮注入 '+(data.chars||0)+' 字';
  }
  if(ev==='auto_clean'){
    var cleanLabel=data.mode==='cache_5m'?'缓存过期 5min':(data.mode==='cache_1h'?'缓存过期 1h':('第 '+(data.rounds||0)+' 轮（每 '+(data.every||0)+' 轮一次）'));
    if(data.ok===false)return '⚠️ 自动清理失败｜'+cleanLabel+'｜'+(data.error||'未知原因');
    return '🧽 自动清理｜'+cleanLabel+'｜清掉 '+(data.images||0)+' 张图片 / '+(data.recalls||0)+' 条召回';
  }
  if(ev==='trim_gateway_sync'){
    if(data.ok===false)return '⚠️ 截断同步网关失败｜'+(data.error||'未知原因');
    return '✂️ 截断同步网关｜触发：'+(data.trigger||'-')+'｜计划整理 '+(data.dropped||0)+' 轮';
  }
  if(ev==='auto_trim_idle_error'){
    return '⚠️ 空闲自动截断失败｜'+(data.error||'未知原因');
  }
  if(ev==='debug'){
    if(data.timing_summary||data.timing_stages){
      return chatFormatTimingSummary(data);
    }
    if(data.latency_probe&&typeof data.latency_probe==='object'){
      var lp=data.latency_probe;
      return '⏱ 网关首字链路｜请求编号 '+(lp.debug_id||'-')+'｜收到请求→发起上游请求 '+(lp.t1_to_t2_ms!==undefined?lp.t1_to_t2_ms:'-')+'ms｜发起上游请求→收到上游首个网络数据块 '+(lp.t2_to_t3_first_chunk_ms!==undefined?lp.t2_to_t3_first_chunk_ms:'-')+'ms｜收到上游首个网络数据块→发出首个面板增量 '+(lp.t3_first_chunk_to_t4_ms!==undefined?lp.t3_first_chunk_to_t4_ms:'-')+'ms｜收到上游首个可显示文本→发出首个面板增量 '+(lp.t3_first_text_to_t4_ms!==undefined?lp.t3_first_text_to_t4_ms:'-')+'ms｜发出首个面板增量→收到上游完整响应 '+(lp.t4_to_upstream_full_ms!==undefined?lp.t4_to_upstream_full_ms:'-')+'ms';
    }
    if(data.mcp_error){
      return '⚠️ MCP异常｜'+(data.mcp_source||'-')+'｜'+(data.mcp_host||'-')+'｜'+data.mcp_error;
    }
    if(data.cache_anchors||data.canonical_changes){
      if(data.request_details){
        var accounting=chatFormatRequestAccounting(data)+'\n前缀比较（不是实际命中用量）'+fingerprintZh(data.cache_fingerprint);
        if(data.fact_stats_queued)accounting+='\n'+chatFormatFactStatsLine(data);
        return accounting;
      }
      var changes=(Array.isArray(data.canonical_changes)?data.canonical_changes:[]).join('；')||'无';
      changes=changes.replace(/canonical inject: session=/g,'会话=').replace(/ users=/g,'｜用户消息数=').replace(/ restored_past=/g,'｜已恢复旧消息=');
      var diagMeta=chatCacheStrategyMeta(data.effective_cache_strategy||data.cache_strategy||'single_5m');
      var diagTtl=data.prompt_cache_ttl||data.cache_control_ttl||chatCacheStrategyTtlLabel(diagMeta);
      var diagMode='｜策略：'+diagMeta.label+'｜发送：'+diagMeta.debugText+'｜TTL：'+diagTtl;
      var boundaryLabels={cache_1h:'1h 缓存活动边界',round_limit:'达到真实轮数上限',manual_trim:'手动完整轮次截断',manual_sync:'手动截断（旧记录）',pending_rebuild:'已准备操作后的下一条消息'};
      var boundaryText=data.cache_rebuild_boundary?('｜重建边界：'+(boundaryLabels[data.cache_rebuild_boundary]||data.cache_rebuild_boundary)):'';
      var idleText=data.idle_seconds!==undefined?('｜空闲：'+data.idle_seconds+'s｜旧召回保留：'+(data.recall_history_retention_seconds||0)+'s'):'';
      var cleanText=data.strip_old_recall?('｜清旧历史：'+(data.stripped_gateway_context_messages||0)+'条｜旧图片：'+(data.stripped_old_image_blocks||0)):'';
      var activeRecallMode=chatRecallModeDisplayLabel(data.recall_mode||(data.recall_enabled===false?'off':'full'));
      var priorRecallMode=data.previous_recall_mode?chatRecallModeDisplayLabel(data.previous_recall_mode):'';
      var transition=data.mode_switched?('｜召回切换：'+(priorRecallMode||'-')+' → '+activeRecallMode):(data.mode_initialized?'｜召回模式初始化':'');
      var pathText=data.fact_recall_mode?('｜路径：'+chatFactRecallModeMeta(data.fact_recall_mode).label):'';
      var cleanup='｜epoch '+(data.recall_mode_epoch||0)+'｜清理注入 '+(data.cleared_injected_context_count||0)+'｜清理 canonical '+(data.canonical_sessions_cleared||0);
      var diagRecall=data.recall_enabled===false?'｜召回关闭':(data.gateway_context_injected?'｜召回已注入':'｜无召回注入');
      var breakdownText=data.request_details?'':'｜请求拆分 token：旧日志未记录';
      var cacheDiag='🧊 缓存诊断'+diagMode+boundaryText+idleText+cleanText+diagRecall+'｜召回模式：'+activeRecallMode+pathText+transition+cleanup+'｜锚点：'+anchorsZh(data.cache_anchors)+'｜'+changes+'｜请求消息数：'+(data.request_messages||0)+'｜第 '+(data.round||1)+' 轮'+fingerprintZh(data.cache_fingerprint)+breakdownText;
      if(data.fact_stats_queued)cacheDiag+='\n'+chatFormatFactStatsLine(data);
      return cacheDiag;
    }
    if(data.fact_stats_queued){
      return chatFormatFactStatsLine(data);
    }
    if(data.recall_query||data.memory_chars!==undefined){
      return chatFormatRecallDiag(data)+'\n🔎 召回查询｜'+String(data.recall_query||'').slice(0,180);
    }
    if(data.recall_error){
      return '⚠️ 召回异常｜'+data.recall_error;
    }
    return '🔎 调试信息｜'+JSON.stringify(data);
  }
  return '🔎 调试信息｜'+(typeof data==='string'?data:JSON.stringify(data));
}
// 网关主流程逐步耗时。键名和顺序跟网关 handler.py 的 _CK_TIMING_STAGE_ORDER 一一对应，
// 网关那边多加一步、这里没跟上，界面上会退化成显示原始键名（不会报错，但要记得补）。
var CHAT_TIMING_STAGE_LABELS={
  request_received_to_start_processing_ms:'收到请求→开始处理',
  chat_state_load_ms:'读取会话状态',
  config_resolve_ms:'解析配置与缓存策略',
  mcp_tools_load_ms:'加载 MCP 工具',
  history_prepare_ms:'整理历史',
  intent_rewrite_ms:'意图改写',
  query_embedding_network_ms:'问题向量',
  embeddings_load_cache_ms:'读取 Fact 索引',
  fact_index_network_ms:'索引网络往返',
  vector_search_ms:'向量检索',
  recall_refine_ms:'过滤/排序/精筛',
  github_pull_ms:'GitHub 读取',
  memory_recall_total_ms:'召回合计',
  context_text_ms:'拼装召回块',
  canonical_injection_ms:'冻结/注入历史',
  message_assembly_ms:'拼接 prompt',
  prepare_before_upstream_ms:'发上游之前合计',
  upstream_discarded_attempts_ms:'被丢弃的轮询候选',
  upstream_ttft_ms:'上游首个数据块',
  upstream_full_response_ms:'上游完整响应',
  tool_execution_ms:'工具执行',
  post_response_persist_ms:'回复落盘',
  end_to_end_total_ms:'总耗时'
};
var CHAT_TIMING_STAGE_ORDER=Object.keys(CHAT_TIMING_STAGE_LABELS);
function chatFormatTimingSummary(data){
  data=data&&typeof data==='object'?data:{};
  var stages=data.timing_stages&&typeof data.timing_stages==='object'?data.timing_stages:{};
  var total=Number(stages.end_to_end_total_ms||0)||0;
  var head='⏱ 网关分步耗时｜请求编号 '+(data.debug_id||'-')+'｜总耗时 '+total+'ms';
  if(data.timing_status&&data.timing_status!=='ok')head+='｜状态 '+data.timing_status;
  if(data.timing_error)head+='｜'+String(data.timing_error).slice(0,120);
  var seen={};
  var rows=[];
  CHAT_TIMING_STAGE_ORDER.forEach(function(key){
    seen[key]=true;
    if(key==='end_to_end_total_ms')return;
    var value=Number(stages[key]||0)||0;
    if(value<=0)return;
    rows.push('　· '+CHAT_TIMING_STAGE_LABELS[key]+'：'+value+'ms');
  });
  Object.keys(stages).forEach(function(key){
    if(seen[key])return;
    var value=Number(stages[key]||0)||0;
    if(value<=0)return;
    rows.push('　· '+key+'：'+value+'ms');
  });
  var lines=[head];
  if(rows.length)lines=lines.concat(rows);
  // 原样保留网关那条汇总串：用户要的就是这个格式，方便直接贴出来对照
  if(data.timing_summary)lines.push('　'+String(data.timing_summary));
  return lines.join('\n');
}
function chatDebugSafeData(ev,data){
  if(!data||typeof data!=='object')return data||{};
  if(ev==='intent_rewrite'){
    var rewrite={};
    Object.keys(data).forEach(function(k){rewrite[k]=data[k]});
    return rewrite;
  }
  if(ev==='done'){
    return {
      session_id:data.session_id||'',
      assistant_chars:data.assistant_chars||0,
      usage:data.usage||{},
      transport_messages_count:data.transport_messages_count||0,
      transport_messages_bytes:data.transport_messages_bytes||0
    };
  }
  if(ev==='memory'){
    return {
      memory_chars:data.memory_chars||0,
      recall_diag:data.recall_diag||{},
      has_memory:!!(data.memory_chars||data.memory_pack||data.memory_preview)
    };
  }
  if(ev==='debug'&&(data.memory_pack!==undefined||data.memory_preview!==undefined)){
    var copy={};
    Object.keys(data).forEach(function(k){
      if(k!=='memory_pack'&&k!=='memory_preview')copy[k]=data[k];
    });
    return copy;
  }
  try{return JSON.parse(JSON.stringify(data));}catch(e){return {value:String(data)}}
}
var chatDebugSaveTimer=0;
function chatFlushDebugSave(){
  if(!chatDebugSaveTimer)return;
  clearTimeout(chatDebugSaveTimer);chatDebugSaveTimer=0;
  chatSaveDebugRecords();
  if(document.querySelector('.chat-settings.open #chat-side-debug.active'))chatRenderDebugRecords();
}
function chatDebug(ev,data){
  if(arguments.length===1){data=ev;ev='debug'}
  try{
    var intent=ev==='debug'?chatIntentRewriteFromDebug(data):null;
    if(intent&&!chatHasIntentRewriteRecord(intent)){
      chatDebugRecords.push({ts:Date.now(),event:'intent_rewrite',text:chatFormatIntentRewrite(intent),data:intent});
    }
    var text;
    try{text=chatFormatDebug(ev,data)}catch(fmtErr){text='调试记录格式化失败：'+String((fmtErr&&fmtErr.message)||fmtErr)}
    var record={ts:Date.now(),event:ev||'debug',text:text,data:chatDebugSafeData(ev,data)};
    chatDebugRecords.push(record);
    if(!chatDebugSaveTimer)chatDebugSaveTimer=setTimeout(chatFlushDebugSave,120);
  }catch(e){
    if(window.console&&console.warn)console.warn('[CK chat] chatDebug failed:',e);
  }
}
function chatClearDebug(){
  chatDebugRecords=[];
  try{localStorage.removeItem(CHAT_DEBUG_KEY)}catch(e){}
  chatRenderDebugRecords();
}
async function chatRefreshGatewayDebug(topic){
  var cfg=chatLoadConfig();
  var url=chatDebugEndpoint(cfg)+'?key='+encodeURIComponent(cfg.panelKey||'')+'&session_id='+encodeURIComponent(cfg.sessionId||'');
  if(topic==='trim')url+='&topic=trim&limit=500';
  try{
    var resp=await panelDataFetch(url,{cache:'no-store'});
    if(!resp.ok)throw new Error('HTTP '+resp.status);
    var data=await resp.json();
    var records=Array.isArray(data.records)?data.records:[];
    var seen={};
    chatDebugRecords.forEach(function(rec){
      if(rec&&rec.event==='gateway')seen[String(rec.ts||0)+'|'+String(rec.text||'')]=true;
    });
    var added=0;
    records.forEach(function(r){
      var ts=Number(r.ts_ms||Date.now());
      if(r.event==='digest_batch'){
        if(!chatDebugRecords.some(function(rec){return rec.event==='digest_batch'&&rec.data&&rec.data.phase==='server'&&rec.data.request_id===r.debug_id})){
          var digestData=Object.assign({},r.data,{phase:'server'});
          chatDebugRecords.push({ts:ts,event:'digest_batch',data:digestData,text:chatFormatDigestDiagnostic('digest_batch',digestData)});added++;
        }
        return;
      }
      var intent=chatIntentRewriteFromDebug(r&&r.data);
      if(intent&&!intent.debug_id&&r&&r.debug_id)intent.debug_id=r.debug_id;
      if(intent&&!chatHasIntentRewriteRecord(intent)){
        chatDebugRecords.push({ts:ts,event:'intent_rewrite',text:chatFormatIntentRewrite(intent),data:intent});
      }
      var text='🗂 网关记录｜'+(r.text||JSON.stringify(r.data||{}));
      var sig=String(ts)+'|'+text;
      if(seen[sig])return;
      seen[sig]=true;
      chatDebugRecords.push({ts:ts,event:'gateway',text:text,data:r});
      added+=1;
    });
    chatSaveDebugRecords();
    chatRenderDebugRecords();
    toast(added?('已刷新网关调试记录（新增 '+added+' 条）'):'网关调试记录已是最新');
  }catch(e){
    chatDebug('error',{error:'刷新网关调试失败：'+String((e&&e.message)||e)});
  }
}
function chatSubscriptionFailureInfo(err,cfg){
  var msg=String((err&&(err.message||err.error))||err||'');
  var code=String(err&&(err.chatSubscriptionCode||err.code)||'');
  var entries={
    subscription_temporary:['Claude 暂时繁忙，消息已保留。','暂未回复','retry'],
    subscription_unknown:['这次回复暂未完成，消息已保留。可稍后重试。','暂未回复','retry'],
    subscription_auth:['订阅登录需要检查，消息已保留。','请检查订阅登录','subscription'],
    subscription_denied:['官方未接受这次请求，请检查订阅状态与模型权限。','请检查订阅权限','subscription'],
    subscription_billing:['订阅方案或付款状态需要检查，消息已保留。','请检查订阅方案','subscription'],
    subscription_limit:['订阅额度暂时受限，消息已保留。等额度恢复后再试。','等待订阅额度恢复','subscription'],
    subscription_egress:['固定出口暂未通过检查，订阅请求已暂停。','订阅出口检查未通过','subscription'],
    subscription_context:['对话超过上下文限制，请先整理历史。','请先整理对话历史','retry'],
    subscription_signature:['历史思考签名未被接受，请检查历史原生思考设置。','请检查历史思考设置','retry'],
    subscription_request:['本次请求的参数未被接受，请检查模型设置。','请检查模型设置','retry'],
    subscription_busy:['订阅正在处理另一条消息，稍后可重试。','等待订阅空闲','retry'],
    subscription_memory_busy:['小克正在记忆，正在保存进度并让路，请稍后发送。','小克记忆正在暂停','retry']
  };
  if(!Object.prototype.hasOwnProperty.call(entries,code)){
    var subscription=cfg&&cfg.chatApiSource==='claude_subscription'||err&&err.execution_backend==='claude_code_subscription'||
      /api\.anthropic\.com\/v1\/messages/.test(msg)&&/Claude Code/.test(msg);
    if(!subscription)return null;
    if(/固定.*(?:IP|出口)|出口.*(?:检查|验证)|egress_blocked/i.test(msg))code='subscription_egress';
    else if(/小克正在记忆|后台整理正在收尾/.test(msg))code='subscription_memory_busy';
    else if(/正在处理其他消息|正在处理另一条消息/.test(msg))code='subscription_busy';
    else if(/(?:HTTP|status|API Error)\s*[:=]?\s*401\b|鉴权失败|登录.*(?:失效|过期|检查)|尚未登录|authentication|unauthorized/i.test(msg))code='subscription_auth';
    else if(/(?:HTTP|status|API Error)\s*[:=]?\s*403\b|订阅拒绝|官方未接受/i.test(msg))code='subscription_denied';
    else if(/(?:HTTP|status|API Error)\s*[:=]?\s*429\b|限流|额度不足|使用限制|额度.*(?:暂停|受限)|rate_limit/i.test(msg))code='subscription_limit';
    else if(/上下文超限|上下文限制|context.{0,25}(?:long|limit)/i.test(msg))code='subscription_context';
    else if(/历史思考签名|signature/i.test(msg))code='subscription_signature';
    else if(/参数.*(?:拒绝|接受)|HTTP\s*400\b/i.test(msg))code='subscription_request';
    // An old bridge's generic 502 is not the original upstream status.
    else if(/Claude Code 返回了上游 API 错误|原生请求未完成|原生调用失败/.test(msg))code='subscription_unknown';
    else if(/(?:HTTP|status|API Error)\s*[:=]?\s*(?:500|502|503|504|529)\b|暂时繁忙|overloaded_error/i.test(msg))code='subscription_temporary';
    else code='subscription_unknown';
  }
  var entry=entries[code];
  return {code:code,message:entry[0],status:entry[1],action:entry[2]};
}
function chatMarkSubscriptionFailure(messages,err,cfg){
  var info=chatSubscriptionFailureInfo(err,cfg);
  (messages||[]).forEach(function(message){
    if(!message)return;
    if(info)message.sendFailureCode=info.code;else delete message.sendFailureCode;
  });
  return info;
}
function chatSendFailureHtml(message,index){
  var info=chatSubscriptionFailureInfo({chatSubscriptionCode:message.sendFailureCode});
  if(!info)return '<button class="chat-user-retry" type="button" data-act="retry" data-i="'+index+'">发送失败 · 点击重试</button>';
  return '<div class="chat-subscription-notice" role="status"><span>'+esc(info.message)+'</span>'+
    '<button class="chat-user-retry" type="button" data-act="'+info.action+'" data-i="'+index+'">'+
    (info.action==='subscription'?'查看订阅状态':'重试')+'</button></div>';
}
function chatFriendlyError(err,cfg){
  var subscription=chatSubscriptionFailureInfo(err,cfg);
  if(subscription)return subscription.message;
  var msg=String((err&&err.message)||err||'请求失败');
  if(/\b524\b|120-second Proxy Read Timeout/i.test(msg))return '模型上游等待超时（524，约120秒未完成响应）。已收到的内容会保留，可以稍后重试。';
  var parsed=null;
  var jsonStart=msg.indexOf('{');
  if(jsonStart>=0){
    try{parsed=JSON.parse(msg.slice(jsonStart))}catch(e){}
  }
  var upstream=(parsed&&parsed.error&&(parsed.error.message||parsed.error.type))||'';
  if(/Insufficient account balance/i.test(msg)||/Insufficient account balance/i.test(upstream)){
    return '请求失败：上游模型账号余额不足。请检查 API 配置 -> 主链路里的供应商账号额度，或更换有额度的 API Key。';
  }
  if(/Upstream HTTP 401|unauthorized|invalid api key/i.test(msg)){
    return '请求失败：上游模型 API Key 无效或没有权限。请检查 API 配置 -> 主链路里的 API Key。';
  }
  if(/Upstream HTTP 403/i.test(msg)){
    return '请求失败：上游模型服务拒绝了请求。请检查 API 配置 -> 主链路里的供应商、模型、API Key 和 API URL。' + (upstream?('\n'+upstream):'');
  }
  return '请求失败：'+msg;
}
function chatShortSession(id){
  id=String(id||'');
  return id.length>12?id.slice(0,8)+'...'+id.slice(-4):id;
}
function chatTimeLabel(ts){
  if(!ts)return'';
  var d=new Date(ts),now=new Date();
  var same=d.toDateString()===now.toDateString();
  var hm=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  return same?hm:(String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+' '+hm);
}
function chatFullTimeLabel(ts){
  if(!ts)return '';
  var d=new Date(ts);
  return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+':'+String(d.getSeconds()).padStart(2,'0');
}
function chatAttachAssistantTiming(msg,userSentTs,replyTs){
  if(!msg||msg.role!=='assistant')return msg;
  replyTs=Number(replyTs||msg.ts||Date.now())||Date.now();
  msg.ts=replyTs;
  userSentTs=Number(userSentTs||0)||0;
  if(userSentTs){
    msg.userSentTs=userSentTs;
    msg.firstReplyTs=replyTs;
    msg.waitMs=Math.max(0,replyTs-userSentTs);
  }
  return msg;
}
function chatUpdateStreamingTiming(anchorEl,userSentTs,replyTs){
  if(!anchorEl||!anchorEl.parentNode)return;
  var meta=anchorEl.parentNode.querySelector('.chat-msg-time');
  if(!meta)return;
  var msg=chatAttachAssistantTiming({role:'assistant',ts:replyTs},userSentTs,replyTs);
  var html=chatMessageTimingHtml(msg,'assistant');
  if(html)meta.outerHTML=html;
}
function chatAssistantWaitLabel(m){
  if(!m||m.role!=='assistant')return '';
  // 新回复要等最后一个分条气泡真正插入页面后才定格；等待期间不能回退成首字耗时。
  if(m.waitPending===true)return '';
  var waitMs=Number(m.waitMs);
  if(!isFinite(waitMs)||waitMs<0){
    var userTs=Number(m.userSentTs||0)||0;
    var replyTs=Number(m.renderCompletedTs||m.firstReplyTs||m.ts||0)||0;
    if(!userTs||!replyTs||replyTs<userTs)return '';
    waitMs=replyTs-userTs;
  }
  return '等待 '+Math.max(0,Math.round(waitMs/1000))+'s';
}
function chatUpdateRuntime(cfg,usage){
  // 顶栏那三枚状态条（模型 / 网关 session / 召回状态）已删除：它被两份 CSS 用 !important
  // 永久隐藏，而这三项在「网关」「记忆与缓存」面板和调试台里都能看到，属于重复信息。
  // 这个函数保留下来只做一件仍然有用的事：把"要不要显示缓存勾号 / 单条价格"
  // 这两个判断同步成 body 上的类，给 CSS 留一道兜底。
  chatApplyDisplayGateClasses();
}
function chatRenderTrimState(cfg){
  var current=document.getElementById('chat-trim-current');
  var next=document.getElementById('chat-trim-next');
  var manual=document.getElementById('chat-manual-trim-btn');
  if(!current&&!next)return;
  cfg=cfg||chatLoadConfig();
  var trim=chatAutoTrimConfigFrom(cfg);
  var count=chatCurrentConversationRoundCount();
  var pendingManual=(chatCurrentSession()||{}).digestManualTrim;
  if(current)current.textContent='当前 '+count+' 个真实轮次'+(trim.roundLimitEnabled?'｜上限 '+trim.roundLimit+' 轮':'');
  if(manual){
    manual.disabled=!!(chatTrimBusy||chatTrimTransaction||count<=0);
    manual.hidden=false;
    manual.textContent=pendingManual?'更新截断范围':'立即截断';
    manual.title=count<=0
      ?'当前没有可处理的对话'
      :(count>trim.keep
        ?'总结齐全后自动截断，保留最近 '+trim.keep+' 个完整真实轮次'
        :'当前不足 '+trim.keep+' 个真实轮次，不会删除内容');
  }
  chatRenderNightlyStatus(chatCurrentSession());
}
function chatNowTitle(){
  var d=new Date();
  return '新对话 '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
}
function chatTitleDate(ts){
  var d=new Date(ts||Date.now());
  return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
}
function chatCircledNumber(n){
  var nums=['','①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩','⑪','⑫','⑬','⑭','⑮','⑯','⑰','⑱','⑲','⑳'];
  return nums[n]||String(n);
}
function chatCircledValue(ch){
  var nums={'①':1,'②':2,'③':3,'④':4,'⑤':5,'⑥':6,'⑦':7,'⑧':8,'⑨':9,'⑩':10,'⑪':11,'⑫':12,'⑬':13,'⑭':14,'⑮':15,'⑯':16,'⑰':17,'⑱':18,'⑲':19,'⑳':20};
  return nums[ch]||0;
}
function chatDefaultWindowTitle(){
  var route=chatMainRouteConfig();
  return [route.providerName,route.model].filter(Boolean).join(' + ').slice(0,80)||'新对话';
}
function chatLoadSessions(){
  chatLoadFolders();
  if(chatSessionsLoadedFromIndexedDb){
    var loadedCfg=chatLoadConfig();
    chatActiveSessionId=loadedCfg.sessionId||chatActiveSessionId;
    if(!chatSessions.some(function(s){return s.id===chatActiveSessionId})){
      chatActiveSessionId=(chatSessions[0]&&chatSessions[0].id)||chatSessionId();
      loadedCfg.sessionId=chatActiveSessionId;
      chatSaveConfigObject(loadedCfg);
    }
    return;
  }
  try{
    var raw=localStorage.getItem(CHAT_MESSAGES_KEY);
    chatSessions=raw?JSON.parse(raw):[];
    if(chatSessions&&!Array.isArray(chatSessions)&&chatSessions.id)chatSessions=[chatSessions];
    if(!Array.isArray(chatSessions))chatSessions=[];
    chatSessions=chatSessions.map(chatNormalizeSession);
  }catch(e){chatSessions=[]}
  var cfg=chatLoadConfig();
  chatActiveSessionId=cfg.sessionId||chatActiveSessionId;
  if(!chatSessions.length){
    chatActiveSessionId=chatActiveSessionId||chatSessionId();
    chatSessions=[{id:chatActiveSessionId,title:chatDefaultWindowTitle(),messages:[],transportMessages:[],firstUserText:'',firstUserTs:0,created:Date.now(),updated:Date.now()}];
  }
  if(!chatSessions.some(function(s){return s.id===chatActiveSessionId}))chatActiveSessionId=chatSessions[0].id;
  cfg.sessionId=chatActiveSessionId;
  chatSaveConfigObject(cfg);
  chatStartIndexedDbSessionLoad();
}
function chatNormalizeFolder(folder,index){
  folder=folder&&typeof folder==='object'?folder:{};
  return {
    id:String(folder.id||('f_'+Date.now().toString(36)+'_'+String(index||0))),
    name:String(folder.name||'未命名文件夹').trim().slice(0,40)||'未命名文件夹',
    color:String(folder.color||''),
    collapsed:folder.collapsed===true,
    order:isFinite(Number(folder.order))?Number(folder.order):Number(index||0),
    created:Number(folder.created||Date.now())||Date.now()
  };
}
function chatLoadFolders(){
  try{
    var raw=JSON.parse(localStorage.getItem(CHAT_FOLDERS_KEY)||'[]');
    chatFolders=Array.isArray(raw)?raw.map(chatNormalizeFolder):[];
  }catch(e){chatFolders=[]}
  chatFolders.sort(function(a,b){return a.order-b.order||a.created-b.created});
}
function chatSaveFolders(){
  try{localStorage.setItem(CHAT_FOLDERS_KEY,JSON.stringify(chatFolders.map(chatNormalizeFolder)))}catch(e){}
}
function chatFolderById(id){
  return chatFolders.find(function(folder){return folder.id===String(id||'')})||null;
}
function chatFolderId(){return 'f_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7)}
async function chatCreateFolder(name){
  var value=name;
  if(value===undefined)value=await ckPromptDialog('新建文件夹','',{placeholder:'文件夹名称',confirmText:'创建'});
  if(value===null)return null;
  value=String(value||'').trim();
  if(!value){toast('请输入文件夹名称');return null}
  var folder=chatNormalizeFolder({id:chatFolderId(),name:value,order:chatFolders.length,created:Date.now()},chatFolders.length);
  chatFolders.push(folder);
  chatSaveFolders();
  chatRenderSessions();
  return folder;
}
async function chatRenameFolder(id){
  var folder=chatFolderById(id);if(!folder)return;
  var value=await ckPromptDialog('重命名文件夹',folder.name,{placeholder:'文件夹名称',confirmText:'保存'});
  if(value===null)return;
  value=String(value||'').trim();
  if(!value){toast('文件夹名称不能为空');return}
  folder.name=value.slice(0,40);
  chatSaveFolders();chatRenderSessions();
}
async function chatDeleteFolder(id){
  var folder=chatFolderById(id);if(!folder)return;
  var count=chatSessions.filter(function(session){return session.folderId===id}).length;
  var confirmed=await ckConfirmDialog('删除“'+folder.name+'”文件夹？其中 '+count+' 个对话会移到未分组，不会被删除。',{title:'删除文件夹',confirmText:'删除',danger:true});
  if(!confirmed)return;
  chatSessions.forEach(function(session){if(session.folderId===id)session.folderId=''});
  chatFolders=chatFolders.filter(function(item){return item.id!==id});
  chatFolders.forEach(function(item,index){item.order=index});
  chatSaveFolders();chatSaveSessions();chatRenderSessions();
}
async function chatFolderMenu(id,event){
  if(event){event.preventDefault();event.stopPropagation()}
  var folder=chatFolderById(id);if(!folder)return;
  var count=chatSessions.filter(function(session){return session.folderId===id}).length;
  var action=await ckChooseDialog('管理「'+folder.name+'」',[
    {value:'rename',label:'重命名文件夹'},
    {value:'delete',label:'删除文件夹',hint:count?('里面 '+count+' 个对话会移到未分组'):'空文件夹',danger:true}
  ],{message:'文件夹里的对话不会被删除。'});
  if(action==='rename')return chatRenameFolder(id);
  if(action==='delete')return chatDeleteFolder(id);
}
function chatToggleFolder(id){
  var folder=chatFolderById(id);if(!folder)return;
  folder.collapsed=!folder.collapsed;
  chatSaveFolders();chatRenderSessions();
}
async function chatMoveSession(id,event){
  if(event){event.preventDefault();event.stopPropagation()}
  var session=chatSessions.find(function(item){return item.id===id});if(!session)return;
  var current=String(session.folderId||'');
  var choices=chatFolders.map(function(folder){
    var count=chatSessions.filter(function(item){return item.folderId===folder.id}).length;
    return {value:'folder:'+folder.id,label:folder.name,hint:folder.id===current?'当前位置':(count+' 个对话'),active:folder.id===current};
  });
  choices.push({value:'root',label:'未分组（放在文件夹外面）',hint:current?'':'当前位置',active:!current});
  choices.push({value:'new',label:'＋ 新建文件夹并移入'});
  var answer=await ckChooseDialog('移动「'+(session.title||'未命名对话')+'」',choices,{message:'选一个文件夹，点一下就移过去。'});
  if(answer===null||answer===undefined||answer==='')return;
  if(answer==='new'){
    var created=await chatCreateFolder();
    if(!created)return;
    session.folderId=created.id;
  }else if(answer==='root'){
    if(!current)return;
    session.folderId='';
  }else{
    var nextId=answer.slice(7);
    if(nextId===current)return;
    if(!chatFolderById(nextId))return;
    session.folderId=nextId;
  }
  session.updated=Date.now();
  chatSaveSessions();chatRenderSessions();
  var target=chatFolderById(session.folderId);
  toast(target?('已移到「'+target.name+'」'):'已移到未分组');
}
function chatSetSessionSearch(value){chatSessionSearch=String(value||'').trim().toLowerCase();chatRenderSessions()}
function chatSessionStorageData(maxSessions,maxVisible,maxTransport){
  return chatSessions.slice(0,maxSessions).map(function(s){
    s=chatNormalizeSession(s);
    return {
      id:s.id,
      folderId:String(s.folderId||''),
      title:s.title,
      created:s.created,
      updated:s.updated,
      messages:chatLimitArray(s.messages,maxVisible),
      transportMessages:chatLimitArray(s.transportMessages,maxTransport),
      transportUpdated:Number(s.transportUpdated||0)||0,
    lastChatActivityAt:Number(s.lastChatActivityAt)||0,
    timeReminderRoundCount:Number(s.timeReminderRoundCount)||0,
      replyDraft:s.replyDraft||null,
    dailyDigests:chatDailyDigestNormalize(s.dailyDigests),
    digestCycleMigration:s.digestCycleMigration||null,
    digestRollup:chatNormalizeDigestRollup(s.digestRollup),
    digestWork:chatDigestNormalizeWork(s.digestWork),
    digestOmittedCovered:chatDigestOmittedCoverage(s.digestOmittedCovered),
    digestCheckedDay:String(s.digestCheckedDay||''),
    digestRetryAfter:Number(s.digestRetryAfter)||0,
    digestPending:Array.isArray(s.digestPending)?s.digestPending:[],
    digestRemote:s.digestRemote||null,
    digestPreparingBase:s.digestPreparingBase||null,
    digestStaged:s.digestStaged||null,
    digestManualTrim:s.digestManualTrim||null,
    digestModelRun:s.digestModelRun||null,
    digestAutoArm:s.digestAutoArm||null,
    digestAutoArmTry:s.digestAutoArmTry||null,
    digestAutoSetting:s.digestAutoSetting||null,
    digestServerTrim:s.digestServerTrim||null,
    digestManualCompleted:s.digestManualCompleted||null,
    digestLastSync:s.digestLastSync||null,
    digestRecoveryCancelled:s.digestRecoveryCancelled||null,
    digestSettingsRequest:s.digestSettingsRequest||null,
    nativeThinkingCleanedAt:Number(s.nativeThinkingCleanedAt)||0,
    nativeThinkingSyncPending:Number(s.nativeThinkingSyncPending)||0,
    wakeEnabled:s.wakeEnabled===true,
    wakeSyncAt:Number(s.wakeSyncAt)||0,
    digestTrimDecision:s.digestTrimDecision||null,
    digestTransportEpoch:s.digestTransportEpoch||null,
    digestTransportSourceAt:Number(s.digestTransportSourceAt)||0,
    digestActivePack:s.digestActivePack||null,
    digestReadyTrims:Array.isArray(s.digestReadyTrims)?s.digestReadyTrims:[],
    digestRemoteConflict:s.digestRemoteConflict||null,
    digestManualPending:s.digestManualPending||null,
    digestSettingsPending:s.digestSettingsPending||null,
    digestSchedule:s.digestSchedule||null,
      latestRecall:s.latestRecall&&typeof s.latestRecall==='object'?JSON.parse(JSON.stringify(s.latestRecall)):null,
      apiProviderId:String(s.apiProviderId||'').trim(),
      apiModel:String(s.apiModel||'').trim(),
      trimOverrideEnabled:s.trimOverrideEnabled===true,
      trimConfig:chatNormalizeAutoTrimConfig(s.trimConfig),
      cacheRebuildPending:s.cacheRebuildPending===true,
    trimRetryAfter:Number(s.trimRetryAfter||0)||0,
      cacheFullCreatedAt:s.cacheFullCreatedAt||0,
      cacheFullCreateTokens:s.cacheFullCreateTokens||0,
      cacheLastReadAt:s.cacheLastReadAt||0,
      cacheLastReadTokens:s.cacheLastReadTokens||0,
      cacheGeneration:s.cacheGeneration||0,
      systemPromptCacheStrategy:s.systemPromptCacheStrategy||'',
      systemPromptCacheRequestedAt:s.systemPromptCacheRequestedAt||0,
      systemPromptCacheUntil:s.systemPromptCacheUntil||0,
      autoCleanLastRound:s.autoCleanLastRound||0,
      autoCleanLastCacheActivityAt:s.autoCleanLastCacheActivityAt||0,
      firstUserText:String(s.firstUserText||'').slice(0,3000),
      firstUserTs:s.firstUserTs||0
    };
  });
}
function chatSaveSessions(options){
  var ids=options&&options.sessionIds;
  var fullData=ids?chatSessions.filter(function(session){return ids.indexOf(session.id)>=0}).map(chatNormalizeSession):chatSessionStorageData(CHAT_MAX_SESSIONS,CHAT_MAX_VISIBLE_MESSAGES,CHAT_MAX_TRANSPORT_MESSAGES);
  chatSaveSessionsToIndexedDb(fullData,!!ids);
  var visibleLimit=(chatIndexedDbSupported()&&!chatIndexedDbFailed)?CHAT_LOCAL_SUMMARY_VISIBLE_MESSAGES:CHAT_MAX_VISIBLE_MESSAGES;
  var transportLimit=(chatIndexedDbSupported()&&!chatIndexedDbFailed)?CHAT_LOCAL_SUMMARY_TRANSPORT_MESSAGES:CHAT_MAX_TRANSPORT_MESSAGES;
  var data=chatSessionStorageData(CHAT_MAX_SESSIONS,visibleLimit,transportLimit);
  if(chatStoreJson(CHAT_MESSAGES_KEY,data))return;
  chatDebugRecords=[];
  try{localStorage.removeItem(CHAT_DEBUG_KEY)}catch(e){}
  if(chatStoreJson(CHAT_MESSAGES_KEY,data))return;
  data=chatSessionStorageData(30,30,10);
  if(chatStoreJson(CHAT_MESSAGES_KEY,data))return;
  data=chatSessionStorageData(20,10,0);
  chatStoreJson(CHAT_MESSAGES_KEY,data);
}
function chatMarkSessionsReady(){
  if(chatSessionsReady)return;
  chatSessionsReady=true;
  // race 期间被门闩拦下的写入在此合并 flush 一次，保证内存权威全量落盘。
  if(chatPendingIdbSave){
    chatPendingIdbSave=false;
    chatSaveSessionsToIndexedDb(chatSessionStorageData(CHAT_MAX_SESSIONS,CHAT_MAX_VISIBLE_MESSAGES,CHAT_MAX_TRANSPORT_MESSAGES));
  }
}
function chatNotifyPersistenceDegraded(){
  if(chatStorageDegradedWarned)return;
  chatStorageDegradedWarned=true;
  try{toast('本机无法完整保存聊天历史，较早的消息可能不会被保留',5000)}catch(e){}
}
function chatStartIndexedDbSessionLoad(){
  if(!chatIndexedDbSupported()||chatIndexedDbFailed)return Promise.resolve(chatSessions);
  if(chatSessionsLoadPromise)return chatSessionsLoadPromise;
  var localSnapshot=(chatSessions||[]).map(chatNormalizeSession);
  chatSessionsLoadPromise=chatLoadSessionsFromIndexedDb().then(function(stored){
    chatSessionsLoadedFromIndexedDb=true;
    if(stored&&stored.length){
      var pending=(chatMessages||[]).filter(function(m){return m&&m.role==='pending_user'});
      chatSessions=stored;
      var cfg=chatLoadConfig();
      chatActiveSessionId=cfg.sessionId||chatActiveSessionId;
      if(!chatSessions.some(function(s){return s.id===chatActiveSessionId})){
        chatActiveSessionId=(chatSessions[0]&&chatSessions[0].id)||chatSessionId();
        cfg.sessionId=chatActiveSessionId;
        chatSaveConfigObject(cfg);
      }
      chatMessages=chatCurrentSession().messages||[];
      pending.forEach(function(m){
        var exists=chatMessages.some(function(x){
          return x&&x.role===m.role&&x.ts===m.ts&&x.text===m.text&&JSON.stringify(chatMessageImages(x))===JSON.stringify(chatMessageImages(m));
        });
        if(!exists)chatMessages.push(m);
      });
      // 权威全量已回填到内存，此后写入才安全。开门闩并合并 race 期间挂起的保存。
      chatMarkSessionsReady();
      chatSaveSessions();
      if(chatInitialized){
        chatRenderSessions();
        chatRenderMessages();
        // 记忆块里的当日截断总结也要重画：init 时那次渲染读的是 localStorage 摘要，
        // 权威全量刚在这里回填，不补这一下刷新页面后那块就一直是空的。
        chatRenderDailyDigest(cfg);
        chatRenderSessionRecall();
        chatUpdateRuntime(cfg);
        // 权威全量到位之后才有资格判断"哪一轮被打断了"：摘要那一刻可能还没写进标记。
        chatRecoverInterruptedTurns({silent:false});
      }
      return chatSessions;
    }
    // IndexedDB 确为空：仅此时才允许用 localStorage 摘要迁移写入，
    // 避免用 40 条摘要覆盖任何已存在的全量历史。
    if(localSnapshot.length){
      chatSessions=localSnapshot;
    }
    chatMarkSessionsReady();
    if(localSnapshot.length){
      chatSaveSessionsToIndexedDb(chatSessionStorageData(CHAT_MAX_SESSIONS,CHAT_MAX_VISIBLE_MESSAGES,CHAT_MAX_TRANSPORT_MESSAGES));
    }
    if(chatInitialized)chatRenderSessions();
    return chatSessions;
  }).catch(function(e){
    chatIndexedDbFailed=true;
    if(window.console&&console.warn)console.warn('[CK chat] IndexedDB load failed:',e);
    // IndexedDB 不可用：解锁保存门闩，让 localStorage 降级副本仍能持续写入，
    // 并提示用户历史可能无法完整持久化。
    chatMarkSessionsReady();
    chatNotifyPersistenceDegraded();
    if(chatInitialized)chatRenderSessions();
    return chatSessions;
  });
  return chatSessionsLoadPromise;
}
function chatEnsureSessionsReady(){
  return chatStartIndexedDbSessionLoad();
}
function chatCurrentSession(){
  var s=chatSessions.find(function(x){return x.id===chatActiveSessionId});
  if(!s){
    s={id:chatActiveSessionId||chatSessionId(),title:chatDefaultWindowTitle(),messages:[],transportMessages:[],firstUserText:'',firstUserTs:0,created:Date.now(),updated:Date.now()};
    chatActiveSessionId=s.id;
    chatSessions.unshift(s);
  }
  return s;
}
function chatEnsureSessionAnchor(fallbackText){
  var s=chatCurrentSession();
  if(s.firstUserText)return s.firstUserText;
  var first=(s.messages||chatMessages||[]).find(function(m){
    return m&&m.role==='user'&&chatMessageHasContent(m);
  });
  var text=first?chatMessageDisplayText(first):String(fallbackText||'').trim();
  if(!text)return '';
  s.firstUserText=text.slice(0,3000);
  s.firstUserTs=(first&&first.ts)||Date.now();
  chatSaveSessions();
  return s.firstUserText;
}
function chatSessionPreview(s){
  var m=(s.messages||[]).slice().reverse().find(function(x){return x&&x.role!=='system'&&chatMessageHasContent(x)});
  return m?chatMessageDisplayText(m).replace(/\s+/g,' ').slice(0,54):'还没有消息';
}
function chatSessionMeta(s){
  // localStorage 只存最近一小段摘要；完整 IndexedDB 历史到位前不能用它报总轮数。
  if(!chatSessionsReady&&chatIndexedDbSupported()&&!chatIndexedDbFailed)return '加载中';
  // 侧栏按屏幕历史的发送批次计数。编辑后的 transport 可能把同一批用户气泡
  // 展开成多条 user，发送中也可能仍是上一轮快照，不能拿它作显示轮数。
  var sent=((s&&s.messages)||[]).filter(function(message){
    return message&&(message.role==='assistant'||(message.role==='user'&&message.sendFailed!==true));
  });
  var n=chatAutoTrimRoundCount(sent);
  return (n?n+' 轮':'新会话')+(s&&s.updated?' · '+chatTimeLabel(s.updated):'');
}
function chatSessionRowHtml(s,folderName){
  return '<div class="chat-session-row '+(s.id===chatActiveSessionId?'active':'')+'"><button class="chat-session-item" type="button"'+(s.id===chatActiveSessionId?' aria-current="true"':'')+' onclick="chatSelectSession(\''+escAttr(s.id)+'\')"><span class="chat-session-title">'+esc(s.title||'未命名对话')+'</span><small class="chat-session-preview">'+esc(chatSessionPreview(s))+'</small><em class="chat-session-meta">'+esc(chatSessionMeta(s))+'</em>'+(folderName?'<small class="chat-session-folder-label">'+esc(folderName)+'</small>':'')+'</button><button class="chat-session-more" type="button" onclick="chatSessionMenu(\''+escAttr(s.id)+'\',event)" title="对话操作" aria-label="对话操作：'+escAttr(s.title||'未命名对话')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></button></div>';
}
async function chatSessionMenu(id,event){
  if(event){event.preventDefault();event.stopPropagation()}
  var session=chatSessions.find(function(item){return item.id===id});
  if(!session)return;
  var answer=await ckChooseDialog(session.title||'对话操作',[
    {value:'move',label:'移动到文件夹'},
    {value:'delete',label:'删除对话',danger:true}
  ]);
  if(answer==='move')return chatMoveSession(id);
  if(answer==='delete')return chatDeleteSession(id);
}
function chatRenderSessions(){
  if(window.ckMonthly)ckMonthly.checkDraft();
  var list=document.getElementById('chat-session-list');
  var count=document.getElementById('chat-session-count');
  if(count)count.textContent=String(chatSessions.length);
  if(!list)return;
  chatSessions.sort(function(a,b){return (b.updated||0)-(a.updated||0)});
  var validFolderIds={};chatFolders.forEach(function(folder){validFolderIds[folder.id]=true});
  var filtered=chatSessions.filter(function(session){
    if(!chatSessionSearch)return true;
    return [session.title,chatSessionPreview(session),chatSessionMeta(session),(chatFolderById(session.folderId)||{}).name].join(' ').toLowerCase().indexOf(chatSessionSearch)>=0;
  });
  var rows='';
  if(chatSessionSearch){
    rows=filtered.map(function(session){var folder=chatFolderById(session.folderId);return chatSessionRowHtml(session,folder?folder.name:'未分组')}).join('');
    if(!rows)rows='<div class="chat-session-search-empty">没有匹配的对话</div>';
  }else{
    chatFolders.forEach(function(folder){
      var sessions=filtered.filter(function(session){return session.folderId===folder.id});
      var body=sessions.length?sessions.map(function(session){return chatSessionRowHtml(session,'')}).join(''):'<div class="chat-folder-empty">还没有对话。在对话右侧菜单中选择“移动到文件夹”。</div>';
      rows+='<section class="chat-folder'+(folder.collapsed?' collapsed':'')+'"><div class="chat-folder-head"><button type="button" onclick="chatToggleFolder(\''+escAttr(folder.id)+'\')" aria-expanded="'+(folder.collapsed?'false':'true')+'"><span class="chat-folder-chevron">⌄</span><b>'+esc(folder.name)+'</b><small>'+sessions.length+'</small></button><button class="chat-folder-menu" type="button" onclick="chatFolderMenu(\''+escAttr(folder.id)+'\',event)" title="重命名或删除文件夹" aria-label="重命名或删除文件夹">⋯</button></div><div class="chat-folder-body">'+body+'</div></section>';
    });
    var ungrouped=filtered.filter(function(session){return !session.folderId||!validFolderIds[session.folderId]});
    if(ungrouped.length||!chatFolders.length)rows+='<section class="chat-folder chat-folder-ungrouped"><div class="chat-folder-divider"><span>未分组</span><small>'+ungrouped.length+'</small></div><div class="chat-folder-body">'+ungrouped.map(function(session){return chatSessionRowHtml(session,'')}).join('')+'</div></section>';
  }
  if(!chatSessions.length&&!chatSessionSearch){
    rows+='<div class="chat-session-search-empty">还没有对话，点上方“新对话”开始。</div>';
  }
  list.innerHTML=rows;
}
async function chatDeleteSession(id,event){
  if(event){
    event.preventDefault();
    event.stopPropagation();
  }
  if(chatSending||chatDeleteDigestBusy)return;
  chatFlushAssistantRevealQueue();
  var s=chatSessions.find(function(x){return x.id===id});
  if(!s)return;
  if(!chatSessionsReady){toast('正在加载完整聊天记录，请稍后再删除');return;}
  var title=(s&&s.title)||'这个对话';
  chatDeleteDigestBusy=true;
  var handoff=null;
  try{
  if(String(s.title||'').trim()==='小克'){
    if(!await ckConfirmDialog('删除“'+title+'”后，本机对话及其后台截断任务、总结状态记录将一并移除。',{title:'删除对话',confirmText:'删除',danger:true}))return;
  }else{
    var choice=await ckChooseDialog('删除「'+title+'」',[
      {value:'summarize',label:'确定 · 总结后删除',hint:'使用总结截断模型，保存成功后删除。'},
      {value:'delete',label:'不总结，直接删除',hint:'删除本机对话及其后台截断任务、总结状态记录。',danger:true}
    ],{message:'是否将这个窗口尚未总结的聊天汇入「小克」的当日总结？',cancelText:'取消'});
    if(choice!=='summarize'&&choice!=='delete')return;
    if(choice==='summarize'){
      handoff=await chatDeleteDigestHandoff(s);
      chatSetStatus('总结已保存，正在同步「小克」…');
      var handoffCfg=chatLoadConfig();
      if((handoff.groups||handoff.target.digestManualPending)&&(!await chatSyncNightlyDigest(handoffCfg,{session:handoff.target,force:true})||handoff.target.digestManualPending===chatNightlyScope(handoffCfg)||handoff.target.digestRemoteConflict)){
        throw Error('总结已保存在「小克」，后台同步尚未确认；原窗口已保留，再次操作不会重复汇入。');
      }
    }
  }
  if(chatSending||chatTrimBusy||chatTrimTransaction||chatActiveDigestJob){toast('正在处理聊天或总结，原窗口已保留');return;}
  if(handoff&&(handoff.scope!==chatNightlyScope(chatLoadConfig())||handoff.sourceStamp!==chatDeleteDigestSourceStamp(s))){
    toast('汇入后聊天或网关有变化，原窗口已保留；可重新操作补齐新内容',6000);return;
  }
  var deleteSourceStamp=chatDeleteDigestSourceStamp(s);
  var deleteScope=chatNightlyScope(chatLoadConfig());
  if(typeof chatWakeForget==='function'&&!await chatWakeForget(id))return;
  if(chatSending||chatTrimBusy||chatTrimTransaction||deleteScope!==chatNightlyScope(chatLoadConfig())||chatDailyDigestFindSession(id)!==s||deleteSourceStamp!==chatDeleteDigestSourceStamp(s)){
    toast('删除前聊天内容有变化，原窗口已保留',5000);return;
  }
  chatDigestForgetSession(id,chatLoadConfig());
  chatDeletedSessionIds[id]=true;
  chatSessions=chatSessions.filter(function(x){return x.id!==id});
  if(!chatSessions.length){
    var newId=chatSessionId();
    chatSessions=[{id:newId,title:chatNowTitle(),messages:[],transportMessages:[],firstUserText:'',firstUserTs:0,created:Date.now(),updated:Date.now()}];
    chatActiveSessionId=newId;
  }else if(chatActiveSessionId===id){
    chatSessions.sort(function(a,b){return (b.updated||0)-(a.updated||0)});
    chatActiveSessionId=handoff?handoff.target.id:chatSessions[0].id;
  }
  var cfg=chatLoadConfig();
  cfg.sessionId=chatActiveSessionId;
  cfg.memoryPreview='';
  chatSaveConfigObject(cfg);
  chatMessages=chatCurrentSession().messages||[];
  var sessionInput=document.getElementById('chat-session-id');
  if(sessionInput)sessionInput.value=chatActiveSessionId;
  var memoryPack=document.getElementById('chat-memory-pack');
  if(memoryPack)memoryPack.value='';
  chatSaveSessions();
  chatRenderSessions();
  chatRenderMessages();
  chatRenderDailyDigest(cfg);
  chatUpdateRuntime(cfg);
  if(typeof ckRefreshSubscription==='function')ckRefreshSubscription();
  var message=handoff?(handoff.groups?'已汇入「小克」的当日总结，原窗口已删除':'没有尚未总结的内容，原窗口已删除'):'对话已删除';
  chatSetStatus(message);toast(message);
  }catch(error){
    var failure=chatDigestSafeError(error,chatLoadConfig());chatSetStatus(failure);toast(failure,6000);
  }finally{chatDeleteDigestBusy=false;}
}
function chatSelectSession(id){
  if(chatSending)return;
  chatCloseQuickFactMenu(false);
  if(chatActiveSessionId!==id)chatAttachmentSessionEpoch++;
  chatResetSearch();
  chatFlushAssistantRevealQueue();
  chatActiveSessionId=id;
  var cfg=chatLoadConfig();
  cfg.sessionId=id;
  chatSaveConfigObject(cfg);
  chatWriteForm(cfg);
  chatMessages=chatCurrentSession().messages||[];
  chatRenderSessions();
  chatRenderMessages();
  chatUpdateRuntime(cfg);
  chatSetStatus('已切换对话');
  chatToggleSessions(false,true);
  if(typeof ckRefreshSubscription==='function')ckRefreshSubscription();
}
function chatLoadLocalMessages(){
  chatLoadSessions();
  chatMessages=chatCurrentSession().messages||[];
}
function chatSaveLocalMessages(){
  var s=chatCurrentSession();
  s.messages=chatLimitArray(chatMessages,CHAT_MAX_VISIBLE_MESSAGES);
  s.updated=Date.now();
  chatSaveSessions();
  chatRenderSessions();
  chatRenderTrimState();
}
var chatDeferredSessionIds={};
function chatFlushDeferredSessionSave(){
  if(chatDeferredSaveHandle){
    if(chatDeferredSaveUsesIdle)cancelIdleCallback(chatDeferredSaveHandle);
    else clearTimeout(chatDeferredSaveHandle);
    chatDeferredSaveHandle=0;
  }
  var ids=Object.keys(chatDeferredSessionIds);chatDeferredSessionIds={};
  if(!ids.length)return;
  chatSaveSessions({sessionIds:ids});
  var shell=document.querySelector('.chat-shell');
  if(shell&&shell.classList.contains('chat-sessions-open'))chatRenderSessions();
  chatRenderTrimState();
}
function chatScheduleSessionSave(sessionId){
  if(!sessionId)return;
  chatDeferredSessionIds[sessionId]=true;
  if(chatDeferredSaveHandle)return;
  chatDeferredSaveUsesIdle=typeof requestIdleCallback==='function'&&typeof cancelIdleCallback==='function';
  if(chatDeferredSaveUsesIdle)chatDeferredSaveHandle=requestIdleCallback(chatFlushDeferredSessionSave,{timeout:800});
  else chatDeferredSaveHandle=setTimeout(chatFlushDeferredSessionSave,40);
}
function chatSaveLocalMessagesDeferred(){
  var s=chatCurrentSession();
  s.messages=chatLimitArray(chatMessages,CHAT_MAX_VISIBLE_MESSAGES);
  s.updated=Date.now();
  chatScheduleSessionSave(s.id);
}
function chatInsertRenderedMessageRow(box,html,index){
  if(!box)return;
  var rows=Array.prototype.slice.call(box.querySelectorAll('.chat-msg-row[data-chat-index]'));
  var next=rows.find(function(row){return Number(row.getAttribute('data-chat-index'))>index});
  if(next)next.insertAdjacentHTML('beforebegin',html);
  else box.insertAdjacentHTML('beforeend',html);
}
function chatUpdateMessageRowOnly(index){
  chatRenderCurrentThinking();
  var box=chatMessagesBox();
  var message=chatMessages[index];
  if(!box||!message||index<0)return null;
  var row=box.querySelector('.chat-msg-row[data-chat-index="'+String(index)+'"]');
  if(chatIsAssistantRevealPending(message)){
    if(row)row.remove();
    return null;
  }
  var html=chatRenderMessageRow(message,index);
  if(row)row.outerHTML=html;
  else chatInsertRenderedMessageRow(box,html,index);
  return box.querySelector('.chat-bubble[data-i="'+String(index)+'"]');
}
function chatYieldAfterVisualFeedback(){
  return new Promise(function(resolve){
    if(typeof requestAnimationFrame!=='function'){setTimeout(resolve,0);return}
    requestAnimationFrame(function(){setTimeout(resolve,0)});
  });
}
function chatDeferAfterSendPaint(fn){
  if(typeof fn!=='function')return;
  if(typeof requestAnimationFrame!=='function'){setTimeout(fn,0);return}
  requestAnimationFrame(function(){setTimeout(fn,0)});
}
function chatRestoreSendButton(){
  var btn=document.getElementById('chat-send-btn');
  if(!btn)return;
  btn.disabled=false;
  btn.textContent=chatEditingIndex>=0?'保存':'发送';
  btn.title=chatEditingIndex>=0?'保存编辑':'发送';
  btn.classList.remove('chat-stop-btn');
}
function chatSendButtonCanStop(){
  return chatSending&&!(chatActiveRequest&&chatActiveRequest.responseReceived);
}
function chatMarkResponseReceived(request){
  if(!request||request!==chatActiveRequest||request.stopped||request.finished||request.responseReceived)return;
  request.responseReceived=true;
  // Restore immediately on network receipt, before decoding or rendering the reply.
  chatRestoreSendButton();
}
function chatQueueSendDuringResponse(){
  var request=chatActiveRequest;
  if(!request||!request.responseReceived||request.stopped||request.finished)return;
  if(chatEditingIndex>=0){chatSaveEditedMessage();return;}
  if(chatImageEncodingCount>0||chatFileReadingCount>0){
    toast(chatFileReadingCount>0?'文件读取中':'图片处理中');
    return;
  }
  chatStoreDraftMessage({keepFocus:true});
  var pending=chatPendingMessages().filter(chatMessageHasContent);
  if(!pending.length){toast('没有要发送的内容');return;}
  request.queuedPendingIds=pending.map(chatEnsurePendingMessageId);
  if(request.checkpointReply)request.checkpointReply();
  toast('已排队，本轮回复接收完成后发送');
}
function chatSendQueuedResponse(request){
  if(!request||request.stopped||!request.finished||!request.queuedPendingIds||chatSending)return;
  var pending=chatPendingMessages();
  if(!pending.some(function(message){return request.queuedPendingIds.indexOf(message.pendingId)>=0;}))return;
  // Only send the batch explicitly submitted; leave later drafts for the next click.
  return chatSubmitPendingMessages({inputSnapshot:true,extraText:'',draftImages:[],draftFiles:[],pendingIds:request.queuedPendingIds});
}
function chatReleaseSendingUi(request){
  if(request&&chatActiveRequest!==request)return false;
  if(request)request.finished=true;
  chatSending=false;
  chatAbort=null;
  chatActiveRequest=null;
  chatRestoreSendButton();
  if(typeof ckRefreshSubscription==='function')ckRefreshSubscription();
  return true;
}
function chatFinalizeStoppedRequest(request){
  if(!request||request.stopRecorded)return false;
  request.stopRecorded=true;
  var submitTs=Number(request.submitTs)||Date.now();
  (request.pendingMessages||[]).forEach(function(message){
    var index=chatMessages.indexOf(message);
    if(index<0||!message||(message.role!=='user'&&message.role!=='pending_user'))return;
    if(request.streamStarted&&message.inFlightTurnId)message.deliveryPendingTurnId=message.inFlightTurnId;
    message.role='pending_user';
    message.ts=submitTs;
    message.cacheHit=false;
    chatEnsurePendingMessageId(message);
    delete message.regenerateRequest;
    delete message.regenerateCutoff;
    delete message.sendFailed;
    delete message.sendFailureCode;
    delete message.failedAt;
    delete message.inFlight;
    delete message.inFlightAt;
    delete message.inFlightTurnId;
    delete message.cacheRead;
    delete message.cacheCreate;
    delete message.cacheState;
    delete message.cacheInputTotal;
    delete message.cacheRatio;
    chatMarkMessageFresh(message);
  });
  var session=chatCurrentSession();
  if(session&&request.transportSnapshot){
    session.transportMessages=chatLimitArray(request.transportSnapshot.messages||[],CHAT_MAX_TRANSPORT_MESSAGES);
    session.transportUpdated=Number(request.transportSnapshot.updated)||0;
  }
  if(request.out&&request.out.parentNode)request.out.parentNode.remove();
  request.out=null;
  chatSaveLocalMessages();
  chatRenderMessages({respectUserScroll:true,newMessage:true,removeEphemeral:true});
  chatRenderPendingBar();
  chatSetStatus('已停止');
  return true;
}
function chatBeginSendingUi(){
  var btn=document.getElementById('chat-send-btn');
  var controller=(typeof AbortController!=='undefined')?new AbortController():null;
  var request={
    id:++chatRequestSeq,
    controller:controller,
    stopped:false,
    responseReceived:false,
    stopRecorded:false,
    finished:false,
    pendingMessages:[],
    transportSnapshot:null,
    turnId:'',
    cacheLifecycleCaptured:false,
    submitTs:Date.now(),
    out:null
  };
  chatSending=true;
  chatAbort=controller;
  chatActiveRequest=request;
  if(btn){
    btn.disabled=false;
    btn.textContent='停止';
    btn.title='停止请求';
    btn.classList.add('chat-stop-btn','chat-send-feedback');
    if(typeof requestAnimationFrame==='function')requestAnimationFrame(function(){btn.classList.remove('chat-send-feedback')});
  }
  chatStreamProgressStart();chatStreamProgressSet('准备中');
  chatSetStatus('正在请求网关...');
  return request;
}
function chatIsAutoTrimTurn(m){
  if(!m||typeof m!=='object')return false;
  if(m.role!=='user'&&m.role!=='pending_user')return false;
  return chatMessageHasContent(m);
}
function chatAutoTrimRoundCount(list){
  if(CHAT_HISTORY_TOOLS)return CHAT_HISTORY_TOOLS.localTurnGroups(list||[]).length;
  return (Array.isArray(list)?list:[]).filter(chatIsAutoTrimTurn).length;
}
function chatConversationRoundCount(localMessages,transportMessages){
  if(CHAT_HISTORY_TOOLS&&CHAT_HISTORY_TOOLS.conversationRoundCount){
    return CHAT_HISTORY_TOOLS.conversationRoundCount(localMessages||[],transportMessages||[]);
  }
  var transportCount=chatTransportRoundCount(transportMessages||[]);
  return transportCount||chatAutoTrimRoundCount(localMessages||[]);
}
function chatCacheActivityReference(session,fallbackTimestamp){
  if(CHAT_HISTORY_TOOLS&&CHAT_HISTORY_TOOLS.cacheActivityReference){
    return CHAT_HISTORY_TOOLS.cacheActivityReference(session||{},fallbackTimestamp||0);
  }
  var fullCreate=Math.max(0,Number(session&&session.cacheFullCreatedAt)||0);
  var lastRead=Math.max(0,Number(session&&session.cacheLastReadAt)||0);
  if(fullCreate>=lastRead&&fullCreate>0)return {timestamp:fullCreate,source:'full_create'};
  if(lastRead>0)return {timestamp:lastRead,source:'cache_read'};
  var fallback=Math.max(0,Number(fallbackTimestamp)||0);
  return {timestamp:fallback,source:fallback?'last_message':'none'};
}
function chatTransportRoundCount(list){
  if(CHAT_HISTORY_TOOLS)return CHAT_HISTORY_TOOLS.transportTurnGroups(list||[]).length;
  return (Array.isArray(list)?list:[]).filter(function(message){return message&&message.role==='user'}).length;
}
function chatCurrentConversationRoundCount(){
  var session=chatCurrentSession();
  return chatConversationRoundCount(chatMessages,(session&&session.transportMessages)||[]);
}
function chatResetSessionAnchorFromMessages(s){
  s=s||chatCurrentSession();
  var first=(s.messages||[]).find(function(m){
    return m&&(m.role==='user'||m.role==='pending_user')&&chatMessageHasContent(m);
  });
  if(first){
    s.firstUserText=chatMessageDisplayText(first).slice(0,3000);
    s.firstUserTs=Number(first.ts||0)||Date.now();
  }else{
    s.firstUserText='';
    s.firstUserTs=0;
  }
}
function chatPlanAutoTrimForPendingBatch(cfg,submittedPending,opts){
  opts=opts||{};
  var selected=new Set(submittedPending||[]);
  var deferred=chatPendingMessages().filter(function(message){return !selected.has(message)});
  var deferredSet=new Set(deferred);
  var working=deferred.length?chatMessages.filter(function(message){return !deferredSet.has(message)}):chatMessages.slice();
  var trim=chatAutoTrimConfigFrom(cfg||chatLoadConfig());
  if(opts.reserveRounds)trim.keep=Math.max(0,trim.keep-Math.max(0,Math.floor(Number(opts.reserveRounds)||0)));
  var session=chatCurrentSession();
  var localPlan=CHAT_HISTORY_TOOLS
    ?CHAT_HISTORY_TOOLS.trimLocalTurns(working,trim.keep,{excluded:selected})
    :{before:chatAutoTrimRoundCount(working),after:chatAutoTrimRoundCount(working),dropped:0,keptMessages:working.slice(),droppedMessages:[]};
  var transportMessages=Array.isArray(session&&session.transportMessages)?session.transportMessages:[];
  var transportPlan=CHAT_HISTORY_TOOLS
    ?CHAT_HISTORY_TOOLS.trimTransportTurns(transportMessages,trim.keep)
    :{before:chatTransportRoundCount(transportMessages),after:chatTransportRoundCount(transportMessages),dropped:0,keptMessages:transportMessages.slice(),droppedMessages:[]};
  var canonicalTransport=transportPlan.before>0;
  var historyRounds=canonicalTransport?transportPlan.before:localPlan.before;
  var lastActivityTs=0;
  for(var i=working.length-1;i>=0;i--){
    var message=working[i];
    if(selected.has(message))continue;
    if(chatIsRealMessage(message)){lastActivityTs=Number(message.ts||0)||0;break}
  }
  var manual=opts.force===true||opts.trigger==='manual';
  var pendingBoundary=!!(!manual&&selected.size>0&&session&&session.cacheRebuildPending===true);
  var cacheReference=chatCacheActivityReference(session,lastActivityTs);
  var cacheReferenceTs=cacheReference.timestamp;
  var cacheAgeMs=cacheReferenceTs?Math.max(0,Date.now()-cacheReferenceTs):0;
  // 1h 边界对全部缓存策略一致生效。缓存策略只决定上游 cache_control 断点位置和
  // 旧召回块保留方式，不决定是否允许清理历史；旧实现限定 ttl==='1h' 会让
  // single_5m / assistant_latest / prefix_24h 永远不触发自动截断。
  // idleCheck=true 是页面在线定时器的空闲兜底路径：此时没有待发送消息，
  // 也要允许到点截断，否则 1h 自动截断只能等下一次发送才生效。
  var cacheAgeBoundary=!!(
    trim.enabled&&(selected.size>0||opts.idleCheck===true)&&
    cacheReferenceTs&&cacheAgeMs>=chatDigestCacheTtl(cfg)
  );
  // A round limit prepares the cut early; automatic activation still waits for
  // a full hour since the latest successful cache read/create.
  var roundLimitBoundary=!!(
    trim.roundLimitEnabled&&cacheReferenceTs&&cacheAgeMs>=chatDigestCacheTtl(cfg)&&(selected.size>0||opts.idleCheck===true)&&
    historyRounds>=trim.roundLimit
  );
  var retryBlocked=!manual&&Number(session&&session.trimRetryAfter||0)>Date.now();
  var thresholdMet=Math.max(0,historyRounds-trim.keep)>=trim.minimum;
  var boundary=!retryBlocked&&(manual||cfg.digestCurrentModel!==true&&thresholdMet&&(pendingBoundary||roundLimitBoundary||cacheAgeBoundary));
  var trigger=manual
    ?String(opts.trigger||'manual')
    :(pendingBoundary?'pending_rebuild':(roundLimitBoundary?'round_limit':'cache_1h'));
  var base={
    boundary:boundary,
    cacheBoundary:boundary,
    trigger:trigger,
    manual:manual,
    cacheAgeBoundary:cacheAgeBoundary,
    roundLimitBoundary:roundLimitBoundary,
    roundLimit:trim.roundLimit,
    cacheAgeMs:cacheAgeMs,
    cacheReferenceTs:cacheReferenceTs,
    cacheReferenceSource:cacheReference.source,
    lastActivityTs:lastActivityTs,
    cacheNoticePresent:cacheReferenceTs?chatHasCacheNoticeAfter(cacheReferenceTs):false,
    trimmed:false,before:historyRounds,after:historyRounds,dropped:0,
    historyBefore:historyRounds,historyAfter:historyRounds,
    keep:trim.keep,deferred:deferred,
    keptMessages:working,droppedMessages:[],
    keptTransportMessages:transportMessages.slice(),
    droppedTransportMessages:[],
    canonicalTransport:canonicalTransport,
    transportBefore:transportPlan.before,transportAfter:transportPlan.before,transportDropped:0,
    localBefore:localPlan.before,localAfter:localPlan.before,localDropped:0,
    editingMessage:chatEditingIndex>=0?chatMessages[chatEditingIndex]:null,
    forceCacheRebuild:false,
  };
  if(!boundary)return base;

  var shouldTrim=(!pendingBoundary||cacheAgeBoundary||roundLimitBoundary)&&opts.skipTrim!==true&&historyRounds>trim.keep;
  var keptMessages=shouldTrim?localPlan.keptMessages:working.slice();
  var droppedMessages=shouldTrim?localPlan.droppedMessages:[];
  var keptTransportMessages=shouldTrim&&canonicalTransport?transportPlan.keptMessages:transportMessages.slice();
  var drop=shouldTrim?(canonicalTransport?transportPlan.dropped:localPlan.dropped):0;
  var after=Math.max(0,historyRounds-drop);
  return {
    boundary:true,
    cacheBoundary:true,
    trigger:trigger,
    manual:manual,
    cacheAgeBoundary:cacheAgeBoundary,
    roundLimitBoundary:roundLimitBoundary,
    roundLimit:trim.roundLimit,
    cacheAgeMs:cacheAgeMs,
    cacheReferenceTs:cacheReferenceTs,
    cacheReferenceSource:base.cacheReferenceSource,
    lastActivityTs:lastActivityTs,
    cacheNoticePresent:base.cacheNoticePresent,
    trimmed:shouldTrim&&drop>0,
    before:historyRounds,
    after:after,
    dropped:drop,
    historyBefore:historyRounds,
    historyAfter:after,
    keep:trim.keep,
    droppedMessages:droppedMessages,
    keptMessages:keptMessages,
    keptTransportMessages:keptTransportMessages,
    droppedTransportMessages:shouldTrim&&canonicalTransport?transportPlan.droppedMessages:[],
    canonicalTransport:canonicalTransport,
    transportBefore:transportPlan.before,
    transportAfter:shouldTrim&&canonicalTransport?transportPlan.after:transportPlan.before,
    transportDropped:shouldTrim&&canonicalTransport?transportPlan.dropped:0,
    localBefore:localPlan.before,
    localAfter:shouldTrim?localPlan.after:localPlan.before,
    localDropped:shouldTrim?localPlan.dropped:0,
    deferred:deferred,
    editingMessage:base.editingMessage,
    forceCacheRebuild:pendingBoundary||drop>0,
  };
}
// Summary-cycle storage and preparation live in chat-digest.js.
function chatCommitAutoTrimPlan(cfg,plan){
  var s=plan.session||chatCurrentSession();
  var active=s===chatCurrentSession();
  var clock=chatTimeReminderContext(s,active?chatMessages:s.messages||[],[]);
  s.lastChatActivityAt=clock.lastActivityAt;
  s.timeReminderRoundCount=Math.max(Number(s.timeReminderRoundCount)||0,clock.round-1);
  if(plan.digestPrepared){
    s.dailyDigests=plan.digestPrepared.entries;
    s.digestWork=null;
    s.digestReadyTrims=(s.digestReadyTrims||[]).filter(function(t){return !(plan.digestPrepared.used||[]).includes(t)});
    s.digestRollup=plan.digestPrepared.rollup;
    if(plan.digestPrepared.activePack)s.digestActivePack=plan.digestPrepared.activePack;else chatDigestResetPack(cfg,s);
    s.digestRetryAfter=0;
    chatDailyDigestLastError='';
  }
  s.trimRetryAfter=0;
  var oldTransport=(s.transportMessages||[]).length;
  var trimCommitted=!!plan.trimmed;
  if(trimCommitted){
    var dropSet=new Set(plan.droppedMessages||[]);
    s.messages=(active?chatMessages:s.messages||[]).filter(function(message){return !dropSet.has(message)});
    if(active)chatMessages=s.messages;
    if(plan.canonicalTransport){
      var transportDropSet=new Set(plan.droppedTransportMessages||[]);
      s.transportMessages=chatLimitArray((s.transportMessages||[]).filter(function(message){return !transportDropSet.has(message)}),CHAT_MAX_TRANSPORT_MESSAGES);
    }else{
      s.transportMessages=[];
      s.transportUpdated=0;
    }
  }
  if(trimCommitted&&s.digestTransportEpoch){s.digestTransportEpoch=String(Date.now())+'-'+Math.random().toString(36).slice(2,9);s.digestTransportSourceAt=Date.now();}
  if(plan.cacheBoundary){s.cacheRebuildPending=true;s.transportMessages=chatDigestCompactMemoryHistory(s.transportMessages);}
  chatResetSessionAnchorFromMessages(s);
  s.updated=Date.now();
  chatSaveSessions();
  chatRenderSessions();
  chatRenderTrimState(cfg);
  if(active&&plan.digestPrepared)chatRenderDailyDigest(cfg);
  if(active&&plan.editingMessage)chatEditingIndex=chatMessages.indexOf(plan.editingMessage);
  if(trimCommitted)chatDigestLog('trim_result',{ok:true,session_id:s.id,trigger:plan.trigger,before:plan.before,after:plan.after,dropped:plan.dropped,request_id:plan.digestRequestId});
  return {
    boundary:true,
    cacheBoundary:true,
    digestWaited:plan.digestWaited,
    trigger:String(plan.trigger||''),
    manual:!!plan.manual,
    trimmed:trimCommitted,
    before:plan.before,
    after:trimCommitted?plan.after:plan.before,
    dropped:trimCommitted?plan.dropped:0,
    historyBefore:plan.historyBefore,
    historyAfter:trimCommitted?plan.historyAfter:plan.historyBefore,
    keep:plan.keep,
    transportCleared:trimCommitted&&!plan.canonicalTransport?oldTransport:0,
    forceCacheRebuild:!!(plan.forceCacheRebuild&&trimCommitted),
    canonicalTransport:!!plan.canonicalTransport,
    transportBefore:plan.transportBefore||0,
    transportAfter:trimCommitted?(plan.transportAfter||0):(plan.transportBefore||0),
    localBefore:plan.localBefore||0,
    localAfter:trimCommitted?(plan.localAfter||0):(plan.localBefore||0),
  };
}
var chatTrimFailureTimer=0;
var chatTrimFailureFocus=null;
function chatCloseTrimFailure(){
  clearInterval(chatTrimFailureTimer);chatTrimFailureTimer=0;
  var box=document.getElementById('chat-trim-failure');
  if(box)box.remove();
  if(chatTrimFailureFocus&&chatTrimFailureFocus.isConnected)chatTrimFailureFocus.focus({preventScroll:true});
  chatTrimFailureFocus=null;
}
function chatShowTrimFailure(message,syncOnly){
  var previous=document.getElementById('chat-trim-failure');
  if(!previous)chatTrimFailureFocus=document.activeElement;
  clearInterval(chatTrimFailureTimer);
  if(previous)previous.remove();
  var box=document.createElement('div');
  box.id='chat-trim-failure';box.className='chat-trim-failure';
  box.innerHTML='<section role="alertdialog" aria-modal="true" aria-labelledby="chat-trim-failure-title" aria-describedby="chat-trim-failure-message"><div class="chat-trim-failure-icon" aria-hidden="true">!</div><h2 id="chat-trim-failure-title">'+(syncOnly?'截断同步失败':'截断未完成')+'</h2><p id="chat-trim-failure-message"></p><button type="button">关闭 <span>（5 秒后自动关闭）</span></button></section>';
  box.querySelector('p').textContent=String(message||'请查看调试记录了解原因。');
  var button=box.querySelector('button');button.onclick=chatCloseTrimFailure;
  box.addEventListener('keydown',function(event){
    if(event.key==='Escape'){event.preventDefault();chatCloseTrimFailure()}
    if(event.key==='Tab'){event.preventDefault();button.focus()}
  });
  document.body.appendChild(box);button.focus({preventScroll:true});
  var deadline=Date.now()+5000;
  chatTrimFailureTimer=setInterval(function(){
    var remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    if(!remaining){chatCloseTrimFailure();return}
    button.querySelector('span').textContent='（'+remaining+' 秒后自动关闭）';
  },100);
}
async function chatApplyAutoTrimForPendingBatch(cfg,submittedPending,requestState,opts){
  // Both the idle timer and a new send share this barrier.
  while(chatTrimTransaction)await chatTrimTransaction;
  var activationSession=chatCurrentSession();
  var wakeStateStale=!(opts&&opts.commitPrepared)&&typeof chatWakeStatusStale==='function'&&chatWakeStatusStale(activationSession);
  if(!(opts&&opts.commitPrepared)&&!activationSession.digestManualTrim&&chatDigestCacheExpired(activationSession)&&!wakeStateStale&&typeof chatRefreshPreparedDigest==='function'){
    await chatRefreshPreparedDigest(cfg,activationSession);
    if(activationSession!==chatCurrentSession()||requestState&&requestState.stopped)return {trimmed:false,boundary:false,dropped:0};
  }
  chatDigestFreezePack(cfg,activationSession);
  var manualRequest=activationSession.digestManualTrim;
  var manualSend=(cfg.digestCurrentModel!==true||opts&&opts.commitPrepared)&&manualRequest&&manualRequest.scope===chatDigestActiveScope(cfg)&&submittedPending&&(submittedPending.length||opts&&opts.commitPrepared)&&!(opts&&opts.idleCheck)&&!submittedPending.some(function(m){return m.regenerateRequest});
  var plan=manualSend?chatDigestManualPlan(activationSession,cfg,manualRequest,submittedPending):chatPlanAutoTrimForPendingBatch(cfg,submittedPending,opts);
  // A slow wake-state read must not delay chat or expire a still-warm prefix.
  if(!manualSend&&wakeStateStale){
    return Object.assign({},plan,{boundary:false,cacheBoundary:false,trimmed:false,dropped:0,after:plan.before,forceCacheRebuild:false});
  }
  var stageBoundary=!!((cfg.digestCurrentModel!==true||opts&&opts.commitPrepared)&&chatDigestCanActivate(activationSession,cfg)&&chatDigestStage(activationSession,cfg)&&(opts&&opts.commitPrepared||((submittedPending&&submittedPending.length)||(opts&&opts.idleCheck))&&chatDigestCacheExpired(activationSession)));
  function summaryOnlyPlan(source){return Object.assign({},source,{boundary:true,cacheBoundary:true,trimmed:false,dropped:0,after:source.before,historyAfter:source.before,localAfter:source.localBefore,transportAfter:source.transportBefore,transportDropped:0,localDropped:0,droppedMessages:[],droppedTransportMessages:[],trigger:'digest_sync',forceCacheRebuild:true});}
  if(manualRequest&&!manualSend||manualSend&&(!plan.manualValid||!chatDigestManualPrepared(activationSession,cfg,plan,!!(opts&&opts.commitPrepared)))){
    if(stageBoundary&&chatDigestSettingsReady(activationSession,cfg)){plan=summaryOnlyPlan(plan);manualSend=false;}
    else{
    if(!(opts&&opts.idleCheck)&&submittedPending&&submittedPending.length)chatDigestRecordTrimDecision(activationSession,plan,!manualSend?'manual_scope_mismatch':!plan.manualValid?'manual_source_changed':plan.transportBefore!==plan.localBefore?'history_coverage_mismatch':'summary_not_ready');
    chatScheduleNightlySync(0);chatRenderNightlyStatus(activationSession);
    return Object.assign({},plan,{boundary:false,cacheBoundary:false,trimmed:false,dropped:0,forceCacheRebuild:false});
    }
  }
  if(!plan.boundary&&stageBoundary)plan=summaryOnlyPlan(plan);
  if(!plan.boundary||(requestState&&requestState.stopped)){
    chatRenderTrimState(cfg);
    return Object.assign({},plan,{trimmed:false,dropped:0,after:plan.before});
  }
  plan.session=chatCurrentSession();
  var session=plan.session;
  var release;
  chatTrimTransaction=new Promise(function(resolve){release=resolve});
  try{
    if(plan.trimmed&&cfg.dailyDigestEnabled!==false){
      var readyPlan=manualSend?null:chatDigestAutoPreparedPlan(session,cfg,plan,submittedPending,!!(opts&&opts.commitPrepared));
      var prepared=manualSend?chatDigestManualPrepared(session,cfg,plan,!!(opts&&opts.commitPrepared)):readyPlan&&readyPlan.digestPrepared;
      if(!prepared){
        if(stageBoundary&&chatDigestSettingsReady(session,cfg))plan=summaryOnlyPlan(plan);
        else{
        chatScheduleNightlySync(0);
        chatDailyDigestSetStatus('后台正在准备总结，本轮继续使用原上下文，不等待。');
        chatDigestRecordTrimDecision(session,plan,plan.transportDropped>chatDigestMessageGroups(plan.droppedMessages||[]).length?'history_coverage_mismatch':'summary_not_ready');
        return Object.assign({},plan,{boundary:false,cacheBoundary:false,trimmed:false,dropped:0,after:plan.before,forceCacheRebuild:false});
        }
      }
      if(readyPlan){plan=readyPlan;plan.session=session;}
      plan.digestPrepared=prepared;
      if(plan.trimmed&&!chatArchiveDigestSources(session,plan.droppedMessages||[],plan.digestSourceGroups)){
        chatDailyDigestSetStatus('本机存储空间不足，已保留原对话并跳过截断。聊天可继续。','error');
        chatDigestLog('trim_result',{ok:false,session_id:session.id,trigger:plan.trigger,error:'local_outbox_full',history_preserved:true});
        return Object.assign({},plan,{boundary:false,cacheBoundary:false,trimmed:false,dropped:0,after:plan.before,forceCacheRebuild:false});
      }
      plan.digestWaited='prepared';
      chatDigestLog('digest_result',{ok:true,phase:'queued',session_id:session.id,trigger:plan.trigger,schedule:'后台准备，缓存过期后同步'});
    }
    var activated=false;
    if(plan.digestPrepared||!plan.trimmed&&stageBoundary)activated=chatDigestActivate(session,cfg,true,plan.digestPrepared&&plan.digestPrepared.activePack);
    if(manualSend&&plan.trimmed){delete session.digestManualTrim;session.digestManualCompleted={rounds:plan.dropped,at:Date.now(),mode:opts&&opts.commitPrepared?'immediate':'send'};}
    delete session.digestTrimDecision;
    var result=chatCommitAutoTrimPlan(cfg,plan);
    if(result.trimmed||activated)chatDigestRecordSync(session,cfg,result);
    if(result.trimmed&&requestState){requestState.transportSnapshot={messages:chatLimitArray(session.transportMessages||[],CHAT_MAX_TRANSPORT_MESSAGES),updated:Number(session.transportUpdated)||0};}
    result.sessionId=session.id;
    if(result.syncId&&((opts&&(opts.commitPrepared||opts.idleCheck))||!manualSend&&plan.manual))result.gatewaySynced=await chatSyncTrimmedHistoryToGateway(cfg,result);
    return result;
  }catch(error){
    chatShowTrimFailure('截断操作失败：'+chatFriendlyError(error));
    throw error;
  }finally{
    chatTrimTransaction=null;
    release();
  }
}
async function chatManualTrimNow(){return chatRequestManualDigestTrim();}

// 截断后把裁剪结果同步到网关 session。
// 复用既有的 /ck/clean-history：它本来就是"用面板提供的历史覆盖网关侧 session"的幂等接口，
// 用同一份历史重复调用不会二次破坏，因此不需要为截断另开一个新接口。
// 这里不会发起任何 AI 聊天请求，也不会调用上游模型。
// 同步已经提交的截断或总结操作；思维链过期清理由网关就地处理。
async function chatSyncTrimmedHistoryToGateway(cfg,result){
  cfg=cfg||chatLoadConfig();
  if(!result||!result.trimmed&&!result.syncId&&!result.thinkingClean)return false;
  var session=result.sessionId?chatDailyDigestFindSession(result.sessionId):chatCurrentSession();
  var panelKey=cfg.panelKey||'';
  if(!session||!panelKey)return false;
  var targetSessionId=session.id;
  var syncRecord=result.syncId&&chatDigestPendingSync(session,cfg);
  if(syncRecord&&syncRecord.id===result.syncId){syncRecord.lastAttemptAt=Date.now();chatSaveSessions({sessionIds:[session.id]});}
  var controller=new AbortController();
  var timer;
  var timeout=new Promise(function(resolve,reject){timer=setTimeout(function(){controller.abort();reject(new Error('网关同步等待超时；本地历史已保留'))},15000)});
  try{
    var resp=await Promise.race([timeout,fetch(chatCleanEndpoint(cfg),{
      method:'POST',signal:controller.signal,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        key:panelKey,
        session_id:targetSessionId,
        execution_backend:(window.CKBackendRoute&&CKBackendRoute.current.mode==='vps')?(CKBackendRoute.current.execution||'direct_api'):'direct_api',
        trim_sync_only:true,
        digest_sync_id:result.syncId||'',
        server_trim_id:session.digestServerTrim&&session.digestServerTrim.scope===chatNightlyScope(cfg)?session.digestServerTrim.id:'',
        strip_native_thinking:result.thinkingClean===true,
        thinking_cleanup_only:result.thinkingClean===true,
        model:cfg.model,
        api_base:cfg.apiBase,
        upstream_key:cfg.upstreamKey,
        recall:cfg.recall!==false,
        recall_mode:chatNormalizeRecallMode(cfg.recallMode),
        fact_recall_mode:chatNormalizeFactRecallMode(cfg.factRecallMode),
        RECALL_MODE:chatNormalizeFactRecallMode(cfg.factRecallMode),
        recall_recent_rounds:chatNormalizeRecallRecentRounds(cfg.recallRecentRounds),
        transport_updated_at:session.transportUpdated||0,
        transport_messages:chatLimitArray(session.transportMessages||[],CHAT_MAX_TRANSPORT_MESSAGES),
        window_messages:(session.transportMessages||[]).length?undefined:chatWindowContextMessages(session.messages),
        // 轮询开启时聊天用的是固定 session scope，这里必须同样标注，
        // 否则会清到另一个 scope，聊天侧历史根本不会被更新。
        chat_polling_enabled:chatPollingEnabledForConfig(cfg),
        trim_trigger:String(result.trigger||'')
      })
    })]);
    if(!resp.ok)throw new Error('HTTP '+resp.status);
    var data=await Promise.race([timeout,resp.json()]);
    if(data.ok!==true)throw new Error(data.error||'网关未确认同步');
    if(result.thinkingClean&&data.synchronized!==true)return false;
    if(result.syncId){
      if(data.digest_sync_id!==result.syncId)throw new Error('网关尚未确认本次同步，请刷新后重试');
      chatDigestConfirmSync(session,cfg,result.syncId);
    }
    chatDebug('trim_gateway_sync',{ok:true,trigger:String(result.trigger||''),dropped:Number(result.dropped||0)});
    return true;
  }catch(error){
    // 同步失败不回滚本地截断：本地已经是权威历史，下一次发送仍会把完整历史带给网关。
    chatDebug('trim_gateway_sync',{ok:false,error:String((error&&error.message)||error).slice(0,200)});
    if(!result.thinkingClean&&!result.automatic)chatShowTrimFailure('本机已保存，但网关尚未同步。可重试同步，或在下一次发送时自动同步。'+chatFriendlyError(error),true);
    return false;
  }finally{clearTimeout(timer)}
}
var chatIdleTrimBusy=false;
var chatIdleTrimLastCheckAt=0;
// 1 小时边界与轮数上限自动截断的"页面在线"路径：到点就地执行本地完整轮次裁剪并同步网关，
// 全程不发起 AI 聊天请求。页面关闭、休眠或断网时，由发送前既有的边界检查兜底补执行。
async function chatMaybeAutoTrimAtIdleBoundary(opts){
  if(chatWakeStatusStale(chatCurrentSession()))return;
  opts=opts||{};
  if(chatIdleTrimBusy||chatSending||chatTrimBusy)return;
  if(!chatSessionsReady)return;
  if(chatEditingIndex>=0)return;
  var now=Date.now();
  if(opts.forceCheck!==true&&now-chatIdleTrimLastCheckAt<30000)return;
  chatIdleTrimLastCheckAt=now;
  var cfg=chatLoadConfig();
  var trim=chatAutoTrimConfigFrom(cfg);
  if(!trim.enabled&&!trim.roundLimitEnabled)return;
  var session=chatCurrentSession();
  if(!session)return;
  // 已经标记待重建，说明上一次边界处理过了，交给下一次真实发送即可。
  if(Number(session.trimRetryAfter||0)>now)return;
  if(chatPendingMessages().length)return;
  var reference=chatCacheActivityReference(session,chatLastMessageTs());
  var count=chatCurrentConversationRoundCount();
  if(count<=0)return;
  var cacheAgeDue=!!(trim.enabled&&reference.timestamp&&now-reference.timestamp>=chatDigestCacheTtl(cfg));
  var roundLimitDue=!!(trim.roundLimitEnabled&&count>=trim.roundLimit);
  if(!cacheAgeDue&&!roundLimitDue)return;
  chatIdleTrimBusy=true;
  try{
    var result=await chatApplyAutoTrimForPendingBatch(cfg,[],null,{trigger:roundLimitDue?'round_limit':'idle_1h',idleCheck:true});
    if(result&&result.cacheBoundary){
      chatSaveLocalMessages();
      chatRenderMessages({respectUserScroll:true});
      chatRenderTrimState(cfg);
      if(result.trimmed){
          var quietPrefix=(
          chatEffectiveCacheStrategy(cfg)==='prefix_24h'
          && chatAutoTrimConfigFrom(cfg).prefixSilent
        );
        if(!quietPrefix)toast(
          result.trigger==='round_limit'
            ?'已达到 '+trim.roundLimit+' 轮上限：已保留最近 '+result.historyAfter+' 个完整真实轮次'
            :'已到 1h 缓存边界：已保留最近 '+result.historyAfter+' 个完整真实轮次',
          5000
        );
      }
    }
  }catch(error){
    chatDebug('auto_trim_idle_error',{error:String((error&&error.message)||error).slice(0,200)});
  }finally{
    chatIdleTrimBusy=false;
  }
}
/* ---- 自动清理召回与图片（2026-08-24 用户要求）---- */
// 和自动截断刻意分开：截断丢轮次、这个只摘掉历史里的图片和召回块，轮次留着。
// 默认按缓存过期触发；旧版按轮数配置仍保留兼容，避免升级后改变已有用户的选择。
var chatAutoCleanBusy=false;
function chatWakeStatusStale(session){
  if(session&&session.wakeEnabled&&Date.now()-Number(session.wakeSyncAt||0)>15000){
    if(session===chatCurrentSession()&&typeof chatWakeRefresh==='function')chatWakeRefresh();
    return true;
  }
  return false;
}
function chatExpireNativeThinking(session,now){
  now=Number(now)||Date.now();
  if(session.wakeEnabled&&now-Number(session.wakeSyncAt||0)>15000){
    if(session===chatCurrentSession()&&typeof chatWakeRefresh==='function')chatWakeRefresh();
    return false;
  }
  var rows=session===chatCurrentSession()?chatMessages:session.messages||[];
  if(rows.some(function(m){return m.inFlight})||session.replyDraft&&['running','finalizing'].includes(session.replyDraft.state))return false;
  var fallback=rows.reduce(function(n,m){return m.role==='user'||m.role==='assistant'?Math.max(n,Number(m.ts)||0):n},0);
  var ref=chatCacheActivityReference(session,fallback).timestamp;
  if(!ref||now-ref<3600000)return false;
  var changed=false;
  function clearVisible(m){
    if(!m||typeof m!=='object')return;
    if(m.thinking){delete m.thinking;delete m.thinkingDurationMs;changed=true;}
    ['replyVariants','replyVariantsCarry','messages'].forEach(function(key){if(Array.isArray(m[key]))m[key].forEach(clearVisible)});
  }
  rows.forEach(clearVisible);
  session.transportMessages=(session.transportMessages||[]).map(function(m){
    if(!Array.isArray(m.content))return m;
    var kept=m.content.filter(function(b){return !b||!['thinking','redacted_thinking'].includes(b.type)});
    if(kept.length===m.content.length)return m;
    changed=true;return Object.assign({},m,{content:kept});
  }).filter(function(m){return !Array.isArray(m.content)||m.content.length});
  if(session.replyDraft&&session.replyDraft.assistant_thinking){session.replyDraft.assistant_thinking='';changed=true;}
  if(!changed)return false;
  session.messages=rows;session.nativeThinkingCleanedAt=now;session.nativeThinkingSyncPending=now;
  session.cacheRebuildPending=true;session.updated=now;
  chatSaveSessions({sessionIds:[session.id]});return true;
}
var chatNativeExpirySyncBusy=false;
async function chatMaybeExpireNativeThinking(){
  if(!chatSessionsReady||chatTrimTransaction)return;
  var current=chatCurrentSession(),changed=false;
  chatSessions.forEach(function(s){if(s===current&&chatSending)return;if(chatExpireNativeThinking(s)&&s===current)changed=true});
  if(changed)chatRenderMessages({respectUserScroll:true,preservePosition:true});
  if(!chatSending&&!chatNativeExpirySyncBusy&&current.nativeThinkingSyncPending){
    var cfg=chatLoadConfig(),pending=current.nativeThinkingSyncPending;
    if(cfg.panelKey){
      chatNativeExpirySyncBusy=true;
      try{if(await chatSyncTrimmedHistoryToGateway(cfg,{sessionId:current.id,thinkingClean:true,trigger:'native_thinking_1h'})&&current.nativeThinkingSyncPending===pending){current.nativeThinkingSyncPending=0;chatSaveSessions({sessionIds:[current.id]});}}
      finally{chatNativeExpirySyncBusy=false;}
    }
  }
  var node=document.getElementById('chat-native-thinking-clean-state');
  if(node)node.textContent=current.nativeThinkingCleanedAt?'最近清理：'+chatFullTimeLabel(current.nativeThinkingCleanedAt)+(current.nativeThinkingSyncPending?' · 本机已清理，网关等待同步':''):'规则已开启，缓存满 1h 后自动清理。';
}
var chatAutoCleanLastCheckAt=0;
function chatAutoCleanSessionById(sessionId){
  sessionId=String(sessionId||'');
  if(!sessionId)return chatCurrentSession();
  for(var i=0;i<chatSessions.length;i++){
    if(String(chatSessions[i]&&chatSessions[i].id||'')===sessionId)return chatSessions[i];
  }
  return chatCurrentSession();
}
function chatAutoCleanLastRound(session){
  return Number((session||{}).autoCleanLastRound||0)||0;
}
function chatAutoCleanLastCacheActivityAt(session){
  return Number((session||{}).autoCleanLastCacheActivityAt||0)||0;
}
function chatAutoCleanCacheReference(session){
  session=session||chatCurrentSession();
  var messages=(session&&Array.isArray(session.messages))?session.messages:chatMessages;
  var fallback=0;
  for(var i=(messages||[]).length-1;i>=0;i--){
    var message=messages[i];
    if(message&&(message.role==='user'||message.role==='assistant')&&chatMessageHasContent(message)){
      fallback=Number(message.ts||0)||0;
      if(fallback)break;
    }
  }
  var reference=chatCacheActivityReference(session,fallback);
  if(fallback>Number(reference.timestamp||0))return {timestamp:fallback,source:'last_message'};
  return reference;
}
// 清完（手动也算）把基线对齐到当前轮：否则刚手动清过，下一次检查还会立刻自动再清一遍。
function chatAutoCleanMarkDone(sessionId,round,cacheActivityAt){
  var session=chatAutoCleanSessionById(sessionId);
  if(!session)return 0;
  var count=Number(round);
  if(!isFinite(count)||count<=0)count=chatCurrentConversationRoundCount();
  session.autoCleanLastRound=Math.max(0,Math.floor(count)||0);
  var activityAt=Number(cacheActivityAt);
  if(!isFinite(activityAt)||activityAt<=0){
    activityAt=chatAutoCleanCacheReference(session).timestamp||Date.now();
  }
  session.autoCleanLastCacheActivityAt=Math.max(0,activityAt);
  session.updated=Date.now();
  chatSaveSessions();
  return session.autoCleanLastRound;
}
function chatAutoCleanModeLabel(mode){
  mode=chatNormalizeAutoCleanConfig({mode:mode}).mode;
  if(mode==='cache_5m')return '缓存过期 5min';
  if(mode==='cache_1h')return '缓存过期 1h';
  return '按轮数';
}
function chatRenderAutoCleanControls(clean){
  clean=clean||chatAutoCleanConfigFrom(chatLoadConfig());
  var row=document.getElementById('chat-auto-clean-rounds-row');
  if(row)row.hidden=clean.mode!=='rounds';
}
function chatRenderAutoCleanState(cfg){
  var el=document.getElementById('chat-auto-clean-state');
  if(!el)return;
  cfg=cfg||chatLoadConfig();
  var clean=chatAutoCleanConfigFrom(cfg);
  chatRenderAutoCleanControls(clean);
  var session=chatCurrentSession();
  var count=chatCurrentConversationRoundCount();
  var last=chatAutoCleanLastRound(session);
  if(last>count)last=0;
  if(!clean.enabled){
    el.textContent='图片与召回自动清理已关闭。当前 '+count+' 轮。原生思维链仍会在 1h 缓存过期后清理。';
    return;
  }
  if(clean.mode==='cache_5m'||clean.mode==='cache_1h'){
    var ttl=clean.mode==='cache_5m'?5*60*1000:60*60*1000;
    var activity=chatAutoCleanCacheReference(session);
    var lastClean=chatAutoCleanLastCacheActivityAt(session);
    var age=activity.timestamp?Math.max(0,Date.now()-activity.timestamp):0;
    var waiting=lastClean>=activity.timestamp&&lastClean>0;
    var remain=activity.timestamp&&!waiting?Math.max(0,ttl-age):0;
    el.textContent='已开启：'+chatAutoCleanModeLabel(clean.mode)+'后清理召回与图片。'+
      (waiting?'本轮缓存已清理，等下一次缓存活动。':'当前'+(activity.timestamp?'还差约 '+Math.ceil(remain/60000)+' 分钟':'等待缓存活动'));
    return;
  }
  var remain=Math.max(0,clean.rounds-(count-last));
  el.textContent='已开启：每 '+clean.rounds+' 轮清一次。当前 '+count+' 轮，上次清理在第 '+last+
    ' 轮，还差 '+remain+' 轮（下一次在第 '+(last+clean.rounds)+' 轮）。';
}
function chatSaveAutoCleanSetting(auto){
  var cfg=chatSaveConfig(true);
  var clean=chatAutoCleanConfigFrom(cfg);
  chatRenderAutoCleanState(cfg);
  if(!auto){
    toast(clean.enabled?('已保存：'+chatAutoCleanModeLabel(clean.mode)+'后自动清理召回与图片'):'已保存：自动清理已关闭');
  }
  return cfg;
}
// 页面在线时的执行路径，挂在既有的 15 秒定时器和"回复落定"那一下上，不新开定时器。
async function chatMaybeAutoClean(opts){
  if(chatWakeStatusStale(chatCurrentSession()))return;
  opts=opts||{};
  if(chatAutoCleanBusy||chatSending||chatIdleTrimBusy||chatTrimBusy)return;
  if(currentPanelTab!=='chat')return;
  if(chatEditingIndex>=0)return;
  var now=Date.now();
  if(opts.forceCheck!==true&&now-chatAutoCleanLastCheckAt<30000)return;
  chatAutoCleanLastCheckAt=now;
  var cfg=chatLoadConfig();
  var clean=chatAutoCleanConfigFrom(cfg);
  if(!clean.enabled)return;
  if(!String(cfg.panelKey||'').trim())return;
  var session=chatCurrentSession();
  if(!session)return;
  if(chatPendingMessages().length)return;
  var count=chatCurrentConversationRoundCount();
  if(count<=0)return;
  var last=chatAutoCleanLastRound(session);
  var cacheReferenceTimestamp=0;
  if(clean.mode==='rounds'){
    // 截断会把轮数拉回去，基线比当前轮还大时必须跟着回退，否则清理被永远推迟。
    if(last>count)last=0;
    if(count-last<clean.rounds)return;
  }else{
    var cacheReference=chatAutoCleanCacheReference(session);
    cacheReferenceTimestamp=Number(cacheReference.timestamp||0)||0;
    if(!cacheReferenceTimestamp)return;
    var cacheTtlMs=clean.mode==='cache_5m'?5*60*1000:60*60*1000;
    var lastCacheActivity=chatAutoCleanLastCacheActivityAt(session);
    if(lastCacheActivity>=cacheReferenceTimestamp&&lastCacheActivity>0)return;
    if(Date.now()-cacheReferenceTimestamp<cacheTtlMs)return;
  }
  chatAutoCleanBusy=true;
  try{
    var result=await chatCleanHistoryCore(cfg);
    if(!result||!result.ok){
      chatDebug('auto_clean',{ok:false,mode:clean.mode,rounds:count,every:clean.rounds,
        error:String((result&&result.error)||'unknown').slice(0,200)});
      return;
    }
    chatAutoCleanMarkDone(result.sessionId,count,cacheReferenceTimestamp);
    chatRenderAutoCleanState(cfg);
    chatDebug('auto_clean',{ok:true,mode:clean.mode,rounds:count,every:clean.rounds,
      images:result.images,recalls:result.recalls});
    // 必须出声：图片会当场从消息里消失，静默处理会让人以为面板出错了。
    toast((clean.mode==='rounds'?'已到 '+count+' 轮':'缓存已过期')+'：自动清理了 '+result.images+' 张图片 / '+result.recalls+' 条召回',4000);
  }catch(error){
    chatDebug('auto_clean',{ok:false,mode:clean.mode,rounds:count,every:clean.rounds,
      error:String((error&&error.message)||error).slice(0,200)});
  }finally{
    chatAutoCleanBusy=false;
  }
}
function chatWindowContextMessages(messages){
  return (messages||chatMessages||[]).filter(function(m){
    if(!m||typeof m!=='object')return false;
    if(m.role!=='user'&&m.role!=='assistant')return false;
    if(m.role==='assistant'&&m.stopped===true)return false;
    return chatMessageHasContent(m);
  }).map(function(m){
    var item={
      role:m.role,
      text:String(m.text||''),
      ts:m.ts||0
    };
    if(m.role==='user'&&/^(?:[0-9]{4}-[0-9]{2}-[0-9]{2} )?(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(String(m.minimalTime||'')))item.minimalTime=m.minimalTime;
    var content=chatMessageContentParts(m);
    if(m.role==='assistant'&&String(m.thinking||'').trim()){
      content.unshift({type:'thinking',thinking:String(m.thinking||'')});
    }
    if(content.length)item.content=content;
    return item;
  });
}
function chatPendingMessages(){
  return chatMessages.filter(function(m){return m&&m.role==='pending_user'&&chatMessageHasContent(m)});
}
function chatPendingMessageId(){
  chatPendingMessageSeq=(chatPendingMessageSeq+1)%1000000;
  return 'pending-'+Date.now().toString(36)+'-'+chatPendingMessageSeq.toString(36)+'-'+Math.random().toString(36).slice(2,8);
}
function chatConversationTurnId(){
  return 'turn-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
}
function chatEnsurePendingMessageId(message){
  if(!message||typeof message!=='object')return '';
  if(!message.pendingId)message.pendingId=chatPendingMessageId();
  return String(message.pendingId);
}
function chatPendingMessageSignature(message){
  var imageIds=chatMessageImages(message).map(function(img){return String(img.id||chatImageFingerprint(img.dataUrl)||'')});
  return [Number(message&&message.ts)||0,String((message&&message.text)||''),imageIds.join(',')].join('|');
}
function chatPreparePendingBatch(messages){
  return (messages||[]).map(function(message){
    return {id:chatEnsurePendingMessageId(message),signature:chatPendingMessageSignature(message)};
  });
}
function chatResolvePendingBatch(batch){
  var pool=chatPendingMessages(),used=new Set(),resolved=[];
  (batch||[]).forEach(function(item){
    var found=pool.find(function(message){
      if(used.has(message))return false;
      if(item.id&&String(message.pendingId||'')===item.id)return true;
      return chatPendingMessageSignature(message)===item.signature;
    });
    if(found){used.add(found);resolved.push(found)}
  });
  return resolved;
}
function chatInsertMessagesBeforePending(messages){
  messages=Array.isArray(messages)?messages.filter(Boolean):[];
  if(!messages.length)return chatMessages.length;
  var insertIndex=chatMessages.findIndex(function(message){return message&&message.role==='pending_user'});
  if(insertIndex<0)insertIndex=chatMessages.length;
  if(chatEditingIndex>=insertIndex)chatEditingIndex+=messages.length;
  chatMessages.splice.apply(chatMessages,[insertIndex,0].concat(messages));
  return insertIndex;
}
function chatFailedUserMessages(){
  return chatMessages.filter(function(m){return m&&m.role==='user'&&m.sendFailed===true&&chatMessageHasContent(m)});
}
function chatQueueFailedUserMessagesForRetry(){
  var failed=chatFailedUserMessages();
  failed.forEach(function(m){m.role='pending_user';delete m.turnId;delete m.inFlightTurnId;});
  return failed;
}
// ── 断线补收：中途退出 CK 也不能丢回复 ───────────────────────────────────────
// 手机上退回桌面时页面会被系统冻结甚至直接杀掉，fetch 的 socket 跟着断，
// catch/finally 一行都跑不到：既不会标 sendFailed，也不会写任何本地状态。
// 于是回来时看到的是"消息已经变成 user、没有回复、发送键是正常的绿色"，
// 点发送却什么都不发生——因为待发队列和失败队列都是空的（chatSendMessage 那个
// if 的每一项都为假，直接落到函数尾部）。
// 解法：发出去的那一刻就把 in_flight 标记同步落盘，回来时先去网关补收，
// 补不到再标成发送失败，让既有的「发送失败 · 点击重试」按钮亮起来。
function chatClearInFlightMarks(indexes){
  var list=Array.isArray(indexes)?indexes:[];
  var touched=false;
  list.forEach(function(idx){
    var m=chatMessages[idx];
    if(!m||m.inFlight===undefined)return;
    delete m.inFlight;
    delete m.inFlightAt;
    delete m.inFlightTurnId;
    touched=true;
  });
  return touched;
}
function chatInterruptedInFlightMessages(){
  return chatMessages.filter(function(m,i){
    if(!m||m.role!=='user'||m.inFlight!==true)return false;
    if(!chatMessageHasContent(m))return false;
    // 后面已经跟着回复了就不算被打断（极少见：标记没清干净）
    var next=chatMessages[i+1];
    return !(next&&next.role==='assistant'&&(!m.inFlightTurnId||!next.turnId||next.turnId===m.inFlightTurnId));
  });
}
function chatHasPreviousDelivery(){
  return chatInterruptedInFlightMessages().length>0||chatMessages.some(function(message){
    return message&&message.deliveryPendingTurnId&&chatMessageHasContent(message);
  });
}
async function chatRecoverBeforeSending(){
  if(chatSending||chatRecoverInFlightBusy)return false;
  chatMessages.forEach(function(message){
    if(!message||!message.deliveryPendingTurnId||!chatMessageHasContent(message))return;
    message.role='user';
    message.inFlight=true;
    message.inFlightAt=Number(message.inFlightAt||message.ts)||Date.now();
    message.inFlightTurnId=String(message.deliveryPendingTurnId);
    delete message.deliveryPendingTurnId;
    delete message.sendFailed;
    delete message.sendFailureCode;
    delete message.failedAt;
  });
  chatSaveLocalMessages();
  var result=await chatRecoverInterruptedTurns({silent:false});
  if(chatHasPreviousDelivery())return false;
  return result.checked===true&&!result.recovered;
}
function chatMarkInterruptedAsFailed(list){
  var changed=false;
  (list||[]).forEach(function(m){
    if(!m)return;
    delete m.inFlight;
    delete m.inFlightAt;
    delete m.inFlightTurnId;
    m.sendFailed=true;
    m.failedAt=Date.now();
    changed=true;
  });
  return changed;
}
async function chatRecoverInterruptedTurns(opts){
  opts=opts||{};
  if(chatSending||chatRecoverInFlightBusy)return {checked:false};
  var interrupted=chatInterruptedInFlightMessages();
  if(!interrupted.length){chatRenderReplyDraft();return {checked:false};}
  chatRecoverInFlightBusy=true;
  var cfg=chatLoadConfig(),session=chatCurrentSession(),turnId=String(interrupted[interrupted.length-1].inFlightTurnId||''),reply=null;
  var recoveryKey=chatActiveSessionId+':'+turnId;
  if(!opts.silent||!(chatRecoveryProgress&&chatRecoveryProgress[recoveryKey]&&chatRecoveryProgress[recoveryKey].hasPhase)){
    chatSetStatus('正在检查回复状态…');
  }
  // /ck/chat/last uses turn_id= to recover this exact request, never resend it.
  try{
    var networkError=false;
    try{reply=await chatReadDelivery(cfg,turnId)}catch(e){networkError=true;}
    if(session!==chatCurrentSession()||cfg.sessionId!==chatActiveSessionId)return {checked:false};
    var matching=interrupted.filter(function(m){return String(m.inFlightTurnId||'')===turnId});
    if(!matching.length||!matching.some(function(m){return m.inFlight&&String(m.inFlightTurnId||'')===turnId}))return {checked:false};
    if(reply&&reply.turn_id&&reply.turn_id!==turnId)reply=null;
    if(reply&&reply.found&&(!turnId||reply.turn_matched===true)){
      chatSetStatus('小克已回复，正在同步到页面…');
      if(turnId)chatDigestConfirmSync(session,cfg,null,turnId);
      if(reply.usage)chatCaptureCacheLifecycle(reply.usage,session,Number(reply.created_at)*1000||Date.now());
      session.cacheRebuildPending=false;session.nativeThinkingSyncPending=0;
      if(Array.isArray(reply.transport_messages)){
        session.transportMessages=chatLimitArray(reply.transport_messages,CHAT_MAX_TRANSPORT_MESSAGES);session.transportUpdated=Date.now();
      }
      if(!chatMessages.some(function(m){return m.role==='assistant'&&m.turnId===turnId})){
        await chatAppendAssistantReplies(String(reply.assistant_text||''),null,reply.tools||[],{
          splitAssistantReplies:cfg.splitAssistantReplies,alreadyShownCount:9999,
          userSentTs:Number(matching[0]&&matching[0].ts)||0,usage:reply.usage||null,turnId:turnId,
          thinking:String(reply.assistant_thinking||''),renderCompletedTs:Date.now()});
      }
      chatClearInFlightMarks(matching.map(function(m){return chatMessages.indexOf(m)}));
      matching.forEach(function(m){delete m.sendFailed;delete m.sendFailureCode;delete m.failedAt});
      var queuedIds=session.replyDraft&&session.replyDraft.turn_id===turnId?session.replyDraft.queuedPendingIds:null;
      session.replyDraft=null;chatExpireNativeThinking(session);chatSaveLocalMessages();chatRenderMessages({respectUserScroll:true});
      if(chatRecoveryProgress)delete chatRecoveryProgress[recoveryKey];
      chatSetStatus('已补收完整回复');
      chatRefreshSubscriptionStatusSoon();
      if(Array.isArray(queuedIds)&&queuedIds.length)setTimeout(function(){
        if(session===chatCurrentSession()&&cfg.sessionId===chatActiveSessionId)chatSendQueuedResponse({finished:true,queuedPendingIds:queuedIds});
      },0);
      return {checked:true,recovered:1};
    }
    if(reply&&(reply.assistant_text||reply.assistant_thinking))chatKeepReplyDraft(session,reply);
    var age=Date.now()-Number(matching[0]&&(matching[0].inFlightAt||matching[0].ts)||Date.now());
    var terminal=reply&&['error','interrupted'].includes(reply.state);
    // Missing once can mean the upload or model is still running. Keep the marker.
    if(!terminal&&(networkError||reply&&reply.pending||age<900000)){
      var phaseStartMs=reply&&reply.phase==='waiting_background'&&reply.background_wait&&typeof reply.background_wait.started_at==='number'
        ?reply.background_wait.started_at*1000
        :(reply&&typeof reply.phase_started_at==='number'?reply.phase_started_at*1000:undefined);
      chatSetStatus(chatRecoveryStatus(reply,turnId,networkError),phaseStartMs);
      if(chatRecoveryProgress&&chatRecoveryProgress[recoveryKey])chatRecoveryProgress[recoveryKey].hasPhase=true;
      if(reply&&reply.background_wait_done)chatRefreshSubscriptionStatusSoon();
      chatScheduleRecovery(reply?2500:5000);
    }else{
      if(chatRecoveryProgress)delete chatRecoveryProgress[recoveryKey];
      chatMarkInterruptedAsFailed(matching);
      if(session.replyDraft)session.replyDraft.state='error';
      chatSaveLocalMessages();chatSetStatus('本次未完成，已保留收到的内容，可重试');
      var failure=chatMarkSubscriptionFailure(matching,reply||{},cfg);
      if(failure){chatSaveLocalMessages();chatSetStatus(failure.status)}
      else if(reply&&reply.error&&opts.silent!==true)toast(chatFriendlyError(new Error(reply.error)),5000);
    }
    chatRenderMessages({respectUserScroll:true});
    return {checked:true,recovered:0};
  }catch(error){
    if(session===chatCurrentSession()&&cfg.sessionId===chatActiveSessionId){
      chatSetStatus('补收连接重试');chatScheduleRecovery(5000);
    }
    return {checked:true,recovered:0};
  }finally{chatRecoverInFlightBusy=false;}
}

function chatRenderPendingBar(){
  var bar=document.getElementById('chat-pending-bar');
  if(!bar)return;
  bar.classList.remove('show');
  bar.innerHTML='';
}
function chatStageUserMessage(text,images){
  text=String(text||'').trim();
  images=chatNormalizeImageList(images);
  if(!text&&!images.length)return;
  var msg={role:'pending_user',text:text,images:images,ts:Date.now(),pendingId:chatPendingMessageId()};
  chatMessages.push(msg);
  chatMarkMessageFresh(msg);
  chatSaveLocalMessages();
  chatRenderMessages({smooth:true});
  chatRenderPendingBar();
  chatSetStatus(chatSending?'正在请求网关...':'');
}
function chatClearPendingMessages(){
  chatMessages=chatMessages.filter(function(m){return !(m&&m.role==='pending_user')});
  chatSaveLocalMessages();
  chatRenderMessages();
  chatRenderPendingBar();
}
async function chatAwaitPreparation(promise,request,label){
  var timer;
  if(request&&request===chatActiveRequest)chatStreamProgressSet(label);
  try{return await Promise.race([promise,new Promise(function(resolve,reject){timer=setTimeout(function(){reject(new Error(label+'超时，请重试'))},30000)})]);}
  finally{clearTimeout(timer)}
}
function chatCanDeleteUnsent(message){
  return !!(message&&!message.inFlight&&(message.role==='pending_user'||(message.role==='user'&&message.sendFailed===true))&&!(chatActiveRequest&&chatActiveRequest.pendingMessages.indexOf(message)>=0));
}
function chatDeletePendingMessage(index){
  var message=chatMessages[index];
  if(!chatCanDeleteUnsent(message))return false;
  var failed=message.sendFailed===true;
  if(chatEditingIndex===index)chatCancelEdit();
  chatMessages.splice(index,1);
  if(chatEditingIndex>index)chatEditingIndex--;
  chatSaveLocalMessages();
  chatRenderMessages({respectUserScroll:true});
  chatRenderPendingBar();
  if(chatActiveRequest&&chatActiveRequest.userMessageIndexes){
    var indexes=chatActiveRequest.userMessageIndexes;for(var j=0;j<indexes.length;j++)if(indexes[j]>index)indexes[j]--;
  }
  toast(failed?'已删除失败消息':'已删除暂存消息');
  return true;
}
function chatPendingGestureReset(){
  var gesture=chatPendingGesture;
  if(gesture.pressTimer){clearTimeout(gesture.pressTimer);gesture.pressTimer=0;}
  if(gesture.row)gesture.row.classList.remove('pending-swipe-active','pending-long-press');
  chatPendingGesture={row:null,message:null,startX:0,startY:0,dx:0,pointerId:null,pressTimer:0,moved:false,longPressed:false};
}
function chatPendingGestureStart(e){
  if(!e||!e.target||!e.target.closest)return;
  // Row swipe/delete must not capture clicks intended for retry or status.
  if(e.target.closest('button,a,input,textarea,select,[role="button"]'))return;
  var row=e.target.closest('.chat-msg-row.pending,.chat-msg-row.send-failed');
  if(!row)return;
  var index=parseInt(row.getAttribute('data-chat-index'),10);
  var message=chatMessages[index];
  if(!chatCanDeleteUnsent(message))return;
  var point=e.touches&&e.touches[0]||e;
  chatPendingGestureReset();
  chatPendingGesture.row=row;
  chatPendingGesture.message=message;
  chatPendingGesture.startX=Number(point.clientX)||0;
  chatPendingGesture.startY=Number(point.clientY)||0;
  chatPendingGesture.pointerId=e.pointerId===undefined?null:e.pointerId;
  if(chatPendingGesture.pointerId!==null&&row.setPointerCapture){
    try{row.setPointerCapture(chatPendingGesture.pointerId)}catch(err){}
  }
  chatPendingGesture.pressTimer=setTimeout(function(){
    if(!chatPendingGesture.row||chatPendingGesture.moved)return;
    chatPendingGesture.longPressed=true;
    chatPendingGesture.row.classList.add('pending-long-press');
    chatPendingSuppressClickUntil=Date.now()+500;
    chatDeletePendingMessage(chatMessages.indexOf(message));
  },520);
}
function chatPendingGestureMove(e){
  var gesture=chatPendingGesture;
  if(!gesture.row)return;
  if(gesture.pointerId!==null&&e.pointerId!==undefined&&e.pointerId!==gesture.pointerId)return;
  var point=e.touches&&e.touches[0]||e;
  var dx=(Number(point.clientX)||0)-gesture.startX;
  var dy=(Number(point.clientY)||0)-gesture.startY;
  if(Math.abs(dx)>8||Math.abs(dy)>8){
    gesture.moved=true;
    if(gesture.pressTimer){clearTimeout(gesture.pressTimer);gesture.pressTimer=0;}
  }
  if(Math.abs(dx)>Math.abs(dy)&&dx<0){
    gesture.dx=Math.max(-88,dx);
    gesture.row.style.setProperty('--pending-swipe-x',gesture.dx+'px');
    gesture.row.classList.add('pending-swipe-active');
    if(e.cancelable)e.preventDefault();
  }
}
function chatPendingGestureEnd(e){
  var gesture=chatPendingGesture;
  if(!gesture.row)return;
  if(gesture.pointerId!==null&&e&&e.pointerId!==undefined&&e.pointerId!==gesture.pointerId)return;
  var row=gesture.row,message=gesture.message,dx=gesture.dx,longPressed=gesture.longPressed,moved=gesture.moved;
  var index=chatMessages.indexOf(message);
  chatPendingGestureReset();
  if(index<0)return;
  if(dx<=-62){
    chatPendingSuppressClickUntil=Date.now()+500;
    chatDeletePendingMessage(index);
  }else if(longPressed){
    chatPendingSuppressClickUntil=Date.now()+500;
  }else if(row){
    row.style.removeProperty('--pending-swipe-x');
    if(moved)chatPendingSuppressClickUntil=Date.now()+250;
  }
}
function chatPendingGestureCancel(){
  if(chatPendingGesture.row)chatPendingGesture.row.style.removeProperty('--pending-swipe-x');
  chatPendingGestureReset();
}
function chatAttachPendingGestures(){
  var box=chatMessagesBox();
  if(!box||box.__ckPendingGesturesAttached)return;
  box.__ckPendingGesturesAttached=true;
  if(window.PointerEvent){
    box.addEventListener('pointerdown',chatPendingGestureStart,{passive:true});
    box.addEventListener('pointermove',chatPendingGestureMove,{passive:false});
    box.addEventListener('pointerup',chatPendingGestureEnd,{passive:true});
    box.addEventListener('pointercancel',chatPendingGestureCancel,{passive:true});
  }else{
    box.addEventListener('touchstart',chatPendingGestureStart,{passive:true});
    box.addEventListener('touchmove',chatPendingGestureMove,{passive:false});
    box.addEventListener('touchend',chatPendingGestureEnd,{passive:true});
    box.addEventListener('touchcancel',chatPendingGestureCancel,{passive:true});
  }
}
function chatRefocusChatInput(){
  var input=document.getElementById('chat-input');
  if(!input)return;
  try{input.focus({preventScroll:true})}catch(e){input.focus()}
}
function chatVisualKeyboardOpen(){
  var vv=window.visualViewport;
  if(!vv||!window.innerHeight)return false;
  return (window.innerHeight-vv.height)>90;
}
function chatMaybeRecoverInputFocus(){
  var input=document.getElementById('chat-input');
  if(!input||document.activeElement===input)return;
  if(currentPanelTab!=='chat'||chatSending||chatEditingIndex>=0)return;
  if(!chatVisualKeyboardOpen())return;
  if(Date.now()-chatLastInputAt>5000)return;
  if(Date.now()-chatLastPointerOutsideInputAt<900)return;
  if(document.querySelector('.chat-settings.open')||document.querySelector('.chat-shell.chat-sessions-open'))return;
  chatInputFocused=true;
  chatRefocusChatInput();
  chatKeepLatestVisible({soft:true});
}
function chatTrackPointerIntent(e){
  if(currentPanelTab!=='chat'||!e||!e.target)return;
  var input=document.getElementById('chat-input');
  if(!input||e.target===input)return;
  if(input.contains&&input.contains(e.target))return;
  chatLastPointerOutsideInputAt=Date.now();
}
function chatKeepLatestVisible(opts){
  opts=opts||{};
  chatLayoutCompose();
  chatScrollMessagesBottom(true);
  if(opts.soft)return;
  var scrollEpoch=chatMessagesScrollEpoch;
  [120,320,620].forEach(function(ms){
    setTimeout(function(){
      if(scrollEpoch!==chatMessagesScrollEpoch||chatMessagesFollowPaused)return;
      chatLayoutCompose();chatScrollMessagesBottom(true,true);scrollEpoch=chatMessagesScrollEpoch;
    },ms);
  });
}
function chatStoreDraftMessage(opts){
  if(window.ckMonthly&&!ckMonthly.checkDraft())return;
  if(chatEditingIndex>=0)return;
  if(chatImageEncodingCount>0||chatFileReadingCount>0){
    toast(chatFileReadingCount>0?'文件读取中':'图片处理中');
    return;
  }
  var input=document.getElementById('chat-input');
  var text=(input&&input.value||'').trim();
  var images=chatTakeDraftImages();
  var files=chatTakeDraftFiles();
  text=chatComposeFileText(text,files);
  if(!text&&!images.length)return;
  if(input){input.value='';chatAutosizeInput(input);}
  chatStageUserMessage(text,images);
  if(!opts||opts.keepFocus!==false){
    chatRefocusChatInput();
    chatKeepLatestVisible();
  }
}
function chatStartEditMessage(i){
  var m=chatMessages[i];
  if(!m||m.role==='notice')return;
  if(m.role!=='user'&&m.role!=='pending_user')return;
  if(chatSending&&m.role!=='pending_user')return;
  var input=document.getElementById('chat-input');
  var btn=document.getElementById('chat-send-btn');
  if(!input)return;
  if(chatEditingIndex>=0)chatCancelEdit();
  chatEditingDraftText=String(input.value||'');
  chatEditingIndex=i;
  chatEditingImages=chatMessageImages(m);
  input.value=String(m.text||'');
  chatAutosizeInput(input);
  input.focus();
  if(btn&&!chatSendButtonCanStop()){btn.textContent='保存';btn.title='保存编辑'}
  chatSetEditActionsVisible(true);
  chatRenderEditImages();
  chatSetStatus(chatSending?'正在请求网关...':'编辑中');
  chatScrollMessagesBottom(true);
}
function chatSetEditActionsVisible(show){
  var actions=document.getElementById('chat-edit-actions');
  if(actions)actions.hidden=!show;
  document.body.classList.toggle('chat-editing',!!show);
}
function chatExitEditMode(){
  chatEditingIndex=-1;
  chatEditingDraftText='';
  chatEditingImages=[];
  var btn=document.getElementById('chat-send-btn');
  if(btn){
    btn.textContent=chatSendButtonCanStop()?'停止':'发送';
    btn.title=chatSendButtonCanStop()?'停止请求':'发送';
    btn.classList.toggle('chat-stop-btn',chatSendButtonCanStop());
  }
  chatSetEditActionsVisible(false);
  chatRenderEditImages();
  chatAutosizeInput(document.getElementById('chat-input'));
  chatSetStatus(chatSending?'正在请求网关...':'');
}
function chatCancelEdit(){
  if(chatEditingIndex<0)return false;
  var input=document.getElementById('chat-input');
  if(input){
    input.value=chatEditingDraftText||'';
    chatAutosizeInput(input);
  }
  chatExitEditMode();
  return true;
}
function chatSaveEditedMessage(){
  var input=document.getElementById('chat-input');
  if(chatEditingIndex<0||!input)return false;
  if(chatImageEncodingCount>0){
    toast('图片处理中');
    return false;
  }
  var m=chatMessages[chatEditingIndex];
  if(!m)return false;
  var text=String(input.value||'').trim();
  var images=chatNormalizeImageList(chatEditingImages);
  if(!text&&!images.length){
    toast('消息不能为空');
    return false;
  }
  var prepared=chatPrepareMessageVersions(m);
  var newVersion={text:text,images:chatCloneImageListForVersion(images),ts:Date.now()};
  if(!chatMessageVersionEqual(prepared.versions[prepared.index],newVersion)){
    prepared.versions.push(newVersion);
    prepared.index=prepared.versions.length-1;
  }
  chatApplyMessageVersion(m,prepared.versions,prepared.index);
  m.updated=Date.now();
  if(m.role==='user'){
    chatResetUserMessageCacheState(m);
    chatInvalidateTransportForEdit();
  }
  input.value='';
  chatAutosizeInput(input);
  chatExitEditMode();
  chatSaveLocalMessages();
  chatRenderMessages();
  toast('已保存编辑');
  return true;
}
/* ===== 聊天增强：Markdown 渲染（防 XSS）/ 复制 / 停止 ===== */
function chatEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function chatMdInline(raw){
  var codes=[];
  var A=String.fromCharCode(0),B=String.fromCharCode(1);
  // 用控制字符做占位符哨兵：用户无法在普通输入里键入，先剥除任何已存在的控制字符，避免字面量污染替换
  var t=String(raw==null?'':raw).replace(/[\x00\x01]/g,'').replace(/`([^`]+)`/g,function(m,c){codes.push(c);return A+(codes.length-1)+B});
  t=chatEsc(t);
  t=t.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>');
  t=t.replace(/(^|[^*])\*([^*\n]+)\*/g,'$1<em>$2</em>');
  t=t.replace(/(^|[^_\w])_([^_\n]+)_/g,'$1<em>$2</em>');
  t=t.replace(/~~([^~]+)~~/g,'<del>$1</del>');
  t=t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,function(m,txt,url){if(!/^(https?:|mailto:)/i.test(url))return m;return '<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+txt+'</a>'});
  if(typeof chatInsertPunctuationWbrHtml==='function')t=chatInsertPunctuationWbrHtml(t);
  t=t.replace(new RegExp(A+'(\\d+)'+B,'g'),function(m,n){return '<code>'+chatEsc(codes[+n])+'</code>'});
  return t;
}
function chatCodeBlock(lang,code){
  var label=lang?chatEsc(lang):'code';
  return '<div class="cb"><div class="cb-head"><span class="cb-lang">'+label+'</span><button class="cb-copy" type="button">复制</button></div><pre><code>'+chatEsc(code)+'</code></pre></div>';
}
function chatSplitRow(line){return line.replace(/^\s*\|/,'').replace(/\|\s*$/,'').split('|').map(function(c){return c.trim()})}
function chatRenderMarkdown(src){
  var lines=String(src==null?'':src).replace(/\r\n/g,'\n').split('\n');
  var out=[],i=0,m;
  while(i<lines.length){
    var line=lines[i];
    m=line.match(/^```(.*)$/);
    if(m){var lang=m[1].trim(),code=[];i++;while(i<lines.length&&!/^```\s*$/.test(lines[i])){code.push(lines[i]);i++}i++;out.push(chatCodeBlock(lang,code.join('\n')));continue}
    if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)){out.push('<hr>');i++;continue}
    m=line.match(/^(#{1,6})\s+(.*)$/);
    if(m){var lv=m[1].length;out.push('<h'+lv+'>'+chatMdInline(m[2])+'</h'+lv+'>');i++;continue}
    if(/^\s*>\s?/.test(line)){var q=[];while(i<lines.length&&/^\s*>\s?/.test(lines[i])){q.push(lines[i].replace(/^\s*>\s?/,''));i++}out.push('<blockquote>'+chatRenderMarkdown(q.join('\n'))+'</blockquote>');continue}
    if(chatIsMarkdownTableStart(lines,i)){
      var header=chatSplitRow(line),j=i+2,rows=[];
      while(j<lines.length&&lines[j].indexOf('|')>=0&&lines[j].trim()!==''){rows.push(chatSplitRow(lines[j]));j++}
      var th='<table><thead><tr>'+header.map(function(c){return '<th>'+chatMdInline(c)+'</th>'}).join('')+'</tr></thead><tbody>';
      rows.forEach(function(r){th+='<tr>'+r.map(function(c){return '<td>'+chatMdInline(c)+'</td>'}).join('')+'</tr>'});
      out.push(th+'</tbody></table>');i=j;continue;
    }
    if(/^\s*([-*+]|\d+\.)\s+/.test(line)){
      // 有序列表必须保留作者写的起始序号并输出 start=。分条模式下"2. 第二步"会单独成一条消息、
      // 单独渲染一次，丢掉这个数字就会让每条都从 1 开始，用户看到的就是 1. 1. 1.。
      var ordered=/^\s*\d+\.\s+/.test(line);
      var re=ordered?/^\s*(\d+)\.\s+(.*)$/:/^\s*[-*+]\s+(.*)$/;
      var items=[],startNo=0;
      while(i<lines.length&&re.test(lines[i])){
        var im=lines[i].match(re);
        if(ordered){
          if(!items.length)startNo=parseInt(im[1],10);
          items.push(im[2]);
        }else{
          items.push(im[1]);
        }
        i++;
      }
      var tag=ordered?'ol':'ul';
      var startAttr=(ordered&&startNo>1)?' start="'+startNo+'"':'';
      out.push('<'+tag+startAttr+'>'+items.map(function(it){return '<li>'+chatMdInline(it)+'</li>'}).join('')+'</'+tag+'>');continue;
    }
    if(/^\s*$/.test(line)){i++;continue}
    var p=[];while(i<lines.length&&!/^\s*$/.test(lines[i])&&!/^(#{1,6})\s/.test(lines[i])&&!/^```/.test(lines[i])&&!/^\s*>/.test(lines[i])&&!/^\s*([-*+]|\d+\.)\s+/.test(lines[i])&&!chatIsMarkdownTableStart(lines,i)){p.push(lines[i]);i++}
    // Keep source line breaks inside the same bubble, with room between prose units.
    // Wrap the break after inline rendering so bold text and code keep their markup.
    out.push('<p>'+chatMdInline(p.join('\n')).replace(/\n/g,'<span class="chat-prose-break"><br></span>')+'</p>');
  }
  return out.join('\n');
}
// 标签名和容错写法要和网关 handler.py::_ck_strip_pseudo_thinking_text 保持一致：
// 网关按同一套规则把思考链从历史里剥掉，面板这边认得少一种，界面上就会漏出独白。
var CHAT_THINKING_TAG_NAME='(?:ck_thinking|ck:thinking|thinking|think|reasoning|thought)';
var CHAT_THINKING_OPEN_SRC='<\\s*'+CHAT_THINKING_TAG_NAME+'\\b[^>]*>';
var CHAT_THINKING_CLOSE_SRC='<\\s*\\/\\s*'+CHAT_THINKING_TAG_NAME+'\\s*>';
var CHAT_THINKING_TAG_RE=new RegExp(CHAT_THINKING_OPEN_SRC+'([\\s\\S]*?)'+CHAT_THINKING_CLOSE_SRC,'gi');
var CHAT_THINKING_OPEN_RE=new RegExp(CHAT_THINKING_OPEN_SRC,'i');
var CHAT_THINKING_OPEN_TO_END_RE=new RegExp(CHAT_THINKING_OPEN_SRC+'[\\s\\S]*$','i');
var CHAT_THINKING_CLOSE_RE=new RegExp(CHAT_THINKING_CLOSE_SRC,'i');
var CHAT_THINKING_CLOSE_SPLIT_RE=new RegExp(CHAT_THINKING_CLOSE_SRC,'i');
var CHAT_THINKING_TAG_CLEAN_RE=new RegExp('<\\s*\\/?\\s*'+CHAT_THINKING_TAG_NAME+'\\b[^>]*>','gi');
function chatSplitThinkingText(src,opts){
  opts=opts||{};
  var text=String(src||'');
  var thoughts=[];
  var suppressThinking=opts.suppressThinking===true;
  var unclosed=false;
  if(opts.hideUnclosedThinking===true&&chatLooksLikePartialThinkingTag(text)){
    return {text:'',thinking:'',unclosed:true};
  }
  // 1) 成对标签：正常情况，可以有多段。
  text=text.replace(CHAT_THINKING_TAG_RE,function(_all,body){
    var clean=String(body||'').trim();
    if(clean&&!suppressThinking)thoughts.push(clean);
    return '\n';
  });
  // 2) 只剩闭合标签、开标签丢了（模型直接开写、忘了起标签）：闭合标签之前整段都是思考链。
  //    旧实现卡了「<=200 字符且不足全文一半」两道阈值，思考链一长就整段漏进正文，
  //    这就是用户看到的「思考链没被包裹」。网关那边本来就是无条件按这个规则剥的，这里跟它对齐。
  if(CHAT_THINKING_CLOSE_RE.test(text)&&!CHAT_THINKING_OPEN_RE.test(text)){
    var closeParts=text.split(CHAT_THINKING_CLOSE_SPLIT_RE);
    var before=(closeParts.shift()||'').trim();
    var after=closeParts.join('\n').trim();
    if(before&&!suppressThinking)thoughts.push(before);
    text=after;
  }
  // 3) 只剩开标签、闭合标签丢了（被 max_tokens 截断、或模型没收尾）：开标签之后整段都是思考链，
  //    正文只保留开标签之前那部分。以前这里只是把标记删掉、独白原样留在气泡里，同样是「没被包裹」。
  if(CHAT_THINKING_OPEN_RE.test(text)){
    var openAt=text.search(CHAT_THINKING_OPEN_RE);
    var head=openAt>0?text.slice(0,openAt):'';
    var tail=text.slice(openAt).replace(CHAT_THINKING_TAG_CLEAN_RE,'').trim();
    unclosed=true;
    if(tail&&!suppressThinking)thoughts.push(tail);
    text=head;
  }
  text=text
    .replace(CHAT_THINKING_TAG_CLEAN_RE,'\n')
    .replace(/\n{3,}/g,'\n\n')
    .trim();
  return {text:text,thinking:thoughts.join('\n\n'),unclosed:unclosed};
}
// 复制这一条就只给这一条：思考链是独立的块，不能跟着正文一起被复制走。
function chatMessageCopyText(m){
  if(!m)return '';
  var raw=String(m.text||'');
  if(!raw)return '';
  var parsed=chatSplitThinkingText(raw);
  if(parsed.thinking)return parsed.text;
  return raw;
}
function chatMessageThinkingText(m){
  if(!m)return '';
  var pseudo=String(chatSplitThinkingText(String(m.text||'')).thinking||'').trim();
  return [String(m.thinking||'').trim(),pseudo].filter(Boolean).join('\n\n');
}
function chatLooksLikePartialThinkingTag(text){
  var t=String(text||'').trim().toLowerCase();
  if(!t||t.charAt(0)!=='<'||t.indexOf('>')>=0)return false;
  var compact=t.replace(/\s+/g,'');
  if(compact==='<')return true;
  var targets=['<ck_thinking','<ck:thinking','<thinking','<think','<reasoning','<thought'];
  for(var i=0;i<targets.length;i++){
    if(targets[i].indexOf(compact)===0||compact.indexOf(targets[i])===0)return true;
  }
  return false;
}
function chatToolStatusLabel(status,isError){
  if(isError||status==='error')return '失败';
  if(status==='done')return '完成';
  return '调用中';
}
function chatToolShortName(name){
  name=String(name||'未知工具');
  return name.replace(/^mcp__memory__/,'memory.').replace(/^mcp__/,'');
}
function chatToolJsonPreview(value){
  if(value===undefined||value===null)return '';
  try{
    return typeof value==='string'?value:JSON.stringify(value,null,2);
  }catch(e){
    return String(value);
  }
}
function chatToolEventKey(item,index){
  item=item||{};
  return String(item.id||item.tool_use_id||'')||('tool-'+index+'-'+String(item.name||'tool'));
}
function chatCloneToolEvents(list){
  if(!Array.isArray(list))return [];
  try{return JSON.parse(JSON.stringify(list));}catch(e){return list.slice()}
}
function chatUpsertToolEvent(list,data){
  list=Array.isArray(list)?list:[];
  data=data&&typeof data==='object'?data:{};
  var id=String(data.id||data.tool_use_id||'');
  var idx=-1;
  if(id){
    idx=list.findIndex(function(x){return String((x&&x.id)||'')===id});
  }
  if(idx<0&&data.status!=='running'){
    for(var i=list.length-1;i>=0;i--){
      if(String((list[i]&&list[i].name)||'')===String(data.name||'')&&list[i].status!=='done'&&list[i].status!=='error'){
        idx=i;
        break;
      }
    }
  }
  var item=idx>=0?Object.assign({},list[idx]):{};
  Object.keys(data).forEach(function(k){item[k]=data[k]});
  if(!item.ts)item.ts=Date.now();
  if(!item.status)item.status='running';
  if(idx>=0)list[idx]=item;
  else list.push(item);
  return list;
}
function chatToolEventVisible(tool){
  if(!tool)return false;
  if(tool.name!=='update_active_memory'||tool.is_error||tool.status==='error')return true;
  // Memory progress stays in the header; a keep decision is only an internal
  // reply receipt. Retain the raw event for recovery and diagnostics.
  if(tool.status==='generating'||tool.status==='running')return false;
  return !(tool.status==='done'&&tool.unchanged===true&&tool.saved!==true);
}
function chatRenderToolTrace(tools){
  tools=Array.isArray(tools)?tools.filter(chatToolEventVisible):[];
  if(!tools.length)return '';
  return '<div class="chat-tool-trace">'+tools.map(function(t,i){
    var status=String(t.status||'running');
    var isError=!!(t.is_error||status==='error');
    var input=chatToolJsonPreview(t.input||{});
    var result=String(t.result_preview||'');
    var meta=[];
    if(t.source)meta.push(String(t.source).toUpperCase());
    if(t.seconds!==undefined)meta.push(Number(t.seconds||0).toFixed(2)+'s');
    if(t.result_chars)meta.push(t.result_chars+'字');
    var subtitle=isError?'工具调用失败':(status==='done'?'工具调用完成':'正在调用工具');
    var statusClass=isError?'error':(status==='done'?'done':'running');
    var open=(status==='running'||isError)?' open':'';
    var body='';
    if(input)body+='<div class="chat-tool-section"><b>输入参数</b><pre>'+esc(input)+'</pre></div>';
    if(result)body+='<div class="chat-tool-section"><b>'+esc(isError?'错误结果':'返回结果')+'</b><pre>'+esc(result)+'</pre></div>';
    if(!body)body='<div class="chat-tool-empty">'+(status==='running'?'等待工具返回...':'没有返回详情')+'</div>';
    return '<details class="chat-tool-card '+statusClass+'" data-tool-key="'+escAttr(chatToolEventKey(t,i))+'"'+open+'><summary><span class="chat-tool-icon">⌁</span><span class="chat-tool-main"><b>'+esc(chatToolShortName(t.name))+'</b><small>'+esc(subtitle+(meta.length?' · '+meta.join(' · '):''))+'</small></span><span class="chat-tool-status">'+esc(chatToolStatusLabel(status,isError))+'</span><span class="chat-tool-chevron">⌄</span></summary><div class="chat-tool-body">'+body+'</div></details>';
  }).join('')+'</div>';
}
function chatThinkingCaption(timing){
  if(!timing||!isFinite(Number(timing.durationMs)))return '思考';
  return (timing.active?'思考中 · ':'已思考 ')+(Math.max(0,Number(timing.durationMs))/1000).toFixed(1)+' 秒';
}
function chatCreateStreamPacer(){
  var visible='',lastFrame=0,credit=0;
  return {value:function(){return visible},next:function(target,now,instant){
    target=String(target||'');now=Number(now)||Date.now();
    if(instant||target.indexOf(visible)!==0){visible=target;credit=0;lastFrame=now;return visible;}
    if(target===visible){credit=0;lastFrame=now;return visible;}
    // Spread bursts over frames, without a deadline that dumps the whole tail.
    // Time credit also keeps 120Hz screens from revealing twice as fast.
    var elapsed=lastFrame?Math.min(32,Math.max(0,now-lastFrame)):16;
    var backlog=target.length-visible.length;
    credit+=elapsed*Math.max(55,backlog/0.22)/1000;
    var count=!visible.length?1:Math.floor(credit);
    if(count)credit=Math.max(0,credit-count);
    var end=Math.min(target.length,visible.length+count);
    if(end<target.length&&/[\uD800-\uDBFF]/.test(target.charAt(end-1)))end++;
    visible=target.slice(0,end);lastFrame=now;if(visible===target)credit=0;return visible;
  }};
}
function chatPatchStreamMarkup(element,html){
  // Keep Markdown nodes and disclosure state stable during incremental updates.
  if(!element||element.__ckStreamMarkup===html)return;
  var template=document.createElement('template');template.innerHTML=html;
  function patch(parent,wanted){
    var next=Array.prototype.slice.call(wanted.childNodes);
    next.forEach(function(node,index){
      var old=parent.childNodes[index];
      if(!old){parent.appendChild(node.cloneNode(true));return;}
      if(old.nodeType!==node.nodeType||old.nodeName!==node.nodeName){parent.replaceChild(node.cloneNode(true),old);return;}
      if(node.nodeType===3){if(old.nodeValue!==node.nodeValue)old.nodeValue=node.nodeValue;return;}
      if(node.nodeType!==1)return;
      var isThought=old.classList.contains('chat-thinking'),open=isThought&&old.classList.contains('open');
      Array.prototype.slice.call(old.attributes).forEach(function(attr){if(!node.hasAttribute(attr.name)&&!(old.tagName==='DETAILS'&&attr.name==='open'))old.removeAttribute(attr.name);});
      Array.prototype.slice.call(node.attributes).forEach(function(attr){if(old.tagName==='DETAILS'&&attr.name==='open')return;if(old.getAttribute(attr.name)!==attr.value)old.setAttribute(attr.name,attr.value);});
      if(isThought)old.classList.toggle('open',open);
      patch(old,node);
      if(isThought){var head=old.querySelector('.chat-thinking-head');if(head)head.setAttribute('aria-expanded',open?'true':'false');}
    });
    while(parent.childNodes.length>next.length)parent.removeChild(parent.lastChild);
  }
  patch(element,template.content);element.__ckStreamMarkup=html;
}
function chatRenderAssistantParts(rawText,streaming,tools,messageIndex,nativeThinking,showNativeThinking,thinkingTiming){
  var split=chatSplitThinkingText(rawText,{suppressThinking:streaming===true,hideUnclosedThinking:streaming===true});
  var toolTrace=chatRenderToolTrace(tools);
  var tagged=split.text?chatRenderTaggedFileMessage(split.text,'assistant',{messageIndex:messageIndex}):null;
  var body=split.text?(tagged!==null?tagged:'<div class="chat-md">'+chatRenderMarkdown(split.text||'')+'</div>'):'';
  var thinking='';
   var thinkingText=[showNativeThinking===false?'':String(nativeThinking||'').trim(),String(split.thinking||'').trim()].filter(Boolean).join('\n\n');
   if(thinkingText){
    var thinkingCls='chat-thinking'+(thinkingTiming&&thinkingTiming.active?' is-thinking':'');
    var thinkingLabel=thinkingTiming?chatThinkingCaption(thinkingTiming):(split.unclosed?'思考（未闭合）':'思考');
    var thinkingActions=(typeof messageIndex==='number'&&messageIndex>=0)
      ?('<div class="chat-thinking-actions"><button class="chat-thinking-copy" type="button" data-i="'+messageIndex+'">复制思考链</button></div>')
      :'';
     thinking='<div class="'+thinkingCls+'"><button class="chat-thinking-head" type="button" aria-expanded="false"><span class="chat-thinking-label">'+esc(thinkingLabel)+'</span><span class="chev">⌄</span></button><div class="chat-thinking-body">'+esc(thinkingText)+thinkingActions+'</div></div>';
  }
  return {thinking:thinking,toolTrace:toolTrace,body:body};
}
function chatRenderAssistantContent(rawText,streaming,tools,messageIndex,nativeThinking,showNativeThinking){
  var parts=chatRenderAssistantParts(rawText,streaming,tools,messageIndex,nativeThinking,showNativeThinking);
  return parts.thinking+parts.toolTrace+parts.body;
}
function chatStreamingAssistantPreviewText(rawText){
  var parsed=chatSplitThinkingText(rawText,{suppressThinking:true,hideUnclosedThinking:true});
  var text=String(parsed.text||'').trim();
  if(!text)return '';
  var units=chatNaturalUnits(text);
  return units.length?chatJoinNaturalUnits(units.slice(0,1)):text;
}
function chatRenderStreamingAssistantContent(rawText,tools,nativeThinking,showNativeThinking,splitEnabled){
  // 所有后端共享增量显示；整段模式也立即显示已收到的正文。
  var text=chatSplitThinkingText(rawText,{suppressThinking:true,hideUnclosedThinking:true}).text;
  var preview=chatShouldSplitAssistantReply(text,splitEnabled)?chatStreamingAssistantPreviewText(rawText):rawText;
  return chatRenderAssistantContent(preview,true,tools,undefined,nativeThinking,showNativeThinking);
}
function chatSplitOutsideCodeBlocks(text){
  var lines=String(text||'').replace(/\r\n/g,'\n').split('\n');
  var blocks=[],buf=[],inFence=false,fence='';
  function flush(forceCode){
    var value=buf.join('\n').trim();
    if(value)blocks.push({text:value,code:forceCode===true||inFence});
    buf=[];
  }
  lines.forEach(function(line){
    var mark=line.match(/^\s*(`{3,}|~{3,})/);
    if(mark){
      if(!inFence){
        flush();
        inFence=true;
        fence=mark[1].charAt(0);
      }
      buf.push(line);
      if(inFence&&mark[1].charAt(0)===fence&&buf.length>1){
        inFence=false;
        fence='';
        flush(true);
      }
      return;
    }
    if(inFence){buf.push(line);return;}
    if(!line.trim()){flush();return;}
    buf.push(line);
  });
  flush();
  return blocks;
}
function chatHasUnclosedCodeBlock(text){
  var inFence=false,fence='';
  String(text||'').replace(/\r\n/g,'\n').split('\n').forEach(function(line){
    var mark=line.match(/^\s*(`{3,}|~{3,})/);
    if(!mark)return;
    var kind=mark[1].charAt(0);
    if(!inFence){inFence=true;fence=kind;}
    else if(kind===fence){inFence=false;fence='';}
  });
  return inFence;
}
function chatNaturalUnits(text){
  // 分条只按小克自己的回车来：一个换行就是一条，连续空行只当同一个分隔，不额外制造条数。
  // 不再按字数、句号或随机条数二次切分，同一段回复永远切成同样的几条。
  // 唯一例外是围栏代码块：整块保持原样，否则代码会被逐行拆碎、markdown 直接失效。
  var protectedBlocks=chatSplitOutsideCodeBlocks(text);
  var units=[];
  protectedBlocks.forEach(function(block){
    if(block.code){
      units.push({text:block.text,code:true});
      return;
    }
    block.text.split('\n').forEach(function(line){
      line=String(line).replace(/\s+$/,'');
      if(!line.trim())return;
      units.push({text:line,code:false});
    });
  });
  if(units.length)return units;
  var fallback=String(text||'').trim();
  return fallback?[{text:fallback,code:false}]:[];
}
function chatJoinNaturalUnits(list){
  return (Array.isArray(list)?list:[])
    .map(function(unit){return unit&&typeof unit==='object'?String(unit.text||''):String(unit||'')})
    .filter(function(part){return part.trim()})
    .join('\n')
    .trim();
}
function chatSplitAssistantReplies(rawText,splitEnabled){
  var parsed=chatSplitThinkingText(rawText);
  var text=parsed.text.trim();
  if(!text)return parsed.thinking?[rawText]:[];
  if(!chatShouldSplitAssistantReply(text,splitEnabled))return [rawText];
  // 代码块没闭合时整段发一条：这时候按行拆会把半截围栏切开，渲染必然错乱。
  if(chatHasUnclosedCodeBlock(text))return [rawText];
  var units=chatNaturalUnits(text);
  if(units.length<2)return [rawText];
  var parts=units.map(function(unit){return unit.text});
  if(parsed.thinking)parts[0]='<ck_thinking>\n'+parsed.thinking+'\n</ck_thinking>\n\n'+parts[0];
  return parts;
}
function chatRecordFirstRenderedLatency(latency){
  latency=latency&&typeof latency==='object'?latency:{};
  if(latency.panel_first_rendered_char_ms)return latency.panel_first_rendered_char_ms;
  var renderedAt=Date.now();
  latency.panel_first_rendered_char_ms=renderedAt;
  latency.first_delta_to_render_ms=latency.panel_first_delta_ms?Math.max(0,renderedAt-latency.panel_first_delta_ms):null;
  latency.stream_done_to_render_ms=latency.panel_stream_done_ms?Math.max(0,renderedAt-latency.panel_stream_done_ms):null;
  chatDebug('latency',{
    phase:'render',
    debug_id:latency.debug_id||'',
    panel_first_rendered_char_ms:renderedAt,
    first_delta_to_render_ms:latency.first_delta_to_render_ms,
    stream_done_to_render_ms:latency.stream_done_to_render_ms
  });
  return renderedAt;
}
function chatAssistantRevealDelay(){
  return CHAT_ASSISTANT_REVEAL_MIN_DELAY+Math.floor(Math.random()*(CHAT_ASSISTANT_REVEAL_MAX_DELAY-CHAT_ASSISTANT_REVEAL_MIN_DELAY+1));
}
function chatIsAssistantRevealPending(message){
  return !!(chatAssistantRevealQueue&&chatAssistantRevealQueue.hidden&&chatAssistantRevealQueue.hidden.has(message));
}
function chatMarkStaggeredMessageFresh(message){
  var key=chatMessageAnimKey(message);
  if(!key)return;
  chatFreshMessageKeys.add(key);
  chatStaggeredMessageKeys.add(key);
  setTimeout(function(){
    chatFreshMessageKeys.delete(key);
    chatStaggeredMessageKeys.delete(key);
  },1200);
}
function chatScheduleAssistantReveal(){
  var queue=chatAssistantRevealQueue;
  if(!queue||queue.timer||!queue.hidden.size)return;
  queue.timer=setTimeout(function(){
    if(chatAssistantRevealQueue!==queue)return;
    queue.timer=0;
    var message=queue.messages[queue.nextIndex++];
    if(message){
      queue.hidden.delete(message);
      chatMarkStaggeredMessageFresh(message);
    }
    if(chatActiveSessionId===queue.sessionId){
      chatRenderMessages({respectUserScroll:true,newMessage:true});
    }
    if(queue.hidden.size)chatScheduleAssistantReveal();
    else chatAssistantRevealQueue=null;
  },chatAssistantRevealDelay());
}
function chatFlushAssistantRevealQueue(options){
  var queue=chatAssistantRevealQueue;
  if(!queue)return false;
  options=options||{};
  if(queue.timer)clearTimeout(queue.timer);
  queue.hidden.clear();
  chatAssistantRevealQueue=null;
  if(options.render!==false&&chatActiveSessionId===queue.sessionId){
    chatRenderMessages({respectUserScroll:true,newMessage:true});
  }
  return true;
}
function chatAbortableSleep(ms,signal){
  return new Promise(function(resolve){
    if(signal&&signal.aborted)return resolve(true);
    var done=false;
    var timer=setTimeout(function(){finish(false)},ms);
    function finish(aborted){
      if(done)return;done=true;
      clearTimeout(timer);
      if(signal&&signal.removeEventListener)signal.removeEventListener('abort',onAbort);
      resolve(aborted);
    }
    function onAbort(){finish(true)}
    if(signal&&signal.addEventListener)signal.addEventListener('abort',onAbort);
  });
}
function chatCreateAbortError(){
  var err=new Error('The operation was aborted.');
  err.name='AbortError';
  return err;
}
function chatRequestWasAborted(err,signal){
  return !!(signal&&signal.aborted);
}
function chatAbortableSleep(ms,signal){
  if(signal&&signal.aborted)return Promise.reject(chatCreateAbortError());
  return new Promise(function(resolve,reject){
    var timer=0;
    function cleanup(){
      if(signal&&signal.removeEventListener)signal.removeEventListener('abort',onAbort);
    }
    function onAbort(){
      clearTimeout(timer);
      cleanup();
      reject(chatCreateAbortError());
    }
    timer=setTimeout(function(){cleanup();resolve()},ms);
    if(signal&&signal.addEventListener)signal.addEventListener('abort',onAbort,{once:true});
  });
}
function chatContainsPlatformExitError(value){
  return String(value||'').indexOf(CHAT_PLATFORM_EXIT_ERROR)>=0;
}
function chatCreateRequestFailure(message,retryable){
  var err=new Error(String(message||'请求失败'));
  if(retryable)err.chatRetryableBeforeContent=true;
  return err;
}
function chatMarkNetworkFailure(err){
  if(!err||typeof err!=='object')err=new Error(String(err||'Network request failed'));
  try{err.chatNetworkFailure=true}catch(e){}
  return err;
}
async function chatFetchWithSilentRetry(url,requestInit,consumeResponse){
  var signal=requestInit&&requestInit.signal;
  for(var attempt=0;;attempt++){
    if(signal&&signal.aborted)throw chatCreateAbortError();
    var attemptState={receivedValidContent:false};
    try{
      var resp;
      try{
        resp=await fetch(url,requestInit);
      }catch(fetchError){
        if(chatRequestWasAborted(fetchError,signal))throw fetchError;
        throw chatMarkNetworkFailure(fetchError);
      }
      if(!resp.ok){
        var errText='';
        try{errText=await resp.text()}catch(readError){throw chatMarkNetworkFailure(readError)}
        var retryableStatus=resp.status===502||resp.status===503||resp.status===504;
        throw chatCreateRequestFailure(
          'HTTP '+resp.status+(errText?(' '+errText.slice(0,500)):''),
          retryableStatus||chatContainsPlatformExitError(errText)
        );
      }
      await consumeResponse(resp,attemptState);
      return;
    }catch(err){
      if(chatRequestWasAborted(err,signal))throw err;
      var retryable=!(requestInit&&requestInit.ckNoReplay)&&!attemptState.receivedValidContent&&!!(err&&(err.chatNetworkFailure===true||err.chatRetryableBeforeContent===true));
      if(!retryable||attempt>=CHAT_REQUEST_RETRY_DELAYS.length)throw err;
      await chatAbortableSleep(CHAT_REQUEST_RETRY_DELAYS[attempt],signal);
    }
  }
}
function chatAppendAssistantReplies(rawText,recallInfo,toolEvents,opts){
  opts=opts||{};
  var parts=chatSplitAssistantReplies(rawText,opts.splitAssistantReplies);
  var tools=chatCloneToolEvents(toolEvents);
  var nativeThinking=String(opts.thinking||'').trim();
  if(!parts.length&&(tools.some(chatToolEventVisible)||nativeThinking))parts=[''];
  if(!parts.length)return Promise.resolve();
  chatFlushAssistantRevealQueue({render:false});
  var firstReplyTs=Number(opts.firstReplyTs)||Date.now();
  var userSentTs=Number(opts.userSentTs)||0;
  var messages=[];
  for(var i=0;i<parts.length;i++){
    var part=parts[i];
    var ts=i===0?firstReplyTs:Math.max(Date.now(),firstReplyTs+i);
     var msg={role:'assistant',text:part,recall:i===0?recallInfo:null,tools:i===0?tools:[],ts:ts,turnId:String(opts.turnId||'')};
     if(i===0&&nativeThinking)msg.thinking=nativeThinking;
     if(i===0&&opts.thinkingDurationMs!==undefined)msg.thinkingDurationMs=Math.max(0,Number(opts.thinkingDurationMs)||0);
    if(i===parts.length-1&&userSentTs){
      msg.userSentTs=userSentTs;
      msg.firstReplyTs=firstReplyTs;
      if(opts.renderCompletedTs){msg.renderCompletedTs=opts.renderCompletedTs;msg.waitMs=Math.max(0,opts.renderCompletedTs-userSentTs)}else msg.waitPending=true;
    }
    if(i===parts.length-1)chatAttachAssistantCost(msg,opts.usage);
    chatInsertMessagesBeforePending([msg]);
    messages.push(msg);
  }
  chatAssistantRevealQueue={
    sessionId:chatActiveSessionId,
    messages:messages,
    nextIndex:Math.max(1,Math.min(messages.length,Number(opts.alreadyShownCount)||1)),
    hidden:new Set(messages.slice(Math.max(1,Number(opts.alreadyShownCount)||1))),
    timer:0
  };
  // 重新生成带过来的旧答案：连同这一组新答案一起变成版本列表，挂在组内第一条上。
  // 挂在第一条是因为整组是一起换掉的，第一条就是这一轮回复的锚点。
  var carried=Array.isArray(opts.replyVariants)?opts.replyVariants.filter(Boolean):[];
  if(carried.length){
    var mine=chatReplyVariantFromMessages(messages);
    var all=chatTrimReplyVariants(carried.concat(mine?[mine]:[]));
    if(all.length>1){
      messages[0].replyVariants=all;
      messages[0].replyVariantIndex=all.length-1;
    }
  }
  chatMarkStaggeredMessageFresh(messages[0]);
  chatRecordFirstRenderedLatency(opts.latency);
  chatSaveLocalMessagesDeferred();
  chatRenderPendingBar();
  chatRenderMessages({respectUserScroll:true,newMessage:true,removeEphemeral:true});
  if(chatAssistantRevealQueue.hidden.size)chatScheduleAssistantReveal();
  else chatAssistantRevealQueue=null;
  return Promise.resolve();
}
function chatCopyText(t){ckCopyText(t).then(function(copied){toast(copied?'已复制':'复制失败')})}
function chatFileCardContent(card){
  if(!card)return '';
  var messageIndex=parseInt(card.getAttribute('data-message-index'),10);
  var fileIndex=parseInt(card.getAttribute('data-file-index'),10);
  if(Number.isFinite(messageIndex)&&Number.isFinite(fileIndex)&&chatMessages[messageIndex]){
    var parsed=chatParseTaggedFileMessage(chatMessages[messageIndex].text||'');
    if(parsed&&parsed.files[fileIndex])return parsed.files[fileIndex].content;
  }
  var code=card.querySelector('.chat-file-content code');
  return code?code.textContent:'';
}
function chatStopMessage(){
  var request=chatActiveRequest;
  if(!request){
    if(chatSending)chatReleaseSendingUi(null);
    return false;
  }
  request.stopped=true;
  if(request.controller){try{request.controller.abort()}catch(e){}}
  chatReleaseSendingUi(request);
  chatFinalizeStoppedRequest(request);
  return true;
}
var chatInputMeasure=null;
function chatAutosizeInput(input){
  if(!input)return;
  var styles=window.getComputedStyle?window.getComputedStyle(input):null;
  var lineHeight=styles?parseFloat(styles.lineHeight):0;
  var paddingTop=styles?parseFloat(styles.paddingTop):0;
  var paddingBottom=styles?parseFloat(styles.paddingBottom):0;
  if(!lineHeight||isNaN(lineHeight))lineHeight=20;
  if(isNaN(paddingTop))paddingTop=0;
  if(isNaN(paddingBottom))paddingBottom=0;
  var min=window.matchMedia&&window.matchMedia('(max-width: 640px)').matches?34:36;
  var max=Math.ceil(lineHeight*6+paddingTop+paddingBottom);
  // Measure outside the flex layout: resetting the live textarea to auto makes
  // every keystroke lay out the entire visible conversation twice.
  if(!chatInputMeasure){
    chatInputMeasure=document.createElement('textarea');
    chatInputMeasure.tabIndex=-1;
    chatInputMeasure.setAttribute('aria-hidden','true');
    chatInputMeasure.style.cssText='position:fixed;left:-10000px;top:0;height:0;min-height:0;max-height:none;overflow:hidden;visibility:hidden;pointer-events:none;contain:layout style paint;';
    document.body.appendChild(chatInputMeasure);
  }
  var measure=chatInputMeasure;
  ['width','boxSizing','fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','wordSpacing','textIndent','textTransform','paddingTop','paddingBottom','paddingLeft','paddingRight','borderTopWidth','borderBottomWidth','borderLeftWidth','borderRightWidth','borderStyle','whiteSpace','wordBreak','overflowWrap','tabSize'].forEach(function(name){
    if(styles&&measure.style[name]!==styles[name])measure.style[name]=styles[name];
  });
  measure.wrap=input.wrap;
  measure.value=input.value||input.placeholder||' ';
  var height=measure.scrollHeight;
  var nextHeight=Math.min(max,Math.max(min,height))+'px';
  var changed=input.style.height!==nextHeight;
  if(changed)input.style.height=nextHeight;
  var overflow=height>max?'auto':'hidden';
  if(input.style.overflowY!==overflow)input.style.overflowY=overflow;
  if(changed)chatLayoutCompose();
}
function chatIsInputActive(){
  var input=document.getElementById('chat-input');
  return !!(input&&(document.activeElement===input||chatInputFocused));
}
function chatKeyboardProtectActive(){
  return chatIsInputActive()&&(Date.now()-chatLastInputAt<5000);
}
function chatLayoutCompose(opts){
  opts=opts||{};
  var vv=window.visualViewport;
  var h=vv&&vv.height?vv.height:window.innerHeight;
  if(vv&&document.documentElement){
    // On mobile the visual viewport can pan while the keyboard is open. Keep
    // the fixed chat surface aligned with that viewport instead of letting a
    // second upward swipe separate the composer from the keyboard.
    document.documentElement.style.setProperty('--ck-chat-vv-top',Math.max(0,Math.floor(vv.offsetTop||0))+'px');
  }
  if(h&&document.documentElement){
    var next=Math.max(320,Math.floor(h));
    var delta=chatLastLayoutHeight?Math.abs(next-chatLastLayoutHeight):9999;
    if(opts.force||vv||!chatKeyboardProtectActive()||!chatLastLayoutHeight||delta>=72){
      document.documentElement.style.setProperty('--ck-chat-vh',next+'px');
      chatLastLayoutHeight=next;
    }
  }
  var shell=document.querySelector('.chat-shell');
  if(shell)shell.classList.add('chat-layout-ready');
  var compose=document.querySelector('.chat-compose');
  if(compose){
    compose.style.display='';
    compose.style.visibility='';
    var composeRect=compose.getBoundingClientRect?compose.getBoundingClientRect():null;
    var composeHeight=Math.ceil((composeRect&&composeRect.height)||compose.offsetHeight||64);
    // Only the new-message hint uses this height. Updating an inherited root
    // variable makes every historical message recalculate its styles on wrap.
    var hint=document.getElementById('chat-new-message-tip');
    if(hint&&hint.style.getPropertyValue('--ck-chat-compose-height')!==composeHeight+'px')hint.style.setProperty('--ck-chat-compose-height',composeHeight+'px');
  }
  var btn=document.getElementById('chat-send-btn');
  if(!btn)return;
  btn.style.position='';
  btn.style.left='';
  btn.style.right='';
  btn.style.bottom='';
  btn.style.zIndex='';
  btn.style.display='';
  btn.style.alignItems='';
  btn.style.justifyContent='';
}
function chatHandleViewportChange(){
  if(chatViewportRaf)cancelAnimationFrame(chatViewportRaf);
  chatViewportRaf=requestAnimationFrame(function(){
    chatViewportRaf=0;
    chatLayoutCompose();
    chatSetNewMessageHint(chatNewMessageHintVisible);
    if(chatIsInputActive()){
      chatKeepLatestVisible({soft:true});
      [120,280,520].forEach(function(ms){setTimeout(function(){chatKeepLatestVisible({soft:true})},ms)});
    }else if(Date.now()-chatLastBlurAt<800){
      setTimeout(chatMaybeRecoverInputFocus,80);
    }
  });
}
function chatTogglePlus(force){
  var panel=document.getElementById('chat-plus-panel');
  var btn=document.getElementById('chat-plus-btn');
  if(!panel)return;
  var open=typeof force==='boolean'?force:!panel.classList.contains('open');
  panel.classList.toggle('open',open);
  if(document.body)document.body.classList.toggle('chat-plus-open',open);
  panel.setAttribute('aria-hidden',open?'false':'true');
  panel.querySelectorAll('button').forEach(function(button){button.tabIndex=open?0:-1});
  if(btn){
    btn.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',open?'true':'false');
    btn.setAttribute('aria-label',open?'收起更多功能':'更多功能');
  }
}
function chatClosePlusOnOutside(e){
  var panel=document.getElementById('chat-plus-panel');
  if(!panel||!panel.classList.contains('open')||!e||!e.target||!e.target.closest)return;
  if(e.target.closest('.chat-plus-btn')||e.target.closest('.chat-plus-panel'))return;
  chatTogglePlus(false);
}
function chatInitPlusPager(){
  // 功能区从「分页 + 左右箭头 + 圆点 + 滑动」改成一页平铺，这里只负责让收起时不可 Tab 聚焦。
  var panel=document.getElementById('chat-plus-panel');
  if(panel&&!panel.classList.contains('open')){
    panel.querySelectorAll('button').forEach(function(button){button.tabIndex=-1});
  }
}
function chatSelectTrimScope(scope){
  scope=scope==='default'?'default':'window';
  ['window','default'].forEach(function(key){
    var section=document.getElementById('chat-trim-'+key+'-section');
    if(section)section.hidden=key!==scope;
    var button=document.querySelector('[data-trim-view="'+key+'"]');
    if(button)button.setAttribute('aria-pressed',key===scope?'true':'false');
  });
}
function chatSettingDestination(tab){
  return ({billing:'display',history:'display',time:'display',session:'display',tools:'display',trim:'digest'})[tab]||tab;
}
function chatSettingTitle(tab){
  tab=chatSettingDestination(tab);
  return ({"model": "提示词", "thinking": "思考", "gateway": "API 连接", "tools": "工具", "worldbook": "世界书", "memory": "Fact 召回", "cache": "缓存策略", "cleanup": "清理", "digest": "截断与总结", "trim": "截断", "debug": "调试", "display": "设置"})[tab]||'聊天设置';
}
function chatOpenSettingTab(tab){
  if(tab==='memory')chatRenderSessionRecall();
  chatTogglePlus(false);
  chatSwitchSideTab(tab||'model');
  if(tab==='trim'||tab==='digest')chatSelectCompactTab(tab==='trim'?'trim':'digest');
  if(tab==='tools'||tab==='session'){var tools=document.getElementById('chat-tools-settings');if(tools)tools.open=true;}
  chatToggleSettings(true);
}
function chatToggleDebugSettings(){
  var el=document.querySelector('.chat-settings');
  var debug=document.getElementById('chat-side-debug');
  var isDebugOpen=!!(el&&el.classList.contains('open')&&debug&&debug.classList.contains('active'));
  if(isDebugOpen){
    chatToggleSettings(false);
    return;
  }
  chatSwitchSideTab('debug');
  chatToggleSettings(true);
}
function chatToggleSessions(force,silent){
  var shell=document.querySelector('.chat-shell');
  if(!shell)return;
  chatAttachDrawerDismiss();
  var drawer=shell.querySelector('.chat-drawer');
  if(drawer&&drawer.__ckDismissReset)drawer.__ckDismissReset();
  var open=typeof force==='boolean'?force:!shell.classList.contains('chat-sessions-open');
  if(open){
    chatToggleSettings(false,true);
    closeSidebar();
  }
  shell.classList.toggle('chat-sessions-open',open);
  if(drawer){drawer.setAttribute('aria-hidden',open?'false':'true');drawer.inert=!open;}
  var trigger=document.getElementById('chat-session-nav');
  if(trigger)trigger.setAttribute('aria-expanded',open?'true':'false');
  if(open)chatRenderSessions();
}
function chatAttachDrawerDismiss(){
  var drawer=document.querySelector('.chat-drawer');
  if(!drawer||drawer.__ckDismissReset)return;
  var shell=drawer.closest('.chat-shell');
  ckAttachDrawerDismiss(drawer,shell.querySelector('.chat-drawer-mask'),
    function(){return shell.classList.contains('chat-sessions-open')},
    function(){chatToggleSessions(false,true)},
    '.chat-drawer,.chat-drawer-head,.chat-drawer-heading,.chat-drawer-actions,.chat-session-tools,.chat-session-list,.chat-folder,.chat-folder-head,.chat-folder-body,.chat-folder-divider');
}
function ckAttachDrawerDismiss(drawer,mask,isOpen,dismiss,blankSelector){
  if(drawer.__ckDismissReset)return;
  var gesture=null,tap=null,suppressClickUntil=0,blankClickMoved=false;
  // A thumb can drift on its way up. Only capture deliberate swipes.
  var dragThreshold=drawer.id==='side-drawer'?18:8;
  function reset(){
    var old=gesture;gesture=null;
    if(!old||old.committed)tap=null;
    if(old&&old.committed)suppressClickUntil=Date.now()+400;
    drawer.style.removeProperty('transition');
    drawer.style.removeProperty('transform');
    drawer.classList.remove('chat-drawer-dragging');
    if(mask)mask.style.removeProperty('opacity');
    if(old&&old.pointerId!==undefined&&drawer.hasPointerCapture&&drawer.hasPointerCapture(old.pointerId))drawer.releasePointerCapture(old.pointerId);
  }
  drawer.__ckDismissReset=reset;
  drawer.inert=!isOpen();
  var launch=drawer.querySelector('.side-codex');
  if(launch){
    // Some mobile browsers omit click after a small sideways movement.
    // Consume only a short, single-touch release over the same visible button.
    launch.addEventListener('touchstart',function(e){
      var t=e.touches[0];
      tap=e.touches.length===1?{x:t.clientX,y:t.clientY,at:e.timeStamp,id:t.identifier}:null;
    },{passive:true});
    function cancelTap(){tap=null}
    document.addEventListener('touchstart',function(e){if(e.touches.length>1)cancelTap()},{passive:true,capture:true});
    function withinTap(t){
      return tap&&t&&tap.id===t.identifier&&Math.hypot(t.clientX-tap.x,t.clientY-tap.y)<dragThreshold;
    }
    launch.addEventListener('touchmove',function(e){
      var t=e.touches[0];
      if(e.touches.length!==1||!withinTap(t))cancelTap();
      else if(e.cancelable&&Math.abs(t.clientX-tap.x)>Math.abs(t.clientY-tap.y)*2)e.preventDefault();
    },{passive:false});
    launch.addEventListener('touchcancel',cancelTap);
    launch.addEventListener('pointercancel',cancelTap);
    launch.addEventListener('touchend',function(e){
      var t=e.changedTouches[0];
      var activate=withinTap(t)&&e.timeStamp-tap.at<450&&!e.touches.length&&e.cancelable&&
        !e.defaultPrevented&&isOpen()&&launch.contains(document.elementFromPoint(t.clientX,t.clientY));
      cancelTap();
      if(activate){
        e.preventDefault(); // Suppress the compatibility click before opening the overlay.
        launch.click();
      }
    },{passive:false});
  }
  function start(e,point){
    if(gesture)finish(true);
    if(!isOpen()||!point)return;
    blankClickMoved=false;
    if(e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    if(e.pointerType==='mouse'&&e.button!==0)return;
    if(e.isPrimary===false)return;
    // A new primary press cannot be the synthetic click from the previous drag.
    suppressClickUntil=0;
    gesture={x:point.clientX,y:point.clientY,dx:0,lastX:point.clientX,lastAt:Date.now(),velocity:0,width:drawer.getBoundingClientRect().width,committed:false,pointerId:e.pointerId};
  }
  function move(e,point){
    var g=gesture;
    if(!g||!point||(e.pointerId!==undefined&&e.pointerId!==g.pointerId))return;
    var dx=point.clientX-g.x,dy=point.clientY-g.y;
    if(Math.max(Math.abs(dx),Math.abs(dy))>=8)blankClickMoved=true;
    if(!g.committed){
      if(Math.max(Math.abs(dx),Math.abs(dy))<dragThreshold)return;
      // Lock to the first clear direction so vertical list scrolling stays native.
      if(dx>=0||Math.abs(dx)<=Math.abs(dy)*1.2){reset();return;}
      if(!e.cancelable){reset();return;}
      g.committed=true;
      drawer.classList.add('chat-drawer-dragging');
      drawer.style.setProperty('transition','none','important');
      if(g.pointerId!==undefined&&drawer.setPointerCapture){try{drawer.setPointerCapture(g.pointerId)}catch(_e){}}
    }
    var now=Date.now(),elapsed=now-g.lastAt;
    if(elapsed>0)g.velocity=(point.clientX-g.lastX)/elapsed;
    g.lastX=point.clientX;g.lastAt=now;
    g.dx=Math.max(-g.width-24,Math.min(0,dx));
    drawer.style.setProperty('transform','translateX('+g.dx+'px)','important');
    if(mask)mask.style.setProperty('opacity',String(Math.max(0,1+g.dx/(g.width+24))));
    if(e.cancelable)e.preventDefault();
  }
  function finish(cancelled){
    var g=gesture;if(!g)return;
    var distance=-g.dx;
    var close=!cancelled&&g.committed&&(distance>=Math.min(100,g.width*.3)||(distance>=24&&g.velocity<-.5&&Date.now()-g.lastAt<100));
    if(g.committed)suppressClickUntil=Date.now()+400;
    if(close)dismiss();
    else reset();
  }
  if(window.PointerEvent){
    drawer.addEventListener('pointerdown',function(e){start(e,e)},{passive:true});
    window.addEventListener('pointermove',function(e){move(e,e)},{passive:false});
    window.addEventListener('pointerup',function(e){if(gesture&&e.pointerId===gesture.pointerId)finish(false)},{passive:true});
    window.addEventListener('pointercancel',function(e){if(gesture&&e.pointerId===gesture.pointerId)finish(true)},{passive:true});
    drawer.addEventListener('lostpointercapture',function(e){if(e.target===drawer)finish(true)},{passive:true});
  }else{
    drawer.addEventListener('touchstart',function(e){if(e.touches.length===1)start(e,e.touches[0]);else finish(true)},{passive:true});
    drawer.addEventListener('touchmove',function(e){if(e.touches.length===1)move(e,e.touches[0]);else finish(true)},{passive:false});
    drawer.addEventListener('touchend',function(){finish(false)},{passive:true});
    drawer.addEventListener('touchcancel',function(){finish(true)},{passive:true});
  }
  drawer.addEventListener('click',function(e){
    if(e.detail!==0&&Date.now()<=suppressClickUntil){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(blankClickMoved||!isOpen())return;
    if(blankSelector&&e.target.matches(blankSelector)){
      dismiss();
    }
  },true);
  window.addEventListener('blur',function(){finish(true)});
  window.addEventListener('resize',function(){finish(true)});
}
function chatToggleSettings(force,silent){
  var el=document.querySelector('.chat-settings');
  if(!el)return;
  var open=typeof force==='boolean'?force:!el.classList.contains('open');
  var scrollPosition=open!==el.classList.contains('open')&&typeof chatCaptureActionScroll==='function'?chatCaptureActionScroll():null;
  if(open){
    chatToggleSessions(false,true);
    closeSidebar();
  }
  if(!open){
    el.style.removeProperty('transition');
    el.style.removeProperty('transform');
  }
  el.classList.toggle('open',open);
  el.setAttribute('aria-hidden',open?'false':'true');
  var shell=document.querySelector('.chat-shell');
  if(shell)shell.classList.toggle('chat-settings-open',open);
  var trigger=document.getElementById('chat-settings-open');
  if(trigger)trigger.setAttribute('aria-expanded',open?'true':'false');
  if(!silent){
    var cfg=chatMergeLiveToggleState(chatLoadConfig());
    cfg.settingsOpen=open;
    chatSaveConfigObject(cfg);
  }
  if(open){
    var debugPanel=document.getElementById('chat-side-debug');
    if(debugPanel&&debugPanel.classList.contains('active'))chatScrollDebugBottom();
  }
  if(scrollPosition)chatRestoreActionScroll(scrollPosition);
}
var ckChatSheetDismiss={active:false,committed:false,startY:0,dy:0,panel:null,wide:false,suppressClickUntil:0};
function ckChatSheetBaseTransform(){
  return ckChatSheetDismiss.wide?'translateX(-50%)':'';
}
function ckChatSheetScrollBlocksDismiss(target,panel){
  if(!target||!panel)return false;
  if(target.nodeType===3)target=target.parentElement;
  var node=target;
  while(node&&node!==panel){
    if(node.nodeType===1){
      var style=window.getComputedStyle?window.getComputedStyle(node):null;
      var overflowY=style?style.overflowY:'';
      var canScroll=node.scrollHeight>node.clientHeight+2&&/auto|scroll|overlay/i.test(overflowY||'');
      if(canScroll&&node.scrollTop>0)return true;
    }
    node=node.parentElement;
  }
  var active=panel.querySelector('.chat-side-panel.active');
  return !!(active&&active.contains(target)&&active.scrollTop>0);
}
function ckChatSheetDismissStart(e){
  var panel=document.querySelector('.chat-settings.open');
  if(!panel){ckChatSheetDismiss.active=false;return}
  if(!e.touches||e.touches.length!==1){ckChatSheetDismiss.active=false;return}
  var target=e.target;
  if(ckSheetDragTargetIsTextEdit(target)){ckChatSheetDismiss.active=false;return}
  if(ckChatSheetScrollBlocksDismiss(target,panel)){ckChatSheetDismiss.active=false;return}
  var t=e.touches[0];
  ckChatSheetDismiss.active=true;
  ckChatSheetDismiss.committed=false;
  ckChatSheetDismiss.startY=t.clientY;
  ckChatSheetDismiss.dy=0;
  ckChatSheetDismiss.panel=panel;
  ckChatSheetDismiss.wide=window.matchMedia&&window.matchMedia('(min-width:560px)').matches;
}
function ckChatSheetDismissMove(e){
  if(!ckChatSheetDismiss.active||!e.touches||e.touches.length!==1)return;
  var t=e.touches[0];
  var dy=t.clientY-ckChatSheetDismiss.startY;
  if(!ckChatSheetDismiss.committed){
    if(dy>6){
      ckChatSheetDismiss.committed=true;
      ckChatSheetDismiss.panel.style.setProperty('transition','none','important');
    }else if(dy<-6){
      ckChatSheetDismiss.active=false;
      return;
    }else{
      return;
    }
  }
  if(dy<0)dy=0;
  ckChatSheetDismiss.dy=dy;
  ckChatSheetDismiss.panel.style.setProperty('transform',ckChatSheetBaseTransform()+' translateY('+dy+'px)','important');
  if(e.cancelable)e.preventDefault();
}
function ckChatSheetDismissEnd(){
  if(!ckChatSheetDismiss.active)return;
  var panel=ckChatSheetDismiss.panel;
  var dy=ckChatSheetDismiss.dy;
  var committed=ckChatSheetDismiss.committed;
  ckChatSheetDismiss.active=false;
  ckChatSheetDismiss.committed=false;
  if(committed)ckChatSheetDismiss.suppressClickUntil=Date.now()+360;
  if(!panel)return;
  if(dy>CK_SHEET_DISMISS_DISTANCE){
    panel.style.setProperty('transition','transform .2s ease','important');
    panel.style.setProperty('transform',ckChatSheetBaseTransform()+' translateY(100%)','important');
    setTimeout(function(){
      chatToggleSettings(false);
      panel.style.removeProperty('transition');
      panel.style.removeProperty('transform');
    },190);
  }else{
    panel.style.setProperty('transition','transform .2s ease','important');
    panel.style.setProperty('transform',ckChatSheetBaseTransform(),'important');
    setTimeout(function(){
      panel.style.removeProperty('transition');
      panel.style.removeProperty('transform');
    },210);
  }
}
function ckAttachChatSheetDismiss(){
  var panel=document.querySelector('.chat-settings');
  if(!panel||panel.__ckSheetDismissAttached)return;
  panel.__ckSheetDismissAttached=true;
  panel.addEventListener('touchstart',ckChatSheetDismissStart,{passive:true});
  panel.addEventListener('touchmove',ckChatSheetDismissMove,{passive:false});
  panel.addEventListener('touchend',ckChatSheetDismissEnd,{passive:true});
  panel.addEventListener('touchcancel',ckChatSheetDismissEnd,{passive:true});
  document.addEventListener('click',function(e){
    if(Date.now()>ckChatSheetDismiss.suppressClickUntil)return;
    if(!e.target||!e.target.closest||!e.target.closest('.chat-settings'))return;
    e.preventDefault();
    e.stopImmediatePropagation();
  },true);
}
function chatSwitchSideTab(tab,silent){
  var settingsPage=({gateway:'connection',cleanup:'cleanup',billing:'billing',history:'history',time:'time',tools:'tools',session:'tools'})[tab];
  if(settingsPage&&typeof ckSettingsSelect==='function'){ckSettingsSelect(settingsPage);tab='display';}
  tab=chatSettingDestination(tab);
  tab=document.getElementById('chat-side-'+tab)?tab:'model';
  var nav=document.getElementById('chat-settings-nav');
  if(nav)nav.value=tab;
  var title=document.getElementById('chat-settings-title');
  if(title)title.textContent=chatSettingTitle(tab);
  var version=document.getElementById('chat-debug-version');
  if(version)version.classList.toggle('show',tab==='debug');
  var themeToggle=document.getElementById('chat-debug-theme-toggle');
  if(themeToggle)themeToggle.hidden=tab!=='debug';
  document.querySelectorAll('.chat-side-panel').forEach(function(p){p.classList.toggle('active',p.id==='chat-side-'+tab)});
  if(!silent){
    var cfg=chatMergeLiveToggleState(chatLoadConfig());
    cfg.chatSideTab=tab;
    chatSaveConfigObject(cfg);
  }
  // 两块折叠说明（√ 的颜色 / 用量符号）和默认价格表都长在「设置」页的计费开关下面。
  if(tab==='display'){
    chatSyncActionControls();
    chatRenderTickLegend();
    chatRenderUsageLegend();
    // 读回来再渲染：没渲染过就用存档值，已经在改的那几行不能被冲掉。
    chatRenderCostDefaults(chatReadCostDefaults(chatCostDefaults()));
  }
  if(tab==='debug'){
    chatRenderDebugRecords();
    chatScrollDebugBottom();
  }
  if(tab==='trim'){chatSelectTrimScope('window');chatRenderTrimState()}
  // 打开「记忆与缓存」时现算一遍：总结是异步落地的，光靠上一次渲染的快照会看到空框。
  if(tab==='digest'||tab==='cleanup'){
    var memoryCfg=chatLoadConfig();
    chatRenderDailyDigest(memoryCfg);
    chatRenderAutoCleanState(memoryCfg);
  }
}
document.addEventListener('click',function(e){
  if(!e.target||!e.target.closest)return;
  if(e.target.closest('.chat-plus-btn')||e.target.closest('.chat-plus-panel')){
    return;
  }
  var plus=document.getElementById('chat-plus-panel');
  if(plus&&plus.classList.contains('open')){
    chatTogglePlus(false);
  }
  var thumb=e.target.closest('.chat-image-thumb.viewable');
  if(thumb){
    var img=thumb.querySelector('img');
    if(img)chatOpenImageViewer(img.currentSrc||img.src,img.alt||thumb.title||'原图');
    return;
  }
  var cb=e.target.closest('.cb-copy');
  if(cb){var code=cb.closest('.cb')?cb.closest('.cb').querySelector('pre code'):null;if(code){chatCopyText(code.textContent);cb.textContent='已复制';setTimeout(function(){cb.textContent='复制'},1200)}return;}
  var debugCopy=e.target.closest('.chat-debug-copy');
  if(debugCopy){
    e.preventDefault();
    e.stopPropagation();
    if(debugCopy.__copyBusy)return;
    var debugIndex=Number(debugCopy.getAttribute('data-debug-copy-index'));
    var debugRecord=Number.isInteger(debugIndex)?chatDebugRecords[debugIndex]:null;
    if(!debugRecord)return;
    debugCopy.__copyBusy=true;
    ckCopyText(chatDebugLine(debugRecord)).then(function(copied){
      if(!document.contains(debugCopy))return;
      debugCopy.classList.toggle('copied',!!copied);
      debugCopy.setAttribute('aria-label',copied?'已复制调试模块':'复制失败');
      debugCopy.setAttribute('title',copied?'已复制调试模块':'复制失败');
      setTimeout(function(){
        if(!document.contains(debugCopy))return;
        debugCopy.classList.remove('copied');
        debugCopy.setAttribute('aria-label','复制此调试模块');
        debugCopy.setAttribute('title','复制此调试模块');
        debugCopy.__copyBusy=false;
      },1200);
    });
    return;
  }
  var fileCopy=e.target.closest('.chat-file-copy');
  if(fileCopy){
    e.preventDefault();
    e.stopPropagation();
    var card=fileCopy.closest('.chat-file-card');
    var content=chatFileCardContent(card);
    ckCopyText(content).then(function(copied){
      if(!document.contains(fileCopy))return;
      if(copied){fileCopy.textContent='已复制';setTimeout(function(){if(document.contains(fileCopy))fileCopy.textContent='复制'},1200)}
      else toast('复制失败');
    });
    return;
  }
  var fileToggle=e.target.closest('.chat-file-toggle');
  if(fileToggle){
    var fileCard=fileToggle.closest('.chat-file-card');
    if(!fileCard)return;
    var open=!fileCard.classList.contains('open');
    fileCard.classList.toggle('open',open);
    fileToggle.setAttribute('aria-expanded',open?'true':'false');
    var contentBox=fileCard.querySelector('.chat-file-content');
    if(contentBox)contentBox.hidden=!open;
    return;
  }
  var rh=e.target.closest('.chat-recall-head');
  if(rh&&rh.parentNode){rh.parentNode.classList.toggle('open');return;}
  var th=e.target.closest('.chat-thinking-head');
  if(th&&th.parentNode){th.parentNode.classList.toggle('open');th.setAttribute('aria-expanded',th.parentNode.classList.contains('open')?'true':'false');return;}
  var rvb=e.target.closest('.chat-reply-variant-btn');
  if(rvb){
    chatSwitchReplyVariant(parseInt(rvb.getAttribute('data-i'),10),Number(rvb.getAttribute('data-dir')||0)||0);
    return;
  }
  var vb=e.target.closest('.chat-version-btn');
  if(vb){
    var vi=parseInt(vb.getAttribute('data-i'),10);
    var dir=Number(vb.getAttribute('data-dir')||0)||0;
    chatSwitchMessageVersion(vi,dir);
    return;
  }
  var pendingBubble=e.target.closest('.chat-bubble.pending');
  if(pendingBubble){
    if(Date.now()<chatPendingSuppressClickUntil)return;
    chatStartEditMessage(parseInt(pendingBubble.getAttribute('data-i'),10));
    return;
  }
  var thinkingCopy=e.target.closest('.chat-thinking-copy');
  if(thinkingCopy){
    var ti=parseInt(thinkingCopy.getAttribute('data-i'),10);
    var tText=chatMessageThinkingText(chatMessages[ti]);
    if(tText)chatCopyText(tText);
    else toast('这条没有思考链');
    return;
  }
  var act=e.target.closest('.chat-msg-act,.chat-user-regen,.chat-user-retry');
  if(act){
    var i=parseInt(act.getAttribute('data-i'),10);
    var a=act.getAttribute('data-act');
    if(a==='copy'&&chatMessages[i])chatCopyText(chatMessageCopyText(chatMessages[i]));
    if(a==='regen')chatRegenerateFromUser(i);
    if(a==='retry')chatRetryFailedUser(i);
    if(a==='subscription'&&typeof ckOpenSubscription==='function')ckOpenSubscription();
    return;
  }
});
document.addEventListener('dblclick',function(e){
  if(!e.target||!e.target.closest)return;
  if(e.target.closest('button,.chat-recall,.chat-thinking,.cb,.chat-file-card'))return;
  var bubble=e.target.closest('.chat-bubble');
  if(!bubble)return;
  var i=parseInt(bubble.getAttribute('data-i'),10);
  chatStartEditMessage(i);
});
function chatEditPointerInside(target){
  if(!target||!target.closest)return false;
  return !!target.closest('#chat-input,#chat-edit-actions,#chat-edit-images,#chat-draft-files,#chat-send-btn,#chat-plus-btn,#chat-plus-panel,#chat-image-input,#chat-camera-input,#chat-file-input');
}
document.addEventListener('pointerdown',function(e){
  if(chatEditingIndex<0||!e.target)return;
  if(chatEditPointerInside(e.target))return;
  chatCancelEdit();
},true);
document.addEventListener('keydown',function(e){
  if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.closest){
    var thumb=e.target.closest('.chat-image-thumb.viewable');
    if(thumb){
      var img=thumb.querySelector('img');
      if(img){
        e.preventDefault();
        chatOpenImageViewer(img.currentSrc||img.src,img.alt||thumb.title||'原图');
      }
      return;
    }
  }
  if(e.key!=='Escape')return;
  var viewer=document.getElementById('chat-image-viewer');
  if(viewer&&!viewer.hidden){
    e.preventDefault();
    chatCloseImageViewer();
    return;
  }
  if(chatEditingIndex>=0){
    e.preventDefault();
    e.stopPropagation();
    chatCancelEdit();
    return;
  }
  if(document.querySelector('.chat-settings.open')){
    e.preventDefault();
    chatToggleSettings(false);
    return;
  }
  if(document.body.classList.contains('drawer-open')){
    e.preventDefault();
    closeSidebar();
    return;
  }
  chatToggleSessions(false,true);
  chatTogglePlus(false);
});
window.addEventListener('pagehide',function(){if(chatActiveRequest){chatActiveRequest.hiddenAt=Date.now();if(chatActiveRequest.checkpointReply)chatActiveRequest.checkpointReply();}chatFlushDeferredSessionSave();chatFlushDebugSave()});
document.addEventListener('visibilitychange',function(){
  if(document.hidden){if(chatActiveRequest){chatActiveRequest.hiddenAt=Date.now();if(chatActiveRequest.checkpointReply)chatActiveRequest.checkpointReply();}chatFlushDeferredSessionSave();chatFlushDebugSave()}
  if(!document.hidden&&currentPanelTab==='chat'){
    chatUpdateCacheExpiryHint(true);
    // 回到前台就检查有没有"发出去了却没收到回复"的那一轮：
    // 这正是用户中途退出 CK 的那个场景，页面没被杀只是被冻结时也走这条。
    chatResumeAfterVisibility();
  }
});
window.addEventListener('pageshow',function(){
  if(currentPanelTab==='chat')chatResumeAfterVisibility();
});
function chatMessagesBox(){
  return document.getElementById('chat-messages');
}
function chatScrollJumpControls(){return document.getElementById('chat-scroll-jumps')}
function chatUpdateScrollJumpState(){var c=chatScrollJumpControls(),b=chatMessagesBox();if(!c||!b)return;var t=c.querySelector('[data-chat-scroll-edge="top"]'),d=c.querySelector('[data-chat-scroll-edge="bottom"]');if(t)t.disabled=b.scrollTop<=2&&chatHistoryRange().start===0;if(d)d.disabled=b.scrollHeight-b.scrollTop-b.clientHeight<=2&&chatHistoryRange().end===chatMessages.length}
function chatHideScrollJumps(){var c=chatScrollJumpControls();if(!c)return;if(c.contains(document.activeElement)&&document.activeElement.blur)document.activeElement.blur();c.classList.remove('show');c.setAttribute('aria-hidden','true')}
function chatScheduleScrollJumpHide(){if(chatScrollJumpTimer)clearTimeout(chatScrollJumpTimer);chatScrollJumpTimer=setTimeout(chatHideScrollJumps,CHAT_SCROLL_JUMP_VISIBLE_MS)}
function chatRevealScrollJumps(){if(!document.body.classList.contains('chat-active'))return;var c=chatScrollJumpControls();if(!c)return;c.classList.add('show');c.setAttribute('aria-hidden','false');chatUpdateScrollJumpState();chatScheduleScrollJumpHide()}
function chatMarkScrollJumpManualIntent(){chatScrollJumpManualUntil=Date.now()+CHAT_SCROLL_JUMP_INTENT_MS}
function chatHasScrollJumpManualIntent(){return chatScrollJumpManualUntil>=Date.now()}
function chatBeginScrollJumpPointer(e){if(e&&e.button!==undefined&&e.button!==0)return;chatScrollJumpPointerActive=true;chatScrollJumpPointerX=Number(e&&e.clientX)||0;chatScrollJumpPointerY=Number(e&&e.clientY)||0}
function chatContinueScrollJumpPointer(e){if(!chatScrollJumpPointerActive)return;var x=Number(e&&e.clientX)||0,y=Number(e&&e.clientY)||0;if(Math.abs(x-chatScrollJumpPointerX)<3&&Math.abs(y-chatScrollJumpPointerY)<3)return;chatScrollJumpPointerX=x;chatScrollJumpPointerY=y;chatMarkScrollJumpManualIntent();if(e.pointerType==='mouse')chatPauseMessagesFollow()}
function chatEndScrollJumpPointer(){chatScrollJumpPointerActive=false}
function chatJumpToEdge(edge,event){
  if(event)event.preventDefault();var b=chatMessagesBox();if(!b)return;
  chatScrollJumpManualUntil=0;chatHistoryReset(edge);
  chatRenderMessages({respectUserScroll:true,preservePosition:true});
  chatMessagesFollowPaused=edge==='top';
  var scrollEpoch=++chatMessagesScrollEpoch;
  // Direct placement remains reliable across thousands of virtualized rows.
  b.style.setProperty('scroll-behavior','auto','important');
  b.scrollTop=edge==='top'?0:b.scrollHeight;
  requestAnimationFrame(function(){if(scrollEpoch===chatMessagesScrollEpoch)b.scrollTop=edge==='top'?0:b.scrollHeight;b.style.removeProperty('scroll-behavior');chatUpdateScrollJumpState()});
  if(edge!=='top')chatSetNewMessageHint(false);chatRevealScrollJumps();
}
function chatAttachScrollJumpControls(){var c=chatScrollJumpControls(),b=chatMessagesBox();if(!c||!b||c.__ckAttached)return;c.__ckAttached=true;b.addEventListener('wheel',chatMarkScrollJumpManualIntent,{passive:true});b.addEventListener('touchmove',chatMarkScrollJumpManualIntent,{passive:true});b.addEventListener('pointerdown',chatBeginScrollJumpPointer,{passive:true});window.addEventListener('pointermove',chatContinueScrollJumpPointer,{passive:true});window.addEventListener('pointerup',chatEndScrollJumpPointer,{passive:true});window.addEventListener('pointercancel',chatEndScrollJumpPointer,{passive:true})}
function ckPrefersReducedMotion(){
  return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function chatIsMessagesNearBottom(threshold){
  var box=chatMessagesBox();
  if(!box)return true;
  var gap=box.scrollHeight-box.scrollTop-box.clientHeight;
  return gap<=((typeof threshold==='number')?threshold:CHAT_BOTTOM_THRESHOLD);
}
function chatShouldFollowMessages(){
  return !chatMessagesFollowPaused&&chatIsMessagesNearBottom()&&chatHistoryRange().end===chatMessages.length;
}
function chatIsMessagesAtLatest(){return chatIsMessagesNearBottom(4)&&chatHistoryRange().end===chatMessages.length;}
function chatPauseMessagesFollow(){
  var wasPaused=chatMessagesFollowPaused;
  chatMessagesFollowPaused=true;
  chatMessagesScrollEpoch++;
  var box=chatMessagesBox();
  // Cancel an in-flight smooth scroll before the user's wheel/touch takes effect.
  if(!wasPaused&&box&&box.scrollTo)box.scrollTo({top:box.scrollTop,behavior:'instant'});
}
function chatSetNewMessageHint(show){
  show=!!show&&!chatIsMessagesAtLatest();
  chatNewMessageHintVisible=!!show;
  var tip=document.getElementById('chat-new-message-tip');
  if(!tip)return;
  tip.hidden=!show;
  tip.classList.toggle('show',!!show);
  tip.setAttribute('aria-hidden',show?'false':'true');
}
function chatHandleMessagesScroll(){
  var box=chatMessagesBox();
  if(box){
    var previous=box.__ckLastScrollTop;
    var atBottom=chatIsMessagesAtLatest();
    var nearBottom=chatIsMessagesNearBottom()&&chatHistoryRange().end===chatMessages.length;
    if(typeof previous==='number'&&box.scrollTop<previous-1&&!atBottom)chatPauseMessagesFollow();
    if(nearBottom&&typeof previous==='number'&&box.scrollTop>previous&&chatHasScrollJumpManualIntent())chatMessagesFollowPaused=false;
    box.__ckLastScrollTop=box.scrollTop;
  }
  if(box&&chatHasScrollJumpManualIntent()){
    if(box.scrollTop<160)chatHistoryLoad('before');
    else if(box.scrollHeight-box.scrollTop-box.clientHeight<160)chatHistoryLoad('after');
  }
  if(chatIsMessagesAtLatest())chatSetNewMessageHint(false);
  if(chatHasScrollJumpManualIntent())chatRevealScrollJumps();else chatUpdateScrollJumpState();
}
function chatAttachMessagesScroll(){
  var box=chatMessagesBox();
  if(!box||box.__ckMessagesScrollAttached)return;
  box.__ckMessagesScrollAttached=true;
  box.__ckLastScrollTop=box.scrollTop;
  box.addEventListener('wheel',function(e){
    if(e.ctrlKey)return;
    chatMarkScrollJumpManualIntent();
    if(e.deltaY<0)chatPauseMessagesFollow();
  },{passive:true});
  var touchY=null;
  box.addEventListener('touchstart',function(e){touchY=e.touches.length===1?e.touches[0].clientY:null},{passive:true});
  box.addEventListener('touchmove',function(e){
    if(touchY===null||e.touches.length!==1)return;
    var y=e.touches[0].clientY;
    chatMarkScrollJumpManualIntent();
    if(y>touchY)chatPauseMessagesFollow();
    touchY=y;
  },{passive:true});
  box.addEventListener('touchend',function(){touchY=null},{passive:true});
  box.addEventListener('touchcancel',function(){touchY=null},{passive:true});
  box.addEventListener('keydown',function(e){
    if(e.defaultPrevented||e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    if(['ArrowUp','PageUp','Home','ArrowDown','PageDown','End',' '].indexOf(e.key)<0)return;
    chatMarkScrollJumpManualIntent();
    if(['ArrowUp','PageUp','Home'].indexOf(e.key)>=0||(e.key===' '&&e.shiftKey))chatPauseMessagesFollow();
  });
  // Scrollbar dragging and selection must be able to interrupt a queued frame too.
  box.addEventListener('pointerdown',function(e){
    if(e.pointerType==='mouse'&&e.button===0&&e.clientX>=box.getBoundingClientRect().right-Math.max(12,box.offsetWidth-box.clientWidth)){chatMarkScrollJumpManualIntent();chatPauseMessagesFollow();}
  },{passive:true});
  box.addEventListener('scroll',chatHandleMessagesScroll,{passive:true});
  box.addEventListener('load',function(){chatSetNewMessageHint(chatNewMessageHintVisible)},true);
}
function chatFollowMessagesBottom(shouldStick,instant,showHint){
  if(shouldStick&&!chatMessagesFollowPaused){
    chatScrollMessagesBottom(instant,true);
    return true;
  }
  if(showHint)chatSetNewMessageHint(true);
  return false;
}
function chatJumpToLatest(){
  chatJumpToEdge('bottom');
}
function chatCaptureOpenAuxBlocks(box){
  var state={};
  if(!box)return state;
  Array.prototype.slice.call(box.querySelectorAll('.chat-msg-row[data-chat-index]')).forEach(function(row){
    var index=row.getAttribute('data-chat-index');
    if(index===null||index==='')return;
    var thinking=row.querySelector('.chat-thinking.open');
    var recall=row.querySelector('.chat-recall.open');
    if(thinking||recall)state[index]={thinking:!!thinking,recall:!!recall};
  });
  return state;
}
function chatRestoreOpenAuxBlocks(box,state){
  if(!box||!state)return;
  Object.keys(state).forEach(function(index){
    var row=box.querySelector('.chat-msg-row[data-chat-index="'+index.replace(/"/g,'')+'"]');
    if(!row)return;
    var saved=state[index]||{};
    var thinking=row.querySelector('.chat-thinking');
    var recall=row.querySelector('.chat-recall');
    if(thinking)thinking.classList.toggle('open',saved.thinking===true);
    if(recall)recall.classList.toggle('open',saved.recall===true);
  });
}
function chatRenderMessages(opts){
  opts=opts||{};
  chatRenderCurrentThinking();
  var box=chatMessagesBox();
  if(!box)return;
  chatAttachPendingGestures();
  var openAuxBlocks=chatCaptureOpenAuxBlocks(box);
  var respectUserScroll=opts.respectUserScroll===true;
  var shouldStick=opts.preservePosition!==true&&(!respectUserScroll||chatShouldFollowMessages());
  var previousScrollTop=box.scrollTop;
  var title=document.getElementById('chat-title');
  if(title)title.textContent=chatCurrentSession().title||'聊天';
  if(!chatMessages.length){
    box.innerHTML='<div class="chat-welcome"><b>新的对话</b><p>发条消息，聊聊此刻。</p></div>';
    chatRenderPendingBar();
    chatSetNewMessageHint(false);
    chatScrollMessagesBottom(true);
    return;
  }
  chatEnsureCacheExpiryNotice();
  if((!respectUserScroll||opts.newMessage&&shouldStick)&&opts.preservePosition!==true)chatHistoryReset();
  var visible=chatHistoryRange();
  chatActionSyncTurn();
  var existing=Array.prototype.slice.call(box.children).filter(function(el){return el.classList&&el.classList.contains('chat-msg-row')});
  if(!existing.length){
    box.innerHTML=chatMessages.slice(visible.start,visible.end).map(function(m,j){return chatIsAssistantRevealPending(m)?'':chatRenderMessageRow(m,j+visible.start)}).join('');
  }else{
    var rowMap={};
    existing.forEach(function(row){
      var idx=row.getAttribute('data-chat-index');
      if(idx===null||idx===''){
        if(opts.removeEphemeral===true||!row.classList.contains('chat-ephemeral-row'))row.remove();
        return;
      }
      rowMap[idx]=row;
    });
    for(var oldIndex in rowMap){if(Number(oldIndex)<visible.start||Number(oldIndex)>=visible.end){rowMap[oldIndex].remove();delete rowMap[oldIndex]}}
    var pendingRows=[];
    for(var i=visible.start;i<visible.end;i++){
      var m=chatMessages[i];
      var row=rowMap[String(i)];
      if(chatIsAssistantRevealPending(m)||(m&&m.role==='notice'&&m.kind==='cache-expired'&&!chatShouldShowCacheExpiryNotice())){
        if(row)row.remove();
        continue;
      }
      if(!row){
        pendingRows.push(chatRenderMessageRow(m,i));
        continue;
      }
      if(pendingRows.length){row.insertAdjacentHTML('beforebegin',pendingRows.join(''));pendingRows=[];}
      var key=chatMessageRenderKey(m,i);
      if(row.getAttribute('data-chat-key')!==key||row.getAttribute('data-chat-index')!==String(i))row.outerHTML=chatRenderMessageRow(m,i);
    }
    if(pendingRows.length)box.insertAdjacentHTML('beforeend',pendingRows.join(''));
  }
  chatHistorySentinels(box);
  chatRenderReplyDraft();
  chatFinalizeRenderedAssistantWaits(box);
  chatRestoreOpenAuxBlocks(box,openAuxBlocks);
  chatRenderPendingBar();
  if(shouldStick){
    chatScrollMessagesBottom(opts.smooth!==true,respectUserScroll);
  }else{
    box.scrollTop=previousScrollTop;
    if(opts.newMessage)chatSetNewMessageHint(true);
  }
}
function chatFinalizeRenderedAssistantWaits(box){
  if(!box)return false;
  var completedAt=Date.now(),changed=[];
  chatMessages.forEach(function(message,index){
    if(!message||message.role!=='assistant'||message.waitPending!==true)return;
    // 分条模式下最后一句还藏在 reveal queue 里时继续等；直到它真的进入 DOM 才收口。
    if(chatIsAssistantRevealPending(message))return;
    var userSentTs=Number(message.userSentTs||0)||0;
    if(!userSentTs)return;
    message.renderCompletedTs=completedAt;
    message.waitMs=Math.max(0,completedAt-userSentTs);
    delete message.waitPending;
    changed.push(index);
  });
  changed.forEach(function(index){
    var row=box.querySelector('.chat-msg-row[data-chat-index="'+String(index)+'"]');
    if(!row)return;
    var timing=chatMessageTimingHtml(
      chatMessages[index],
      'assistant',
      chatIsMessageGroupLast(index,'assistant')
    );
    var timeEl=row.querySelector('.chat-msg-time');
    if(timeEl&&timing){
      // 只更新等待文字，保留已完成气泡的 DOM、动画状态和滚动位置。
      timeEl.outerHTML=timing;
    }else if(timing){
      // 正常新回复一定已有时间节点；异常旧 DOM 才走完整行兜底。
      row.outerHTML=chatRenderMessageRow(chatMessages[index],index);
    }
  });
  if(changed.length)chatSaveLocalMessagesDeferred();
  return changed.length>0;
}
function chatMessageAnimKey(m){
  if(!m)return '';
  return String(m.role||'')+'|'+String(m.ts||0)+'|'+String(m.text||'').slice(0,48)+'|'+chatMessageImages(m).length;
}
function chatMarkMessageFresh(m){
  var key=chatMessageAnimKey(m);
  if(!key)return;
  chatFreshMessageKeys.add(key);
  setTimeout(function(){chatFreshMessageKeys.delete(key)},1200);
}
function chatScrollMessagesBottom(instant,followOnly){
  var box=chatMessagesBox();
  if(!box)return;
  if(followOnly&&chatMessagesFollowPaused)return;
  if(!followOnly){chatMessagesFollowPaused=false;chatScrollJumpManualUntil=0;}
  var scrollEpoch=++chatMessagesScrollEpoch;
  chatSetNewMessageHint(false);
  function place(){
    if(scrollEpoch!==chatMessagesScrollEpoch||chatMessagesFollowPaused)return;
    var old=box.style.scrollBehavior,priority=box.style.getPropertyPriority('scroll-behavior');
    if(instant)box.style.setProperty('scroll-behavior','auto','important');
    try{
      if(!instant&&box.scrollTo)box.scrollTo({top:box.scrollHeight,behavior:'smooth'});
      else box.scrollTop=box.scrollHeight;
    }finally{
      if(instant){if(old)box.style.setProperty('scroll-behavior',old,priority);else box.style.removeProperty('scroll-behavior');}
    }
    box.__ckLastScrollTop=box.scrollTop;
  }
  place();
  requestAnimationFrame(place);
}
function chatTimeReminderContext(session,messages,pending){
  session=session||{};
  var selected=new Set(pending||[]);
  var prior=(messages||[]).filter(function(m){
    return m&&!selected.has(m)&&(m.role==='user'||m.role==='assistant')&&!m.sendFailed&&!m.inFlight;
  });
  var last=Number(session.lastChatActivityAt)||0;
  prior.forEach(function(m){last=Math.max(last,Number(m.ts)||0)});
  var count=Math.max(Number(session.timeReminderRoundCount)||0,chatAutoTrimRoundCount(prior));
  prior.forEach(function(m){count=Math.max(count,Number(m.timeReminderRound)||0)});
  var retry=(pending||[]).reduce(function(n,m){return Math.max(n,Number(m.timeReminderRound)||0)},0);
  var round=retry||count+1;
  (pending||[]).forEach(function(m){m.timeReminderRound=round});
  return {lastActivityAt:last,round:round};
}
function chatIsRealMessage(m){
  return m&&(m.role==='user'||m.role==='assistant')&&Number(m.ts||0);
}
function chatLastMessageTs(){
  for(var i=chatMessages.length-1;i>=0;i--){
    if(chatIsRealMessage(chatMessages[i]))return Number(chatMessages[i].ts)||0;
  }
  return 0;
}
function chatHasCacheNoticeAfter(ts){
  return chatMessages.some(function(m){
    return m&&m.role==='notice'&&m.kind==='cache-expired'&&Number(m.afterTs||0)===Number(ts||0);
  });
}
function chatShouldShowCacheExpiryNotice(){
  // 订阅只隐藏过期提示；实际缓存策略与历史记录保持原样。
  return !(typeof CKBackendRoute==='object'&&typeof CKBackendRoute.isSubscription==='function'&&CKBackendRoute.isSubscription());
}
function chatCacheExpiryInfo(){
  // 用当前供应商维护的策略；轮询状态未返回前不猜，避免提示错误 TTL。
  var strategy=chatCacheNoticeStrategy(chatLoadConfig()||{});
  if(!strategy)return {ttlMs:0,text:''};
  var meta=chatCacheStrategyMeta(strategy);
  if(meta&&meta.value==='prefix_24h'){
    return {ttlMs:0,text:''};
  }
  if(meta&&meta.ttl==='1h')return {ttlMs:60*60*1000,text:'缓存已连续 1h 未读取或创建，下一次会重新创建缓存'};
  var seconds=(meta&&meta.retentionSeconds)||300;
  var text='';
  if(seconds>=3600){
    var hours=Math.round(seconds/3600);
    text='已超过'+hours+'h，下一次会重新创建缓存';
  }else if(seconds>=60){
    var minutes=Math.round(seconds/60);
    text='已超过'+minutes+'min，下一次会重新创建缓存';
  }else{
    text='已超过'+seconds+'s，下一次会重新创建缓存';
  }
  return {ttlMs:seconds*1000,text:text};
}
function chatEnsureCacheExpiryNotice(){
  if(!chatShouldShowCacheExpiryNotice())return false;
  var lastTs=chatLastMessageTs();
  var info=chatCacheExpiryInfo();
  var session=chatCurrentSession();
  var cfg=chatLoadConfig()||{};
  if(
    chatCacheNoticeStrategy(cfg)==='prefix_24h'
    && chatAutoTrimConfigFrom(cfg).prefixSilent
  )return false;
  var referenceTs=chatCacheActivityReference(session,lastTs).timestamp;
  var expired=!!(info.ttlMs>0&&referenceTs&&chatMessages.length&&!chatSending&&(Date.now()-referenceTs>=info.ttlMs));
  if(!expired||chatHasCacheNoticeAfter(referenceTs))return false;
  chatInsertMessagesBeforePending([{role:'notice',kind:'cache-expired',text:info.text,ts:Date.now(),afterTs:referenceTs}]);
  chatSaveLocalMessages();
  return true;
}
function chatUpdateCacheExpiryHint(keepScroll){
  var box=document.getElementById('chat-messages');
  if(!box)return;
  if(chatIsInputActive()||chatKeyboardProtectActive())return;
  var old=box.querySelector('.chat-cache-expired-tip:not(.persisted)');
  if(old)old.remove();
  if(chatEnsureCacheExpiryNotice())chatRenderMessages({respectUserScroll:true});
}
/* ---- 助手回复的版本翻页 ---- */
// 重新生成不再把上一条答案删掉。旧答案整组存成一个版本，新答案追加成下一个版本，
// 气泡底下出现 ◂ ▸ 翻页——和用户消息双击改文案那套是一个交互。
// 存的是"整组消息"而不是一段文本：分条开着时一轮回复会拆成好几个气泡，
// 只存文本再拆一次就会和当时看到的不一样。翻页＝整组换掉。
var CHAT_REPLY_VARIANT_MAX=6;
function chatCloneReplyMessages(list){
  try{
    return JSON.parse(JSON.stringify(Array.isArray(list)?list:[]));
  }catch(e){
    return [];
  }
}
function chatAssistantGroupRange(i){
  if(!chatMessages[i]||chatMessages[i].role!=='assistant')return null;
  var start=i,end=i;
  while(start>0&&chatMessages[start-1]&&chatMessages[start-1].role==='assistant')start--;
  while(chatMessages[end+1]&&chatMessages[end+1].role==='assistant')end++;
  return {start:start,end:end};
}
function chatNormalizeReplyVariant(v){
  v=v&&typeof v==='object'?v:{};
  var messages=chatCloneReplyMessages(v.messages).filter(function(m){return m&&m.role==='assistant'});
  if(!messages.length)return null;
  messages.forEach(function(m){delete m.replyVariants;delete m.replyVariantIndex});
  return {ts:Number(v.ts)||Number(messages[0].ts)||0,messages:messages};
}
function chatStoredReplyVariants(m){
  return (Array.isArray(m&&m.replyVariants)?m.replyVariants:[]).map(chatNormalizeReplyVariant).filter(Boolean);
}
function chatReplyVariantFromMessages(list){
  return chatNormalizeReplyVariant({messages:list});
}
function chatReplyVariantInfo(i){
  var range=chatAssistantGroupRange(i);
  if(!range)return null;
  var head=chatMessages[range.start];
  var variants=chatStoredReplyVariants(head);
  if(variants.length<2)return null;
  var index=Math.max(0,Math.min(variants.length-1,Math.floor(Number(head.replyVariantIndex)||0)));
  return {range:range,head:head,variants:variants,index:index,total:variants.length};
}
// 点重新生成时先把当前这一组存下来：已经有版本记录就沿用，没有就现造第一版。
function chatCollectReplyVariants(range){
  if(!range)return [];
  var stored=chatStoredReplyVariants(chatMessages[range.start]);
  if(stored.length)return stored;
  var current=chatReplyVariantFromMessages(chatMessages.slice(range.start,range.end+1));
  return current?[current]:[];
}
function chatTrimReplyVariants(list){
  list=(list||[]).filter(Boolean);
  return list.length>CHAT_REPLY_VARIANT_MAX?list.slice(list.length-CHAT_REPLY_VARIANT_MAX):list;
}
function chatAssistantVariantSignature(m,i){
  if(!m||m.role!=='assistant')return '';
  var range=chatAssistantGroupRange(i);
  if(!range)return '';
  var head=chatMessages[range.start];
  if(!head||!Array.isArray(head.replyVariants))return '';
  return head.replyVariants.length+':'+(Math.floor(Number(head.replyVariantIndex)||0));
}
function chatReplyVariantNavHtml(i){
  var info=chatReplyVariantInfo(i);
  if(!info)return '';
  var prevDisabled=info.index<=0?' disabled aria-disabled="true"':'';
  var nextDisabled=info.index>=info.total-1?' disabled aria-disabled="true"':'';
  return '<div class="chat-version-nav assistant" aria-label="回复版本">'+
    '<button class="chat-version-btn chat-reply-variant-btn" type="button" data-i="'+i+'" data-dir="-1" title="上一版回复"'+prevDisabled+'>◂</button>'+
    '<span>'+esc(String(info.index+1))+'/'+esc(String(info.total))+'</span>'+
    '<button class="chat-version-btn chat-reply-variant-btn" type="button" data-i="'+i+'" data-dir="1" title="下一版回复"'+nextDisabled+'>▸</button>'+
    '</div>';
}
function chatSwitchReplyVariant(i,dir){
  if(chatSending)return;
  if(chatEditingIndex>=0)chatCancelEdit();
  var info=chatReplyVariantInfo(i);
  if(!info)return;
  var target=Math.max(0,Math.min(info.total-1,info.index+(Number(dir)||0)));
  if(target===info.index)return;
  var replacement=chatCloneReplyMessages(info.variants[target].messages);
  if(!replacement.length)return;
  // 时间戳和 turnId 一律沿用"当前这一组"的：换的是这一轮的答案，不是插了一段旧对话。
  // 不改的话轮次分组（chat-history 按 turnId 数轮）和时间顺序都会错。
  var oldGroup=chatMessages.slice(info.range.start,info.range.end+1);
  var turnId=String((oldGroup[0]&&oldGroup[0].turnId)||'');
  var baseTs=Number(oldGroup[0]&&oldGroup[0].ts)||Date.now();
  replacement.forEach(function(msg,index){
    var old=oldGroup[index];
    msg.ts=Number(old&&old.ts)||(baseTs+index);
    if(turnId)msg.turnId=turnId;
  });
  replacement[0].replyVariants=info.variants;
  replacement[0].replyVariantIndex=target;
  Array.prototype.splice.apply(chatMessages,[info.range.start,oldGroup.length].concat(replacement));
  // 翻页把屏幕上的内容换了，隐藏的 transport 就和显示的不一致了，必须让它作废：
  // 下一轮改走 window_messages，也就是"以页面上看到的为准"重建历史，绝不会出现
  // 「显示 A、发给模型 B」。前面那些用户消息网关会按原文哈希还原成冻结版本，
  // 前缀仍然逐字一致，真正要重算的只有被换掉的这一段往后——这已经是物理下限。
  chatInvalidateTransportForEdit();
  chatSaveLocalMessages();
  chatRenderMessages({respectUserScroll:true});
}
function chatVersionNavHtml(m,i,role){
  var info=chatMessageVersionInfo(m);
  if(!info.total||info.total<=1)return '';
  var prevDisabled=info.index<=0?' disabled aria-disabled="true"':'';
  var nextDisabled=info.index>=info.total-1?' disabled aria-disabled="true"':'';
  return '<div class="chat-version-nav '+role+'" aria-label="消息历史版本">'+
    '<button class="chat-version-btn" type="button" data-i="'+i+'" data-dir="-1" title="上一版"'+prevDisabled+'>◂</button>'+
    '<span>'+esc(String(info.index+1))+'/'+esc(String(info.total))+'</span>'+
    '<button class="chat-version-btn" type="button" data-i="'+i+'" data-dir="1" title="下一版"'+nextDisabled+'>▸</button>'+
    '</div>';
}
function chatSwitchMessageVersion(i,dir){
  if(chatSending)return;
  if(chatEditingIndex>=0)chatCancelEdit();
  var m=chatMessages[i];
  if(!m||m.role==='notice')return;
  var info=chatMessageVersionInfo(m);
  if(!info.total||info.total<=1)return;
  var next=info.index+(Number(dir)||0);
  next=Math.max(0,Math.min(info.total-1,next));
  if(next===info.index)return;
  chatApplyMessageVersion(m,info.versions,next);
  chatResetUserMessageCacheState(m);
  chatInvalidateTransportForEdit();
  chatSaveLocalMessages();
  chatRenderMessages({respectUserScroll:true});
}
function chatRenderMessageRow(m,i){
  var rowAttrs=' data-chat-index="'+String(i)+'" data-chat-key="'+chatMessageRenderKey(m,i)+'"';
  if(m&&m.role==='notice'){
    if(m.kind==='cache-expired'&&!chatShouldShowCacheExpiryNotice())return '';
    var time='<div class="chat-msg-time">'+esc(chatFullTimeLabel(m.ts))+'</div>';
    return '<div class="chat-msg-row notice"'+rowAttrs+'><div class="chat-cache-expired-tip persisted">'+esc(m.text||CHAT_CACHE_NOTICE_TEXT)+'</div>'+time+'</div>';
  }
  var pending=m&&m.role==='pending_user';
  var role=(m.role==='user'||pending)?'user':(m.role==='system'?'system':'assistant');
  var assistantStopped=role==='assistant'&&!!(m&&(m.stopped===true||/^\s*(?:（已停止）|\(已停止\))/i.test(String(m.text||''))));
  var assistantError=role==='assistant'&&!assistantStopped&&!!(m&&(
    m.failed===true||m.error===true||m.is_error===true||m.status==='error'||
    /^\s*(?:请求失败|请求错误|上游模型暂时不可用)/i.test(String(m.text||''))
  ));
  var recall='';
  if(role==='assistant'&&chatShouldShowRecallBox()&&m.recall&&(m.recall.chars||m.recall.preview)){
    recall='<div class="chat-recall"><button class="chat-recall-head" type="button"><span>召回记忆'+(m.recall.chars?(' · '+m.recall.chars+' 字'):'')+'</span><span class="chev">⌄</span></button><div class="chat-recall-body">'+esc(m.recall.preview||'')+'</div></div>';
  }
   var assistantParts=role==='assistant'?chatRenderAssistantParts(m.text||'',false,m.tools,i,m.thinking,chatShouldShowNativeThinking(),m.thinkingDurationMs!==undefined?{durationMs:m.thinkingDurationMs,active:false}:null):null;
  var thinking=assistantParts?assistantParts.thinking:'';
  var inner=assistantParts?(assistantParts.toolTrace+assistantParts.body):esc(m.text||'');
  if(role==='user')inner=chatRenderUserMessageContent(m,i);
  var isGroupLast=chatIsMessageGroupLast(i,role);
  var actionMode=chatActionMode(),actionsOpen=actionMode==='high'||(actionMode==='medium'&&(chatActionOpenTurn==='all'||chatActionOpenTurn===chatActionTurnKey(i)));
  var toolButtons=role==='system'?[]:['<button class="chat-msg-act" type="button" data-act="copy" data-i="'+i+'" title="复制" aria-label="复制"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></button>'];
  if(role==='assistant'&&isGroupLast&&!assistantError&&!assistantStopped)toolButtons.push('<button class="chat-user-regen" data-act="regen" data-i="'+i+'" title="重新生成" aria-label="重新生成"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0-1.8 8M20 4v6h-6"/></svg></button>');
  var tools=toolButtons.length&&actionsOpen?'<div class="chat-msg-tools">'+toolButtons.join('')+'</div>':'';
  var userMeta=role==='user'?chatUserMessageMetaHtml(m,isGroupLast):'';
  if(role==='user'&&m.sendFailed)userMeta+=chatSendFailureHtml(m,i);
  var time=role==='assistant'?chatMessageTimingHtml(m,role,isGroupLast):'';
  var usage=(role==='assistant'&&isGroupLast)?chatAssistantUsageHtml(m):'';
  var imageCount=chatMessageImages(m).length;
  var fileCount=chatMessageFileCount(m&&m.text);
  var bubbleState=(imageCount?' has-images':'')+(fileCount?' has-files':'')+(imageCount&&!String((m&&m.text)||'').trim()?' image-only':'');
  var bubble='<div class="chat-bubble '+role+(pending?' pending':'')+bubbleState+'" data-i="'+i+'">'+inner+'</div>';
  var versionNav=pending?'':chatVersionNavHtml(m,i,role);
  // 助手这边翻的是"整轮回复的版本"（重新生成攒出来的），挂在这一组的最后一条上，
  // 和重新生成按钮同一行位置，避免用户在中间某个气泡下面找翻页。
  if(!versionNav&&role==='assistant'&&isGroupLast)versionNav=chatReplyVariantNavHtml(i);
  var animKey=chatMessageAnimKey(m);
  var fresh=chatFreshMessageKeys.has(animKey)?' chat-fresh':'';
  var staggered=chatStaggeredMessageKeys.has(animKey)?' chat-staggered':'';
  return '<div class="chat-msg-row '+role+(pending?' pending':'')+(m&&m.sendFailed?' send-failed':'')+(m&&m.sendFailed&&m.sendFailureCode?' subscription-failed':'')+(assistantError?' state-error':'')+(assistantStopped?' state-stopped':'')+fresh+staggered+'"'+rowAttrs+'>'+(role==='assistant'?recall+thinking:'')+bubble+versionNav+tools+userMeta+time+usage+'</div>';
}
// 三个显示开关（√ / 价格 / 召回记忆框）也进消息签名。渲染路径按它们决定要不要输出
// 那几个节点，签名里不带的话：关掉时靠 body 上的类还能藏住，重新打开却因为"签名没变"
// 而不重渲染，节点根本没生成过 —— 开关看起来就是单向的、开不回来。
function chatMessageDisplayGateKey(){
  return (chatShouldShowMessageStatus()?'1':'0')+
    (chatShouldShowBillingPrice()?'1':'0')+
    (chatShouldShowRecallBox()?'1':'0')+
    (chatShouldShowNativeThinking()?'1':'0')+chatActionMode()+chatActionOpenTurn;
}
function chatMessageRenderKey(m,i){
  if(!m)return 'empty-'+String(i);
  var next=chatMessages[i+1];
   var signature=[chatMessageDisplayGateKey(),chatActiveSessionId,m.role,m.ts,m.text,m.thinking,m.sendFailed,m.sendFailureCode,m.failed,m.error,m.stopped,m.status,m.cacheHit,m.cacheRead,m.cacheCreate,m.cacheState,m.cacheInputTotal,m.cacheRatio,m.waitMs,m.apiCost,m.apiCostStatus,m.apiCostCurrency,m.versionIndex,m.tkIn,m.tkOut,m.tkRead,m.tkCreate,chatAssistantVariantSignature(m,i),chatMessageImages(m).length,m.recall&&m.recall.chars,(m.tools||[]).length,next&&next.role].join('|');
  var memo=chatMessageRenderMemo.get(m);
  if(memo&&memo.signature===signature)return memo.key;
  var hash=2166136261;
  for(var n=0;n<signature.length;n++){hash^=signature.charCodeAt(n);hash=Math.imul(hash,16777619)}
  var key=(hash>>>0).toString(36);
  chatMessageRenderMemo.set(m,{signature:signature,key:key});
  return key;
}
function chatIsMessageGroupLast(i,role){
  var next=chatMessages[i+1];
  if(!next||next.role==='notice')return true;
  var nextRole=next.role==='pending_user'?'user':(next.role==='user'?'user':(next.role==='system'?'system':'assistant'));
  return nextRole!==role;
}
function chatMessageTimingHtml(m,role,showTimestamp){
  var bits=[],ts=Number(m&&m.ts)||0;
  if(ts&&showTimestamp!==false)bits.push('<span class="chat-msg-meta-time">'+esc(chatFullTimeLabel(ts))+'</span>');
  if(role==='user'){
    if(m&&m.role==='pending_user')bits.push('<span class="chat-msg-meta-pending"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.5"/><path d="M8 4v4l3 1.5"/></svg>待发送</span>');
    else if(showTimestamp!==false&&chatShouldShowMessageStatus())bits.push(chatCacheTickHtml(m));
  }else if(role==='assistant'&&showTimestamp!==false){
    var wait=chatAssistantWaitLabel(m);
    if(wait)bits.push('<span class="chat-msg-wait">'+esc(wait)+'</span>');
    var cost=chatShouldShowBillingPrice()?chatAssistantCostHtml(m):'';
    if(cost)bits.push(cost);
  }
  if(!bits.length)return '';
  var separator=role==='assistant'?'<span class="chat-msg-separator" aria-hidden="true">·</span>':'';
  return '<div class="chat-msg-time'+(role==='user'?' chat-msg-meta':'')+'">'+bits.join(separator)+'</div>';
}
function chatUserMessageMetaHtml(m,showTimestamp){
  return chatMessageTimingHtml(m,'user',showTimestamp);
}
// 用量统计那一行：日期下面一行小字，只用符号不写字。
// 符号的含义只在这一份常量里写一次，设置页那个「符号是什么意思」折叠说明直接复用它，
// 免得改了消息上的符号、说明里还是旧的。
var CHAT_USAGE_SYMBOL_ROWS=[
  ['↑','输入（未命中缓存）','这一轮真正重新计算的输入 token，按输入单价计费。'],
  ['↓','输出','这一轮模型生成的 token，按输出单价计费。'],
  ['\u26a1\ufe0e','缓存命中','从缓存里直接读到的输入 token，单价最便宜，越大越省钱。'],
  ['✚','缓存创建','这一轮新写进缓存的 token，比普通输入贵一点，下一轮才能读。'],
  ['◎','缓存命中率','缓存命中 ÷ 输入总量（输入＋命中＋创建），越高越好。']
];
function chatUsageTokenText(value){
  var n=Math.max(0,Math.round(Number(value)||0));
  return String(n);
}
function chatUsageMetricHtml(key,symbol,value,label,title){
  return '<span class="chat-usage-metric chat-usage-'+key+'" title="'+escAttr(title)+'" aria-label="'+escAttr(title)+'">'+
    '<i aria-hidden="true">'+esc(symbol)+'</i><b>'+esc(value)+'</b><em>'+esc(label)+'</em></span>';
}
function chatAssistantUsageHtml(m){
  if(!chatUsageStatsEnabled())return '';
  if(!m||m.role!=='assistant')return '';
  var input=Math.max(0,Number(m.tkIn)||0);
  var output=Math.max(0,Number(m.tkOut)||0);
  var read=Math.max(0,Number(m.tkRead)||0);
  var create=Math.max(0,Number(m.tkCreate)||0);
  if(!(input||output||read||create))return '';
  var total=Math.max(0,Number(m.tkInTotal)||0)||(input+read+create);
  var ratio=total>0?Math.round(read*1000/total)/10:0;
  var values=[
    chatUsageTokenText(input),
    chatUsageTokenText(output),
    chatUsageTokenText(read),
    chatUsageTokenText(create),
    ratio+'%'
  ];
  var titles=[
    '输入（未命中缓存）','输出','缓存命中','缓存创建',
    '缓存命中率（命中 ÷ 输入总量 '+chatUsageTokenText(total)+'）'
  ];
  var summary='输入 '+chatUsageTokenText(input)+' · 输出 '+chatUsageTokenText(output)+' · 缓存命中 '+chatUsageTokenText(read)+
    ' · 缓存创建 '+chatUsageTokenText(create)+' · 命中率 '+ratio+'%';
  return '<div class="chat-msg-usage" role="group" aria-label="本轮用量统计：'+escAttr(summary)+'" title="'+escAttr(summary)+'">'+
    '<div class="chat-usage-core" role="group" aria-label="输入与输出">'+
      chatUsageMetricHtml('input',CHAT_USAGE_SYMBOL_ROWS[0][0],values[0],'输入',titles[0])+
      chatUsageMetricHtml('output',CHAT_USAGE_SYMBOL_ROWS[1][0],values[1],'输出',titles[1])+
    '</div><div class="chat-usage-cache" role="group" aria-label="缓存数据">'+
      chatUsageMetricHtml('read',CHAT_USAGE_SYMBOL_ROWS[2][0],values[2],'命中',titles[2])+
      chatUsageMetricHtml('create',CHAT_USAGE_SYMBOL_ROWS[3][0],values[3],'创建',titles[3])+
      chatUsageMetricHtml('ratio',CHAT_USAGE_SYMBOL_ROWS[4][0],values[4],'命中率',titles[4])+
    '</div></div>';
}
function chatCacheTickHtml(m){
  var state=String((m&&m.cacheState)||((m&&m.cacheHit)?'full':'sent'));
  var hit=state==='full'||state==='partial';
  var read=Math.max(0,Number(m&&m.cacheRead)||0);
  var create=Math.max(0,Number(m&&m.cacheCreate)||0);
  var total=Math.max(0,Number(m&&m.cacheInputTotal)||0);
  var ratio=Math.max(0,Math.min(100,Number(m&&m.cacheRatio)||0));
  var titles={
    full:'湖蓝双对号：缓存命中，新建较少',
    partial:'青绿双对号：部分缓存命中，新建较多',
    created:'藤紫单对号：已创建缓存，后续符合条件时可复用',
    below_minimum:'琥珀单对号：输入不足约 4096 tokens，可能未达到缓存门槛',
    miss:'莓红单对号：本轮未读取，也未创建缓存',
    sent:'雾灰单对号：暂无缓存数据'
  };
  var title=titles[state]||titles.sent;
  if(hit)title+='｜读取 '+Math.round(read)+'｜创建 '+Math.round(create)+'｜读取占比 '+Math.round(ratio)+'%';
  else if(state==='created')title+='｜创建 '+Math.round(create);
  else if(state==='below_minimum')title+='｜输入总量 '+Math.round(total);
  var one='<path d="m3 8 3 3 8-8"></path>';
  var two='<path d="m1 8 3 3 8-8m-3 8 8-8"></path>';
  return '<span class="chat-cache-tick '+(hit?'hit ':'')+esc(state)+'" title="'+esc(title)+'" aria-label="'+esc(title)+'"><svg viewBox="0 0 '+(hit?'18':'15')+' 14" focusable="false" aria-hidden="true">'+(hit?two:one)+'</svg></span>';
}
function chatUsageCacheRead(usage){
  return chatUsageNumber(usage,[
    'cache_read_input_tokens',
    'cache_hit_input_tokens',
    'cache_read_tokens',
    'cache_read',
    'cached_input_tokens',
    'cached_tokens',
    'cacheReadInputTokens',
    'cacheHitInputTokens',
    'cacheReadTokens',
    'cacheRead',
    'cachedInputTokens',
    'cachedTokens',
    'prompt_tokens_details.cached_tokens',
    'input_tokens_details.cached_tokens',
    'input_token_details.cache_read_input_tokens',
    'input_token_details.cache_read_tokens',
    'input_token_details.cache_read'
  ]);
}
function chatUsageCacheCreate(usage){
  var total=chatUsageNumber(usage,[
    'cache_creation_input_tokens',
    'cache_creation_tokens',
    'cache_creation',
    'cache_create_input_tokens',
    'cache_create_tokens',
    'cacheCreateInputTokens',
    'cacheCreationInputTokens',
    'cacheCreateTokens',
    'cacheCreationTokens',
    'cacheCreate',
    'cacheCreation'
  ]);
  return total||chatUsageCacheCreate5m(usage)+chatUsageCacheCreate1h(usage);
}
function chatUsageCacheCreate5m(usage){
  return chatUsageNumber(usage,[
    'cache_creation_5m_input_tokens',
    'cacheCreation5mInputTokens',
    'cache_creation.ephemeral_5m_input_tokens'
  ]);
}
function chatUsageCacheCreate1h(usage){
  return chatUsageNumber(usage,[
    'cache_creation_1h_input_tokens',
    'cacheCreation1hInputTokens',
    'cache_creation.ephemeral_1h_input_tokens'
  ]);
}
function chatCaptureCacheLifecycle(usage,session,at){
  if(!CHAT_HISTORY_TOOLS)return null;
  var lifecycle=CHAT_HISTORY_TOOLS.cacheLifecycle(usage||{});
  session=session||chatCurrentSession();
  if(!session)return lifecycle;
  var changed=false;
  var now=Number(at)||Date.now();
  if(lifecycle.read>0){
    session.cacheLastReadAt=Math.max(Number(session.cacheLastReadAt)||0,now);
    session.cacheLastReadTokens=lifecycle.read;
    changed=true;
  }
  if(lifecycle.fullCreate&&now>(Number(session.cacheFullCreatedAt)||0)){
    session.cacheFullCreatedAt=Math.max(Number(session.cacheFullCreatedAt)||0,now);
    session.cacheFullCreateTokens=lifecycle.create;
    session.cacheGeneration=(Number(session.cacheGeneration||0)||0)+1;
    changed=true;
  }
  if(changed){
    session.updated=Math.max(Number(session.updated)||0,now);
    chatSaveSessions();
    chatRenderTrimState(chatLoadConfig());
  }
  return lifecycle;
}
function chatUsageCacheHit(usage){
  if(chatUsageCacheRead(usage)>0)return true;
  if(chatUsageNumber(usage,[
    'cache_hit_rounds',
    'cache_hits',
    'cacheHitRounds',
    'cacheHits',
    'hit_rounds',
    'hitRounds'
  ])>0)return true;
  return chatUsageFlag(usage,[
    'cache_hit',
    'cacheHit',
    'cached',
    'cache_matched',
    'cacheMatched',
    'prompt_cache_hit',
    'promptCacheHit'
  ]);
}
function chatMessageBubbleByIndex(i){
  var box=chatMessagesBox();
  if(!box)return null;
  return box.querySelector('.chat-bubble.user[data-i="'+String(i).replace(/"/g,'')+'"]');
}
function chatApplyCacheTick(userIndex,usage,userBubble){
  if(userIndex<0||!chatMessages[userIndex]||chatMessages[userIndex].role!=='user')return;
  var read=chatUsageCacheRead(usage);
  var create=chatUsageCacheCreate(usage);
  var total=chatUsageInputTotal(usage);
  var ratio=total>0?Math.max(0,Math.min(100,read*100/total)):0;
  var state=(total>0||read>0||create>0)?'miss':'sent';
  if(read>0){
    state=create<=Math.max(256,total*.1)?'full':'partial';
  }else if(create>0){
    state='created';
  }else if(total>0&&total<4096){
    state='below_minimum';
  }
  chatMessages[userIndex].cacheHit=read>0||chatUsageCacheHit(usage);
  chatMessages[userIndex].cacheRead=read;
  chatMessages[userIndex].cacheCreate=create;
  chatMessages[userIndex].cacheInputTotal=total;
  chatMessages[userIndex].cacheRatio=ratio;
  chatMessages[userIndex].cacheState=state;
  if(!userBubble)userBubble=chatMessageBubbleByIndex(userIndex);
  if(userBubble&&chatShouldShowMessageStatus()){
    var row=userBubble.closest?userBubble.closest('.chat-msg-row.user'):null;
    (row||userBubble).querySelectorAll('.chat-cache-tick').forEach(function(old){old.remove()});
    var meta=row?row.querySelector('.chat-msg-meta'):userBubble.querySelector('.chat-msg-meta');
    if(!meta){
      meta=document.createElement('div');
      meta.className='chat-msg-time chat-msg-meta';
      var time=document.createElement('span');
      time.className='chat-msg-meta-time';
      time.textContent=chatFullTimeLabel(chatMessages[userIndex].ts);
      meta.appendChild(time);
    }
    if(row&&meta.parentNode!==row){
      var tools=row.querySelector('.chat-msg-tools');
      if(tools&&tools.parentNode===row)tools.insertAdjacentElement('afterend',meta);
      else userBubble.insertAdjacentElement('afterend',meta);
    }else if(!row&&!meta.parentNode){
      userBubble.appendChild(meta);
    }
    meta.insertAdjacentHTML('beforeend',chatCacheTickHtml(chatMessages[userIndex]));
  }
  chatSaveLocalMessages();
}
function chatPlaceAssistantBubbleBeforePending(bubble){
  var row=bubble&&bubble.parentNode;
  var box=chatMessagesBox();
  if(!row||!box)return;
  var firstPending=box.querySelector('.chat-msg-row.pending');
  if(firstPending)box.insertBefore(row,firstPending);
  else box.appendChild(row);
}
function chatAddBubble(role,text,persist){
  var box=document.getElementById('chat-messages');
  if(!box)return null;
  var shouldStick=chatShouldFollowMessages();
  if(box.querySelector('.empty-state')||box.querySelector('.chat-welcome'))box.innerHTML='';
  var tip=box.querySelector('.chat-cache-expired-tip:not(.persisted)');
  if(tip)tip.remove();
  var ts=Date.now();
  var row=document.createElement('div');
  row.className='chat-msg-row '+role+' chat-fresh';
  if(!persist)row.classList.add('chat-ephemeral-row');
  if(role==='assistant'&&!text)row.classList.add('streaming-empty-row');
  var el=document.createElement('div');
  el.className='chat-bubble '+role;
  if(role==='user'){
    el.innerHTML=chatRenderUserMessageContent({role:'user',text:text||'',images:[],cacheHit:false,ts:ts});
  }else{
    el.textContent=text||'';
    if(role==='assistant'&&!text){
      el.classList.add('streaming-empty');
      el.innerHTML='';
    }
  }
  row.appendChild(el);
  if(role==='user'){
    var metaWrap=document.createElement('template');
    metaWrap.innerHTML=chatUserMessageMetaHtml({role:'user',text:text||'',images:[],cacheHit:false,ts:ts});
    if(metaWrap.content&&metaWrap.content.firstChild)row.appendChild(metaWrap.content.firstChild);
  }else{
    var time=document.createElement('div');
    time.className='chat-msg-time';
    time.textContent=chatFullTimeLabel(ts);
    row.appendChild(time);
  }
  if(role==='assistant')chatPlaceAssistantBubbleBeforePending(el);
  else box.appendChild(row);
  if(role==='assistant')chatFollowMessagesBottom(shouldStick,true,!!text);
  else chatScrollMessagesBottom(true);
  if(persist){
    var msg={role:role,text:text||'',ts:ts};
    if(role==='user')msg.cacheHit=false;
    chatMessages.push(msg);
    chatSaveLocalMessages();
  }
  return el;
}
function chatClearLocalMessages(){
  chatNewSession();
}
var chatNewSessionPending=false;
async function chatNewSession(){
  if(chatSending||chatNewSessionPending)return;
  chatNewSessionPending=true;
  try{
  await Promise.all([chatEnsureSessionsReady(),chatEnsureMainRouteReady()]);
  if(chatLoadConfig().newSessionDigestSyncEnabled!==false){
    if(chatTrimTransaction)await chatTrimTransaction;
  }
  chatResetSearch();
  chatFlushAssistantRevealQueue();
  var cfg=chatReadForm();
  var previousSession=chatCurrentSession();
  chatSaveWindowTrimFromConfig(cfg);
  var inheritedDigests=chatNewSessionDailyDigests(cfg,previousSession);
  cfg.sessionId=chatSessionId();
  cfg.memoryPreview='';
  chatActiveSessionId=cfg.sessionId;
  chatMessages=[];
  chatSessions.unshift({id:cfg.sessionId,title:chatDefaultWindowTitle(),messages:[],transportMessages:[],firstUserText:'',firstUserTs:0,dailyDigests:inheritedDigests,digestRollup:cfg.newSessionDigestSyncEnabled!==false?chatNormalizeDigestRollup((chatNewSessionDigestSource(cfg,previousSession)||{}).digestRollup):null,created:Date.now(),updated:Date.now()});
  document.getElementById('chat-session-id').value=cfg.sessionId;
  var memoryPack=document.getElementById('chat-memory-pack');
  if(memoryPack)memoryPack.value='';
  chatSaveConfigObject(cfg);
  chatSaveSessions();
  chatWriteForm(cfg);
  chatRenderSessions();
  chatRenderMessages();
  // 重画新窗口自己的总结；开启继承且来源为“小克”时这里会显示复制后的全部有效条目。
  chatRenderDailyDigest(cfg);
  chatDebug('debug',{session_id:cfg.sessionId,mode:'new_session',history:'empty'});
  chatUpdateRuntime(cfg);
  chatSetStatus();
  toast('已创建新会话');
  if(typeof ckRefreshSubscription==='function')ckRefreshSubscription();
  }finally{chatNewSessionPending=false}
}
async function chatRenameCurrent(){
  var s=chatCurrentSession();
  var name=await ckPromptDialog('重命名对话',s.title||'',{placeholder:'对话名称',confirmText:'保存'});
  if(name===null)return;
  s.title=(name.trim()||chatNowTitle()).slice(0,40);
  s.updated=Date.now();
  chatSaveSessions();
  chatRenderSessions();
  chatRenderMessages();
  toast('窗口已重命名');
}
function chatParseSse(buffer,onEvent){
  buffer=buffer.replace(/\r\n/g,'\n');
  var idx;
  while((idx=buffer.indexOf('\n\n'))>=0){
    var raw=buffer.slice(0,idx);
    buffer=buffer.slice(idx+2);
    var ev='message',dataLines=[];
    raw.split('\n').forEach(function(line){
      if(line.indexOf('event:')===0)ev=line.slice(6).trim();
      else if(line.indexOf('data:')===0){
        var d=line.slice(5);
        if(d.charAt(0)===' ')d=d.slice(1);
        dataLines.push(d);
      }
    });
    var data=dataLines.join('\n');
    if(data.trim()){
      if(data.trim()==='[DONE]')onEvent('done_marker',null);
      else{
        var parsed;
        try{parsed=JSON.parse(data)}
        catch(e){
          if(ev==='delta'||ev==='message')onEvent('delta',data);
          else onEvent('error',{error:String(e),raw:data});
          continue;
        }
        onEvent(ev,parsed);
      }
    }
  }
  return buffer;
}
function chatInit(){
  if(chatInitialized)return;
  if(!isPanelAuthenticated()){
    ensurePanelAuthenticated().then(chatInit);
    return;
  }
  chatInitialized=true;
  chatInitPlusPager();
  ckAttachChatSheetDismiss();
  document.addEventListener('pointerdown',chatTrackPointerIntent,{passive:true});
  document.addEventListener('touchstart',chatTrackPointerIntent,{passive:true});
  document.addEventListener('pointerdown',chatClosePlusOnOutside,{passive:true});
  document.addEventListener('touchstart',chatClosePlusOnOutside,{passive:true});
  chatLoadDebugRecords();
  chatLoadLocalMessages();
  chatWriteForm(chatLoadConfig());
  if(!apiProvidersLoaded){
    if(isPanelAuthenticated())loadApiProviders({silentAuth:true});
  }
  chatLoadWorldbooksRemote(true);
  chatRenderSessions();
  chatRenderMessages();
  chatRenderDraftImages();
  chatRenderDraftFiles();
  chatAttachMessagesScroll();
  chatAttachScrollJumpControls();
  var input=document.getElementById('chat-input');
  chatLayoutCompose();
  window.addEventListener('resize',chatHandleViewportChange);
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize',chatHandleViewportChange);
    window.visualViewport.addEventListener('scroll',chatHandleViewportChange);
  }
  if(!chatCacheTimer)chatCacheTimer=setInterval(function(){
    chatMaybeExpireNativeThinking();
    chatMaybeSyncSystemPrompt();
    chatMaybeRollDigestAtDayBoundary();
    chatUpdateCacheExpiryHint(true);
    // 1h 空闲自动截断的在线路径。函数内部自带 30s 节流和多重前置判断，
    // 不满足条件时立即返回，不会每 15 秒做重活。
    chatMaybeAutoTrimAtIdleBoundary();
    // 按轮自动清理走同一个定时器，也自带 30s 节流和前置判断。
    chatMaybeAutoClean();
  },15000);
  async function checkTrimOnWake(){if(typeof chatWakeRefresh==='function')await chatWakeRefresh();chatMaybeExpireNativeThinking();chatMaybeSyncSystemPrompt();await chatRefreshPreparedDigest(chatLoadConfig(),chatCurrentSession());await chatMaybeAutoTrimAtIdleBoundary({forceCheck:true});chatMaybeRollDigestAtDayBoundary()}
  document.addEventListener('visibilitychange',function(){if(!document.hidden)checkTrimOnWake()});
  window.addEventListener('pageshow',checkTrimOnWake);
  window.addEventListener('focus',checkTrimOnWake);
  checkTrimOnWake();
  if(input){
    chatAutosizeInput(input);
    input.addEventListener('input',function(){
      chatLastInputAt=Date.now();
      chatAutosizeInput(input);
    });
    input.addEventListener('focus',function(){
      chatInputFocused=true;
      chatLastInputAt=Date.now();
      chatKeepLatestVisible();
    });
    input.addEventListener('blur',function(){
      chatLastBlurAt=Date.now();
      chatInputFocused=false;
      setTimeout(chatMaybeRecoverInputFocus,120);
      setTimeout(function(){
        if(document.activeElement===input)return;
        var pending='';
        try{pending=sessionStorage.getItem('ck_panel_pending_reload')||''}catch(e){}
        if(pending&&!String(input.value||'').trim()){
          showPanelUpdateModal(pending);
        }
      },250);
    });
    input.addEventListener('keydown',function(e){
      if(e.key==='Enter'&&!e.shiftKey){
        e.preventDefault();
        if(chatEditingIndex>=0)chatSaveEditedMessage();
        else chatStoreDraftMessage({keepFocus:true});
      }
    });
  }
}
async function chatSendMessage(){
  if(window.ckBackendSwitchBusy){toast('正在验证并切换网关，请稍候');return;}
  chatInit();
  chatFlushAssistantRevealQueue();
  if(!chatSending&&chatHasPreviousDelivery()){
    if(!await chatRecoverBeforeSending())return;
  }
  if(chatSending){
    if(chatSendButtonCanStop())chatStopMessage();
    else chatQueueSendDuringResponse();
    return;
  }
  if(chatTrimBusy){
    toast('正在截断，请完成后再发送');
    return;
  }
  if(typeof chatAutoDigestBlockSend==='function'&&chatAutoDigestBlockSend())return;
  if(chatEditingIndex>=0){
    chatSaveEditedMessage();
    return;
  }
  var input=document.getElementById('chat-input');
  var text=(input.value||'').trim();
  if(chatImageEncodingCount>0||chatFileReadingCount>0){
    toast(chatFileReadingCount>0?'文件读取中':'图片处理中');
    return;
  }
  if(window.ckMonthly&&!ckMonthly.checkDraft())return;
  if(text||chatDraftImages.length||chatDraftFiles.length||chatPendingMessages().length||chatFailedUserMessages().length){
    var imageSnapshot=Array.isArray(chatDraftImages)?chatDraftImages.slice(0,CHAT_IMAGE_MAX_COUNT):[];
    var fileSnapshot=chatNormalizeFileList(chatDraftFiles);
    text=chatComposeFileText(text,fileSnapshot);
    if(chatEnsureCacheExpiryNotice())chatRenderMessages({respectUserScroll:true});
    var submitTs=Date.now();
    var requestState=chatBeginSendingUi();
    requestState.submitTs=submitTs;
    if(input){
      try{input.blur()}catch(e){}
      input.value='';
    }
    chatDraftImages=[];
    chatDraftFiles=[];
    if(text||imageSnapshot.length){
      var optimistic={role:'pending_user',text:text,images:imageSnapshot,ts:submitTs,pendingId:chatPendingMessageId()};
      chatMessages.push(optimistic);
      chatMarkMessageFresh(optimistic);
      var optimisticIndex=chatMessages.length-1;
      var messageBox=chatMessagesBox();
      if(messageBox&&(messageBox.querySelector('.chat-welcome')||messageBox.querySelector('.empty-state')))messageBox.innerHTML='';
      if(optimisticIndex>0)chatUpdateMessageRowOnly(optimisticIndex-1);
      chatUpdateMessageRowOnly(optimisticIndex);
      chatRenderPendingBar();
    }
    requestState.pendingMessages=chatPendingMessages().slice();
    chatDeferAfterSendPaint(function(){
      if(input)chatAutosizeInput(input);
      chatRenderDraftImages();
      chatRenderDraftFiles();
      chatScrollMessagesBottom(true);
    });
    return chatSubmitPendingMessages({
      sendingStarted:true,
      deferForPaint:true,
      inputSnapshot:true,
      preparedPending:true,
      requestState:requestState,
      submitTs:submitTs,
      extraText:'',
      draftImages:[],
      draftFiles:[]
    });
  }else{
    // 以前这里没有 else：一点反应都没有，而发送键看着还是正常的绿色，
    // 用户根本判断不出是"没东西可发"还是"面板坏了"。用户报的「点发送没有任何反应」
    // 就是这一段。真有被打断的那一轮时先去补收/标失败，让它变成可重发。
    var interrupted=chatInterruptedInFlightMessages();
    if(interrupted.length){
      chatRecoverInterruptedTurns({silent:false});
      return;
    }
    toast('没有要发送的内容');
  }
}
function chatRegenerateFromUser(i){
  if(chatSending)return;
  var m=chatMessages[i];
  if(m&&m.role==='assistant'){
    for(i=i-1;i>=0;i--){
      if(chatMessages[i]&&chatMessages[i].role==='user'){m=chatMessages[i];break;}
    }
  }
  if(!m||m.role!=='user'||!chatMessageHasContent(m))return;
  // 旧答案不删了：整组存成"上一版"带着走，新答案回来以后追加成下一版，
  // 气泡底下就出现 ◂ ▸ 翻页。这里仍然要把它从 chatMessages 里摘掉——
  // 这一轮要重发，不能把上一版答案当成历史再发给模型。
  var carry=[];
  if(chatMessages[i+1]&&chatMessages[i+1].role==='assistant'){
    carry=chatCollectReplyVariants(chatAssistantGroupRange(i+1));
  }
  chatMessages=chatMessages.slice(0,i+1);
  chatMessages[i].role='pending_user';
  chatMessages[i].regenerateRequest=true;
  chatMessages[i].regenerateCutoff=i;
  if(carry.length)chatMessages[i].replyVariantsCarry=chatTrimReplyVariants(carry).slice(-Math.max(1,CHAT_REPLY_VARIANT_MAX-1));
  // 收不到新的就保留原来存着的那份：上一次重新生成被停/失败时答案已经摘掉了，
  // 这里再删一遍就等于把旧答案彻底弄丢。
  chatMessages[i].cacheHit=false;
  delete chatMessages[i].cacheRead;
  delete chatMessages[i].cacheCreate;
  delete chatMessages[i].cacheState;
  delete chatMessages[i].cacheInputTotal;
  delete chatMessages[i].cacheRatio;
  var session=chatCurrentSession();
  session.transportMessages=[];
  session.transportUpdated=0;
  chatSaveLocalMessages();
  chatRenderMessages();
  return chatSubmitPendingMessages();
}
function chatRetryFailedUser(i){
  if(chatSending)return;
  var m=chatMessages[i];
  if(!m||m.role!=='user'||!m.sendFailed||!chatMessageHasContent(m))return;
  return chatSubmitPendingMessages();
}
async function chatSubmitPendingMessages(options){
  options=options||{};
  var requestState=options.requestState||null;
  try{
  chatInit();
  chatFlushAssistantRevealQueue();
  if(chatSending&&!options.sendingStarted){
    if(chatSendButtonCanStop())chatStopMessage();
    else chatQueueSendDuringResponse();
    return;
  }
  if(options.sendingStarted&&!requestState)requestState=chatActiveRequest;
  if(options.deferForPaint)await chatAwaitPreparation(chatYieldAfterVisualFeedback(),requestState,'等待界面响应');
  if(requestState&&requestState.stopped)return;
  var input=document.getElementById('chat-input');
  var extraText=options.inputSnapshot?String(options.extraText||'').trim():(input&&input.value||'').trim();
  var pending=chatPendingMessages();
  var failed=chatFailedUserMessages();
  var regeneratePending=pending.find(function(m){return m&&m.regenerateRequest===true});
  if(regeneratePending&&Number.isInteger(regeneratePending.regenerateCutoff)){
    var regenerateCurrentIndex=chatMessages.indexOf(regeneratePending);
    var regenerateRestoredIndex=chatMessages.findIndex(function(m){
      return m&&m!==regeneratePending&&m.role==='user'&&
        Number(m.ts||0)===Number(regeneratePending.ts||0)&&
        String(m.text||'')===String(regeneratePending.text||'')&&
        JSON.stringify(chatMessageImages(m))===JSON.stringify(chatMessageImages(regeneratePending));
    });
    var regenerateCutoff=regenerateRestoredIndex>=0
      ? regenerateRestoredIndex
      : (regenerateCurrentIndex>=0?regenerateCurrentIndex:Math.max(0,regeneratePending.regenerateCutoff));
    chatMessages=chatMessages.slice(0,regenerateCutoff).concat([regeneratePending]);
    pending=[regeneratePending];
  }
  var draftImages=options.inputSnapshot?chatNormalizeImageList(options.draftImages):chatNormalizeImageList(chatDraftImages);
  if(!options.inputSnapshot&&window.ckMonthly&&!ckMonthly.checkDraft())return;
  var draftFiles=options.inputSnapshot?chatNormalizeFileList(options.draftFiles):chatNormalizeFileList(chatDraftFiles);
  var extra=chatComposeFileText(extraText,draftFiles);
  var hasPlanned=pending.some(chatMessageHasContent)||failed.length>0||!!extra||draftImages.length>0;
  if(!hasPlanned)return;
  if(chatImageEncodingCount>0||chatFileReadingCount>0){
    toast(chatFileReadingCount>0?'文件读取中':'图片处理中');
    return;
  }
  var submitTs=Number(options.submitTs)||Date.now();
  if(extra||draftImages.length){
    if(!options.inputSnapshot){
      input.value='';
      chatAutosizeInput(input);
      chatDraftImages=[];
      chatDraftFiles=[];
      chatRenderDraftImages();
      chatRenderDraftFiles();
    }
    chatMessages.push({role:'pending_user',text:extra,images:draftImages,ts:submitTs,pendingId:chatPendingMessageId()});
  }
  var pendingBatchMessages=chatMessages.filter(function(message){
    return message&&(!options.pendingIds||options.pendingIds.indexOf(message.pendingId)>=0)&&chatMessageHasContent(message)&&(
      message.role==='pending_user'||(message.role==='user'&&message.sendFailed===true)
    );
  });
  var pendingBatch=chatPreparePendingBatch(pendingBatchMessages);
  var out=chatAddBubble('assistant','',false);
  var btn=document.getElementById('chat-send-btn');
  if(!options.sendingStarted)requestState=chatBeginSendingUi();
  if(!requestState)requestState=chatActiveRequest;
  if(requestState){
    requestState.submitTs=submitTs;
    requestState.pendingMessages=pendingBatchMessages.slice();
    requestState.out=out;
  }
  // 两项互不依赖：首次打开页面时并行准备，避免先等 IndexedDB、再等主链路配置。
  var sessionsReadyPromise=chatEnsureSessionsReady();
  var mainRouteReadyPromise=chatEnsureMainRouteReady();
  mainRouteReadyPromise.catch(function(){});
  await chatAwaitPreparation(sessionsReadyPromise,requestState,'读取会话');
  if(typeof chatWakeRefresh==='function')Promise.resolve(chatWakeRefresh()).catch(function(){});
  if(requestState&&requestState.stopped)return;
  if(chatHasPreviousDelivery()){
    if(requestState&&chatActiveRequest===requestState&&!requestState.streamStarted){
      if(out&&out.parentNode)out.parentNode.remove();
      out=null;
      chatReleaseSendingUi(requestState);
    }
    if(!await chatRecoverBeforeSending())return;
    requestState=chatBeginSendingUi();
    requestState.submitTs=submitTs;
    requestState.pendingMessages=pendingBatchMessages.slice();
  }
  chatExpireNativeThinking(chatCurrentSession());
  if(requestState){
    var requestSession=chatCurrentSession();
    requestState.transportSnapshot={
      messages:chatLimitArray((requestSession&&requestSession.transportMessages)||[],CHAT_MAX_TRANSPORT_MESSAGES),
      updated:Number(requestSession&&requestSession.transportUpdated)||0
    };
  }
  chatQueueFailedUserMessagesForRetry();
  pending=chatResolvePendingBatch(pendingBatch);
  var requestTurnId=String((pending.find(function(message){return message&&message.turnId})||{}).turnId||'')||chatConversationTurnId();
  pending.forEach(function(message){if(message)message.turnId=requestTurnId});
  if(requestState)requestState.turnId=requestTurnId;
  pending.forEach(function(m){delete m.sendFailed;delete m.sendFailureCode;delete m.failedAt;chatMarkMessageFresh(m)});
  pending.forEach(function(m){chatUpdateMessageRowOnly(chatMessages.indexOf(m))});
  chatSaveLocalMessagesDeferred();
  chatFollowMessagesBottom(chatShouldFollowMessages(),true,false);
  if(!out||!out.parentNode)out=chatAddBubble('assistant','',false);
  if(requestState)requestState.out=out;
  var route=await chatAwaitPreparation(mainRouteReadyPromise,requestState,typeof CKBackendRoute==='object'&&CKBackendRoute.isSubscription()?'检查订阅连接':'读取供应商');
  if(requestState&&requestState.stopped)return;
  if(!route||!route.ok){
    chatHandleMainRouteNotReady(route);
    pending.forEach(function(m){m.role='user';m.sendFailed=true;m.failedAt=Date.now();delete m.inFlight;delete m.inFlightAt;delete m.inFlightTurnId});
    pending.forEach(function(m){chatUpdateMessageRowOnly(chatMessages.indexOf(m))});
    chatSaveLocalMessagesDeferred();
    chatReleaseSendingUi(requestState);
    return;
  }
  var regenerateRequest=pending.some(function(m){return m&&m.regenerateRequest===true});
  var text=pending.map(function(m){return String(m.text||'').trim()}).filter(Boolean).join('\n\n');
  var currentImages=chatFlattenMessageImages(pending);
  if(!text&&!currentImages.length){
    if(out&&out.parentNode)out.parentNode.remove();
    chatReleaseSendingUi(requestState);
    return;
  }
  var cfg=chatSaveConfig(true);
  cfg=chatApplyMainRouteToConfig(cfg,route);
  chatActiveSessionId=cfg.sessionId;
  chatTogglePlus(false);
  cfg.memoryPreview='';
  var memoryPack=document.getElementById('chat-memory-pack');
  if(memoryPack)memoryPack.value='';
  chatSaveConfigObject(cfg);
  chatMaybeSyncSystemPrompt({beforeRequest:true});
  var syncedPrompts=chatLoadConfig();
  cfg.system=syncedPrompts.system;cfg.thinkingPrompt=syncedPrompts.thinkingPrompt;cfg.fakeThinkingPrompt=syncedPrompts.fakeThinkingPrompt;
  if(typeof chatScheduleNightlySync==='function')chatScheduleNightlySync();
  if(requestState&&requestState.stopped)return;
  var timeReminderContext=chatTimeReminderContext(chatCurrentSession(),chatMessages,pending);
  var trimResult=await chatAwaitPreparation(chatApplyAutoTrimForPendingBatch(cfg,pending,requestState),requestState,'准备上下文');
  var digestSync=chatDigestPendingSync(chatCurrentSession(),cfg);
  if(digestSync){digestSync.turnId=requestTurnId;chatSaveSessions();}
  if(requestState&&requestState.stopped)return;
  var windowMessagesForRequest=chatWindowContextMessages();
  var minimalClock=cfg.minimalTimeEnabled===true?new Date(submitTs+8*3600000).toISOString().slice(0,16).replace('T',' '):'';
  if(cfg.minimalTimeCleanEachRound===true){
    chatMessages.forEach(function(m){delete m.minimalTime});
    windowMessagesForRequest.forEach(function(m){delete m.minimalTime});
  }
  var userMessageIndexes=[];
  if(requestState)requestState.userMessageIndexes=userMessageIndexes;
  // 重新生成时带着走的"上一版回复"。先接过来，等新回复落地时挂到新的那一组上，
  // 翻页才有得翻。故意不在这里删：万一这次发送被停止或失败，字段还留在消息上，
  // 用户再点一次重新生成/重试时旧答案不会凭空消失。真正落地后才清。
  var carriedReplyVariants=[];
  var carriedReplyOwners=[];
  pending.forEach(function(m){
    var i=chatMessages.indexOf(m);
    if(i>=0&&m&&m.role==='pending_user'){
      m.role='user';
      m.ts=submitTs;
      if(minimalClock)m.minimalTime=minimalClock;else delete m.minimalTime;
      m.cacheHit=false;
      if(Array.isArray(m.replyVariantsCarry)&&m.replyVariantsCarry.length){
        carriedReplyVariants=m.replyVariantsCarry;
        carriedReplyOwners.push(m);
      }
      delete m.pendingId;
      delete m.regenerateRequest;
      delete m.regenerateCutoff;
      // 这一轮"已经发出去、还没拿到回复"。用户中途退出 CK 时进程会被系统直接收掉，
      // catch/finally 一行都跑不到，所以标记必须落盘：回来时靠它把这一轮认出来，
      // 先去网关补收回复，补不到就标成发送失败让它能重发。
      m.inFlight=true;
      m.inFlightAt=submitTs;
      m.inFlightTurnId=requestTurnId;
      chatMarkMessageFresh(m);
      userMessageIndexes.push(i);
    }
  });
  if(regenerateRequest)windowMessagesForRequest=chatWindowContextMessages();
  if(trimResult.trimmed){
    chatSaveLocalMessages();
    chatRenderMessages();
    out=chatAddBubble('assistant','',false);
  }else{
    userMessageIndexes.forEach(chatUpdateMessageRowOnly);
    // 这里刻意用同步保存：in_flight 标记必须先落盘。用 deferred 的话
    // requestIdleCallback 还没跑，进程被系统收掉，标记就跟着没了。
    chatSaveLocalMessages();
  }
  chatPlaceAssistantBubbleBeforePending(out);
  if(btn){btn.disabled=false;btn.textContent='停止';btn.title='停止请求';btn.classList.add('chat-stop-btn')}
  chatStreamProgressStart();
  chatSetStatus('正在请求网关...');
  chatUpdateRuntime(cfg);
  var currentSession=chatCurrentSession();
  var imageOnlySummary=currentImages.length?('[图片'+(currentImages.length>1?'x'+currentImages.length:'')+']'):'';
  var anchorText=chatEnsureSessionAnchor(text||imageOnlySummary);
  currentSession=chatCurrentSession();
  var cacheMeta=chatCacheStrategyMeta(chatEffectiveCacheStrategy(cfg));
  var cacheStrategy=cacheMeta.value;
  var recallRetention=cacheMeta.retentionSeconds;
  currentSession.systemPromptCacheStrategy=chatCacheNoticeStrategy(cfg)||'unknown';
  currentSession.systemPromptCacheRequestedAt=Date.now();
  var systemCacheTtl=chatSystemPromptCacheTtl(currentSession.systemPromptCacheStrategy);
  if(chatPollingEnabledForConfig(cfg)){
    apiPollingConfig().order.forEach(function(item){
      var provider=findLibraryProvider(item.provider_id);
      systemCacheTtl=Math.max(systemCacheTtl,chatSystemPromptCacheTtl(providerCacheStrategy(provider)||chatEffectiveCacheStrategy(cfg)));
    });
  }
  currentSession.systemPromptCacheUntil=Math.max(Number(currentSession.systemPromptCacheUntil)||0,Date.now()+systemCacheTtl);
  chatSaveSessions();
  var promptCacheTtl=cacheMeta.requestTtl!==undefined?cacheMeta.requestTtl:cacheMeta.ttl;
  var thinkingMode=chatNormalizeThinkingMode(cfg.thinkingMode,cfg.fakeThinking===true);
  var thinkingBudgetTokens=chatNormalizeThinkingBudget(cfg.thinkingBudgetTokens);
  var body={
    key:cfg.panelKey,
    session_id:cfg.sessionId,
    // 轮次 id 一起发给网关：断线补收时用它对账，避免把上一轮的旧回复当成这一轮的答案。
    turn_id:requestTurnId,
    client_sent_at:submitTs,
    execution_backend:(window.CKBackendRoute&&CKBackendRoute.current.mode==='vps')?(CKBackendRoute.current.execution||'direct_api'):'direct_api',
    text:text,
    model:cfg.model,
    provider_name:cfg.mainRouteProvider||'',
    // 供应商 ID 一起发：网关会把它原样盖回 usage，面板据此反查这一条自己维护的
    // 单价和倍率。只靠名字或地址反查会在"同站两条不同倍率"时认错人。
    provider_id:cfg.mainRouteProviderId||'',
    system:chatComposeSystemPrompt(cfg),
    worldbook_pack:chatWorldbookPack(cfg),
    worldbook_injection_position:chatNormalizeInjectionPosition(cfg.worldbookInjectionPosition,'system_tail'),
    // 注入位置不发：网关把总结固定钉在 system 最后一块，缓存断点之前。
    daily_digest_pack:chatDailyDigestPack(cfg,currentSession),
    api_base:cfg.apiBase,
    upstream_key:cfg.upstreamKey,
    last_chat_activity_at:timeReminderContext.lastActivityAt,
    time_reminder_round:timeReminderContext.round,
    nc_context_injection:cfg.ncContextInjection!==false,
    time_injection_every_rounds:chatNormalizeTimeInjectionEveryRounds(cfg.timeInjectionEveryRounds),
    minimal_time_enabled:cfg.minimalTimeEnabled===true,
    minimal_time_text:minimalClock,
    minimal_time_clean_each_round:cfg.minimalTimeCleanEachRound===true,
    backend_switch_notification:cfg.backendSwitchNotification!==false,
    retain_native_thinking_history:cfg.retainNativeThinkingHistory!==false,
    retain_pseudo_thinking_history:cfg.retainPseudoThinkingHistory!==false,
    retain_image_turn_thinking:cfg.retainImageTurnThinking===true,
    retain_recall_history:cfg.retainRecallHistory!==false,
    retain_current_time_history:cfg.retainCurrentTimeHistory!==false,
    retain_time_gap_history:cfg.retainTimeGapHistory!==false,
    retain_backend_switch_history:cfg.retainBackendSwitchHistory!==false,
    recall:cfg.recall!==false,
    recall_mode:chatNormalizeRecallMode(cfg.recallMode),
    fact_recall_mode:chatNormalizeFactRecallMode(cfg.factRecallMode),
    RECALL_MODE:chatNormalizeFactRecallMode(cfg.factRecallMode),
    recall_recent_rounds:chatNormalizeRecallRecentRounds(cfg.recallRecentRounds),
    ck_thinking_enabled:cfg.fakeThinking===true,
    ck_thinking_prompt:cfg.fakeThinking===true?chatActiveThinkingPrompt(cfg):'',
    thinking_prompt_enabled:cfg.thinkingPromptEnabled!==false,
    ck_thinking_injection_position:chatNormalizeInjectionPosition(cfg.thinkingInjectionPosition,'system_after_anchor'),
    use_mcp:cfg.useMcp===true,
    cache_strategy:cacheStrategy,
    allow_fourth_cache_breakpoint:cfg.allowFourthCacheBreakpoint===true,
    gateway_internal_retry_enabled:cfg.gatewayInternalRetryEnabled===true,
    gateway_internal_retry_max:Math.max(0,Math.min(5,Math.round(Number(cfg.gatewayInternalRetryMax)||0))),
    recall_history_retention_seconds:recallRetention,
    session_anchor:{
      first_user_text:anchorText,
      first_user_ts:currentSession.firstUserTs||0
    },
    client_cache_generation:Number(currentSession.cacheGeneration||0)||0,
    client_panel_version:CK_PANEL_VERSION,
    client_trim_diagnostic:{
      enabled:chatAutoTrimConfigFrom(cfg).enabled,
      keep:chatAutoTrimConfigFrom(cfg).keep,
      before:trimResult.before||0,after:trimResult.after||0,
      local_rounds:trimResult.localBefore||0,transport_rounds:trimResult.transportBefore||0,
      trimmed:trimResult.trimmed===true,
      reason:currentSession.digestTrimDecision&&currentSession.digestTrimDecision.reason||'',
      manual_pending:!!currentSession.digestManualTrim,
      cache_age_ms:trimResult.cacheAgeMs||0
    },
    client_cache_full_created_at:Number(currentSession.cacheFullCreatedAt||0)||0,
    client_cache_activity_at:chatCacheActivityReference(currentSession,0).timestamp||0
  };
  // Native thinking is a top-level Anthropic option. Keep it out of system/messages
  // so changing depth does not rewrite the reusable prompt-cache prefix.
  if(thinkingMode!=='off')body.thinking_mode=thinkingMode;
  if(thinkingMode==='native'||thinkingMode==='adaptive'){
    body.native_thinking_enabled=true;
    body.thinking_prompt=chatActiveThinkingPrompt(cfg);
    if(thinkingMode==='native')body.thinking_budget_tokens=thinkingBudgetTokens;
    if(thinkingMode==='adaptive')body.thinking_effort=chatNormalizeThinkingEffort(cfg.thinkingEffort);
  }
  // 轮询只发开关和配置修订。候选的地址、Key、模型一律由网关自己从已加载配置解析，
  // 浏览器里不会出现整组候选凭据。单链路字段照旧发送，网关在轮询生效时会覆盖它们。
  var pollingView=chatPollingView();
  body.chat_polling_enabled=chatPollingEnabledForConfig(cfg);
  if(body.execution_backend==='claude_code_subscription'){delete body.upstream_key;delete body.api_base;body.provider_id='claude-subscription';body.provider_name='Claude 订阅';}
  body.chat_polling_revision=String(pollingView.revision||'');
  if(trimResult.cacheBoundary||currentSession.cacheRebuildPending){
    body.cache_rebuild_boundary=String(trimResult.trigger||'manual');
  }
  if(promptCacheTtl)body.prompt_cache_ttl=promptCacheTtl;
  var requestUpstreamFormat=chatRequestUpstreamFormat(cfg,cacheStrategy);
  if(requestUpstreamFormat)body.upstream_format=requestUpstreamFormat;
  if(regenerateRequest){
    currentSession.transportMessages=[];
    currentSession.transportUpdated=0;
    chatSaveSessions();
  }
  var transportForRequest=chatLimitArray(currentSession.transportMessages||[],CHAT_MAX_TRANSPORT_MESSAGES);
  if(transportForRequest.length)body.transport_messages=transportForRequest;
  if(currentSession.transportUpdated)body.transport_updated_at=currentSession.transportUpdated;
  if(cfg.useMcp===true&&cfg.mcpUrl)body.mcp_url=cfg.mcpUrl;
  if(currentImages.length)body.images=currentImages.map(function(img){
    return {name:img.name||'图片',mime:img.mime||'',dataUrl:img.dataUrl,width:img.width||0,height:img.height||0,size:img.size||0};
  });
  // 以前这里还有一个「同窗口全量上下文」开关在把关。它已经删掉：网关每轮都回
  // transport_messages，所以从第二轮起这个分支根本走不到；真走到的时候（首轮、
  // 重新生成、截断后、切版本）另外几个条件已经各自成立，把它关掉只会让上下文变少、
  // 什么都省不了。现在的规则就一条：没有隐藏 transport 可用，就把页面上看到的
  // 这份可见历史整份发过去——发出去的永远等于屏幕上显示的。
  if(!transportForRequest.length)body.window_messages=windowMessagesForRequest;
  if(typeof chatDigestQueueForReply==='function')body.digest_queue=chatDigestQueueForReply(cfg,currentSession);
  if(!regenerateRequest&&typeof chatAutoDigestPrepareChat==='function'){
    try{
      var autoDigestChat=chatAutoDigestPrepareChat(cfg,currentSession,pending);
      if(autoDigestChat){
        body.auto_digest_seed=autoDigestChat.seed;
        if(autoDigestChat.attempt){currentSession.digestAutoArmTry=autoDigestChat.attempt;chatSaveSessions({sessionIds:[currentSession.id]});}
      }
    }catch(autoDigestError){}
  }
  body=chatLockGatewayBody(body);
  var requestBodyText=JSON.stringify(body);
  var assistantText='',nativeThinkingText='',recallInfo=null,toolEvents=[],requestUsage=null,requestCompleted=false;
  var responseUserTs=submitTs;
  chatStoreSessionRecall(cfg.sessionId,{state:cfg.recall===false?'off':'waiting',preview:'',chars:0},responseUserTs,requestTurnId);
  var firstReplyTs=0;
  var latencyTrace={
    debug_id:'',
    panel_request_started_ms:0,
    panel_response_headers_ms:0,
    panel_first_chunk_ms:0,
    panel_first_delta_ms:0,
    panel_stream_done_ms:0,
    gateway_latency:null
  };
  function recordFirstDeltaLatency(data){
    if(latencyTrace.panel_first_delta_ms)return;
    latencyTrace.panel_first_delta_ms=Date.now();
    if(data&&data.ck_latency&&typeof data.ck_latency==='object')latencyTrace.gateway_latency=data.ck_latency;
    var gateway=latencyTrace.gateway_latency||{};
    latencyTrace.debug_id=gateway.debug_id||latencyTrace.debug_id||'';
    chatDebug('latency',{
      phase:'network',
      debug_id:latencyTrace.debug_id,
      panel_request_started_ms:latencyTrace.panel_request_started_ms,
      panel_response_headers_ms:latencyTrace.panel_response_headers_ms,
      panel_first_chunk_ms:latencyTrace.panel_first_chunk_ms,
      panel_first_delta_ms:latencyTrace.panel_first_delta_ms,
      request_to_headers_ms:latencyTrace.panel_response_headers_ms-latencyTrace.panel_request_started_ms,
      headers_to_first_chunk_ms:latencyTrace.panel_first_chunk_ms-latencyTrace.panel_response_headers_ms,
      gateway_t4_to_panel_delta_ms:gateway.t4_first_panel_delta_ms!==undefined?latencyTrace.panel_first_delta_ms-Number(gateway.t4_first_panel_delta_ms):null,
      gateway_latency:gateway
    });
  }
  function markFirstReplyTs(){
    if(!firstReplyTs){
      firstReplyTs=Date.now();
    }
    return firstReplyTs;
  }
  // Native thinking and first text render on the next frame for every backend.
  // CK remains the owner of stored messages; these rows are temporary previews.
  var streamRenderRaf=0,streamRenderDirty=false,streamRenderStopped=false;
  var streamBubbles=out?[out]:[],streamShownCount=0,streamRevealTimer=0,streamNextRevealAt=0;
  var streamDraftAt=0;
  function checkpointReply(force){
    if(!force&&Date.now()-streamDraftAt<1000)return;
    streamDraftAt=Date.now();
    var queuedIds=typeof requestState!=='undefined'&&requestState&&requestState.queuedPendingIds;
    if(assistantText||nativeThinkingText||queuedIds&&queuedIds.length)chatKeepReplyDraft(chatCurrentSession(),{turn_id:requestTurnId,assistant_text:assistantText,assistant_thinking:nativeThinkingText,tools:toolEvents,usage:requestUsage,state:streamFinalMetadata?'finalizing':'running',queuedPendingIds:queuedIds?queuedIds.slice():undefined});
  }
  if(typeof requestState!=='undefined'&&requestState)requestState.checkpointReply=function(){checkpointReply(true)};
  var streamAux=null,streamFinalMetadata=false,streamFinalRenderedAt=0,streamMetadataReceivedAt=0;
  var streamPacer=chatCreateStreamPacer(),streamBodyTarget='',streamForceText=false;
  var streamReducedMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var thinkingStartedAt=0,thinkingTotalMs=0,thinkingSeen=false,thinkingTick=0,thinkingChars=0,thinkingBodyChars=0,taggedWasOpen=false;
  function thinkingTiming(){return {durationMs:thinkingTotalMs+(thinkingStartedAt?Date.now()-thinkingStartedAt:0),active:!!thinkingStartedAt};}
  function finishThinking(){if(thinkingStartedAt){thinkingTotalMs+=Date.now()-thinkingStartedAt;thinkingStartedAt=0;}}
  function trackThinking(){
    var split=chatSplitThinkingText(assistantText,{hideUnclosedThinking:true});
    var count=nativeThinkingText.length+String(split.thinking||'').length,bodyCount=String(split.text||'').length;
    if(count>thinkingChars){thinkingSeen=true;if(!thinkingStartedAt)thinkingStartedAt=Date.now();}
    if(bodyCount>thinkingBodyChars||(taggedWasOpen&&!split.unclosed))finishThinking();
    thinkingChars=count;thinkingBodyChars=bodyCount;taggedWasOpen=!!split.unclosed;
    if(thinkingStartedAt&&!thinkingTick){
      thinkingTick=setTimeout(function tick(){
        thinkingTick=0;if(streamRenderStopped)return;
        var label=streamAux&&streamAux.querySelector('.chat-thinking-label');
        if(label)label.textContent=chatThinkingCaption(thinkingTiming());
        if(thinkingStartedAt)thinkingTick=setTimeout(tick,100);
      },100);
    }
  }
  function flushStreamRender(){
    if(streamRenderStopped||!out||!out.isConnected)return;
    streamRenderDirty=false;
    var parsed=chatSplitThinkingText(assistantText,{hideUnclosedThinking:true});
    var allThinking=[nativeThinkingText,parsed.thinking].filter(Boolean).join('\n\n');
    chatRenderCurrentThinking({sessionId:cfg.sessionId,turnId:requestTurnId,text:allThinking});
    var visibleThinking=[cfg.nativeThinkingVisible===false?'':nativeThinkingText,parsed.thinking].filter(Boolean).join('\n\n');
    streamBodyTarget=String(parsed.text||'');
    var visibleBody=streamPacer.next(streamBodyTarget,Date.now(),streamForceText||streamReducedMotion);
    var splitReply=chatShouldSplitAssistantReply(visibleBody,cfg.splitAssistantReplies)&&!chatHasMarkdownTable(streamBodyTarget);
    var units=visibleBody?(splitReply?chatNaturalUnits(visibleBody).map(function(unit){return unit.text}):[visibleBody]):[];
    if(!splitReply&&units.length){
      streamShownCount=1;
      if(streamRevealTimer){clearTimeout(streamRevealTimer);streamRevealTimer=0;}
    }
    var now=Date.now();
    if(units.length&&!streamShownCount){streamShownCount=1;streamNextRevealAt=now+150;}
    if(units.length>streamShownCount&&now>=streamNextRevealAt){streamShownCount++;streamNextRevealAt=now+150;}
    if(streamForceText)streamShownCount=units.length;
    var shown=Math.min(streamShownCount,units.length);
    var shouldStick=chatShouldFollowMessages();
    if((visibleThinking||toolEvents.some(chatToolEventVisible))&&!streamAux&&out.parentNode){
      streamAux=document.createElement('div');
      streamAux.className='chat-stream-aux';
      out.parentNode.insertBefore(streamAux,out);
    }
    if(streamAux){
      var auxParts=chatRenderAssistantParts('',false,toolEvents,undefined,visibleThinking,true,thinkingSeen?thinkingTiming():null);
      chatPatchStreamMarkup(streamAux,auxParts.thinking+auxParts.toolTrace);
    }
    while(streamBubbles.length<shown){
      var row=document.createElement('div');
      row.className='chat-msg-row assistant chat-ephemeral-row';
      var bubble=document.createElement('div');bubble.className='chat-bubble assistant';
      row.appendChild(bubble);
      var stamp=document.createElement('div');stamp.className='chat-msg-time';stamp.textContent=chatFullTimeLabel(firstReplyTs||Date.now());row.appendChild(stamp);
      chatPlaceAssistantBubbleBeforePending(bubble);streamBubbles.push(bubble);
    }
    streamBubbles.forEach(function(bubble,index){
      var text=index<shown?units[index]:'';
      if(index>0&&bubble.parentNode)bubble.parentNode.hidden=index>=shown;
      bubble.classList.toggle('streaming-empty',!text);
      if(bubble.parentNode)bubble.parentNode.classList.toggle('streaming-empty-row',!text);
      if(bubble.__ckStreamText===text)return;
      bubble.__ckStreamText=text;
      var html=text?chatRenderAssistantContent(text,true,[],undefined,'',false):'';
      chatPatchStreamMarkup(bubble,html);
    });
    if(streamFinalMetadata&&visibleBody===streamBodyTarget&&shown===units.length&&shown){
      if(!streamFinalRenderedAt)streamFinalRenderedAt=Date.now();
      var last=streamBubbles[shown-1],row=last&&last.parentNode;
      if(row){
        var finalMessage={role:'assistant',ts:firstReplyTs||streamFinalRenderedAt,waitMs:Math.max(0,streamFinalRenderedAt-responseUserTs)};
        chatAttachAssistantCost(finalMessage,requestUsage);
        var footer=chatMessageTimingHtml(finalMessage,'assistant',true)+chatAssistantUsageHtml(finalMessage);
        if(row.__ckFinalFooter!==footer){
          row.querySelectorAll('.chat-msg-time,.chat-msg-usage').forEach(function(n){n.remove()});
          row.insertAdjacentHTML('beforeend',footer);row.__ckFinalFooter=footer;
          latencyTrace.panel_final_metadata_render_ms=Date.now();
          latencyTrace.metadata_to_footer_ms=Math.max(0,Date.now()-streamMetadataReceivedAt);
        }
      }
    }
    if(shown)chatRecordFirstRenderedLatency(latencyTrace);
    chatFollowMessagesBottom(shouldStick,true,true);
    if(units.length>shown&&!streamRevealTimer){
      streamRevealTimer=setTimeout(function(){streamRevealTimer=0;scheduleStreamRender();},Math.max(1,streamNextRevealAt-Date.now()));
    }
    if(visibleBody!==streamBodyTarget)scheduleStreamRender();
  }
  function scheduleStreamRender(){
    if(streamRenderStopped)return;
    streamRenderDirty=true;
    if(streamRenderRaf)return;
    streamRenderRaf=requestAnimationFrame(function(){
      streamRenderRaf=0;
      if(streamRenderDirty)flushStreamRender();
    });
  }
  function stopStreamRender(){
    finishThinking();
    if(thinkingTick){clearTimeout(thinkingTick);thinkingTick=0;}
    streamRenderStopped=true;
    if(streamRevealTimer){clearTimeout(streamRevealTimer);streamRevealTimer=0;}
    if(chatThinkingPreviewLive&&chatThinkingPreviewLive.turnId===requestTurnId)chatThinkingPreviewLive=null;
    if(streamRenderRaf){cancelAnimationFrame(streamRenderRaf);streamRenderRaf=0;}
    streamRenderDirty=false;
  }
  try{
    var requestSignal=requestState&&requestState.controller?requestState.controller.signal:undefined;
    var wireBody=requestBodyText;
    if(typeof route!=='undefined'&&route&&route.chatSync&&typeof chatPrepareChanges==='function'){
      wireBody=await chatPrepareChanges(requestBodyText,route.chatSync);
      if(requestState&&requestState.stopped)throw chatCreateAbortError();
    }
    latencyTrace.panel_request_started_ms=Date.now();
    if(requestState)requestState.streamStarted=true;
    await chatFetchWithSilentRetry(chatEndpoint(cfg),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:wireBody,
      ckNoReplay:true,
      signal:requestSignal
    },async function(resp,attemptState){
      latencyTrace.panel_response_headers_ms=Date.now();
      var bufferedSse='';
      if(!resp.body){
        var plain;
        try{plain=await resp.text()}
        catch(readError){throw chatMarkNetworkFailure(readError)}
        if(plain)chatMarkResponseReceived(requestState);
        if(chatContainsPlatformExitError(plain))throw chatCreateRequestFailure(plain,true);
        if(!String(plain||'').trim())throw chatCreateRequestFailure('上游返回了空回复',false);
        if(/text\/event-stream/i.test(resp.headers.get('Content-Type')||''))bufferedSse=plain;
        else{
        attemptState.receivedValidContent=true;
        latencyTrace.panel_first_chunk_ms=latencyTrace.panel_response_headers_ms;
        latencyTrace.panel_first_delta_ms=latencyTrace.panel_response_headers_ms;
        latencyTrace.panel_stream_done_ms=Date.now();
        assistantText=plain;
        markFirstReplyTs();
        return;
        }
      }
      var reader=resp.body?resp.body.getReader():null;
      var decoder=new TextDecoder();
      var buffer=bufferedSse;
      var beforeContentRaw='';
      var streamError=null;
      var streamCompleted=false;
      var stopReplyWatch=typeof chatStartReplyWatch==='function'?chatStartReplyWatch(requestState,cfg):function(){};
      function handleStreamEvent(ev,data){
        if(streamError||(requestState&&requestState.stopped))return;
        if(typeof chatNoteReplyProgress==='function')chatNoteReplyProgress(requestState,ev,data);
        if(ev==='reconnect')throw chatMarkNetworkFailure(new Error('正在补收已有请求'));
        if(ev==='error'){
          var streamErrorText=data&&typeof data==='object'
            ? [data.error,data.message,data.raw].filter(Boolean).join(' ')
            : String(data||'');
          if(!streamErrorText)streamErrorText=JSON.stringify(data||{});
          streamError=chatCreateRequestFailure(streamErrorText,chatContainsPlatformExitError(streamErrorText));
          if(data&&typeof data==='object'){
            streamError.chatSubscriptionCode=data.code;
            streamError.execution_backend=data.execution_backend;
          }
          return;
        }
        if(ev==='subscription_retry'){
          var retryIndex=Math.max(1,Math.min(2,Number(data&&data.retry_index)||1));
          var retryStatus='稍等重试 '+retryIndex+'/2';
          chatSetStatus(retryStatus);chatStreamProgressSet(retryStatus);
          return;
        }
        if(ev==='background_wait'){
          // The VPS has accepted this request. A lost connection must recover
          // it instead of silently dispatching another copy while it waits.
          attemptState.receivedValidContent=true;
          chatBackgroundWaitState(data);
          return;
        }
        if(ev==='reply_complete'){
          requestUsage=chatEnrichUsageRoute(data&&data.usage||{},cfg);
          streamFinalMetadata=true;streamMetadataReceivedAt=Date.now();streamForceText=true;
          finishThinking();chatStreamProgressStop();chatSetStatus('回复已生成，正在同步');checkpointReply(true);scheduleStreamRender();
          return;
        }
        if(ev==='polling'){
          chatApplyPollingLiveState(data||{});
          return;
        }
        attemptState.receivedValidContent=true;
        if(ev==='done'||ev==='done_marker'){
          streamCompleted=true;
          if(ev==='done'&&data&&data.active_memory&&data.active_memory.saved===true&&currentPanelTab==='records'&&typeof ckActiveMemoryRefresh==='function')ckActiveMemoryRefresh();
          finishThinking();
          chatStreamProgressStop();
        }
        if(ev==='delta'){
          var deltaText=typeof data==='string'?data:String((data&&data.text)||'');
          recordFirstDeltaLatency(data&&typeof data==='object'?data:null);
          if(deltaText){
            markFirstReplyTs();
            if(typeof chatUpdateWaitActions==='function')chatUpdateWaitActions('');
            chatStreamProgressSet('正在写');
          }
          assistantText+=deltaText;
          checkpointReply(false);
          trackThinking();
          if(deltaText)scheduleStreamRender();
        }else if(ev==='thinking'){
          var thinkingDelta=typeof data==='string'?data:String((data&&data.text)||'');
          if(thinkingDelta){
            nativeThinkingText+=thinkingDelta;
            checkpointReply(false);
            trackThinking();
            markFirstReplyTs();
            if(typeof chatUpdateWaitActions==='function')chatUpdateWaitActions('');
            chatStreamProgressSet('正在思考');
            scheduleStreamRender();
          }
        }else if(ev==='memory'){
          recallInfo={chars:data.memory_chars||(data.memory_pack?String(data.memory_pack).length:0),preview:String(data.memory_pack||data.memory_preview||'')};
          recallInfo.state=data.recall_error?'error':data.recall_enabled===false?'off':recallInfo.preview?'ready':'empty';
          chatStoreSessionRecall(cfg.sessionId,recallInfo,responseUserTs,requestTurnId);
          chatStreamProgressSet(recallInfo.chars?('记忆 '+recallInfo.chars+' 字 · 等待回复'):'等待回复');
          chatDebug(ev,{memory_chars:recallInfo.chars,has_memory:!!recallInfo.preview,recall_query:data.recall_query||'',debug_id:data.debug_id||'',recall_diag:data.recall_diag||{}});
        }else if(ev==='transport'){
          if(data&&data.base_count!==undefined){
            data.messages=chatRestoreTransport(data,requestBodyText);
          }
          if(data&&Array.isArray(data.messages)){
            var ts=chatCurrentSession();
            ts.transportMessages=chatLimitArray(data.messages,CHAT_MAX_TRANSPORT_MESSAGES);
            ts.transportUpdated=Date.now();
            ts.updated=Date.now();
            chatScheduleSessionSave(cfg.sessionId);
          }
        }else if(ev==='meta'||ev==='debug'||ev==='usage'||ev==='done'||ev==='tool'){
          if(ev==='meta')chatStreamProgressSet('翻记忆');
          if(ev==='meta'&&data&&data.debug_id)latencyTrace.debug_id=String(data.debug_id||'');
          if(data&&data.latency_probe&&typeof data.latency_probe==='object')latencyTrace.gateway_latency=data.latency_probe;
          if(ev==='usage')data=chatEnrichUsageRoute(data||{},cfg);
          if(ev==='done'&&data&&data.usage)data.usage=chatEnrichUsageRoute(data.usage,cfg);
          chatDebug(ev,data);
          if(ev==='tool'){
            finishThinking();
            var memoryTool=chatStreamProgressTool(data);
            if(!memoryTool)chatStreamProgressSet('工具'+(data&&data.name?('：'+data.name):''));
            if(memoryTool&&data.status==='generating'){scheduleStreamRender();return;}
            markFirstReplyTs();
            toolEvents=chatUpsertToolEvent(toolEvents,data);
            scheduleStreamRender();
          }
          if(ev==='usage'){
            requestUsage=data||{};
            chatUpdateRuntime(cfg,data||{});
            userMessageIndexes.forEach(function(idx){chatApplyCacheTick(idx,data||{},null)});
          }
          if(ev==='done'&&data&&data.usage){requestUsage=data.usage;chatUsagePayload(requestUsage).context_input_tokens=chatUsageContextInput(data);}
          if(ev==='done'){streamFinalMetadata=true;if(!streamMetadataReceivedAt)streamMetadataReceivedAt=Date.now();streamForceText=true;scheduleStreamRender();}
          if(ev==='done'&&data&&data.usage)chatUpdateRuntime(cfg,data.usage);
          if(ev==='done'&&data&&data.usage)userMessageIndexes.forEach(function(idx){chatApplyCacheTick(idx,data.usage,null)});
          if(ev==='done'){
            if(!recallInfo)chatStoreSessionRecall(cfg.sessionId,{state:cfg.recall===false?'off':'empty',preview:'',chars:0},responseUserTs,requestTurnId);
            if(chatPollingLiveState&&chatPollingEnabledForConfig(cfg)){
              chatPollingLiveState=Object.assign({},chatPollingLiveState,{state:'success'});
              apiPollingStatusState.data=chatPollingLiveState;
            }
            if(data&&data.usage&&requestState&&!requestState.cacheLifecycleCaptured){
              chatCaptureCacheLifecycle(data.usage,chatCurrentSession());
              requestState.cacheLifecycleCaptured=true;
            }
            if(data&&Array.isArray(data.transport_messages)){
              var s=chatCurrentSession();
              s.transportMessages=chatLimitArray(data.transport_messages,CHAT_MAX_TRANSPORT_MESSAGES);
              s.transportUpdated=Date.now();
              s.updated=Date.now();
              chatScheduleSessionSave(cfg.sessionId);
            }
            var completedSession=chatCurrentSession();
            if(digestSync)chatDigestConfirmSync(completedSession,cfg,digestSync.id,requestTurnId);
            completedSession.nativeThinkingSyncPending=0;
            if(completedSession.cacheRebuildPending===true){
              completedSession.cacheRebuildPending=false;
              completedSession.updated=Date.now();
              chatScheduleSessionSave(cfg.sessionId);
            }
            chatSetStatus('完成');
          }
        }
      }
      try{
      while(reader&&!streamCompleted){
        if(requestState&&requestState.stopped)throw chatCreateAbortError();
        var r;
        try{r=await chatReadStreamChunk(reader,requestSignal)}
        catch(readError){throw chatMarkNetworkFailure(readError)}
        if(r.done)break;
        if(r.value&&r.value.byteLength)chatMarkResponseReceived(requestState);
        if(!latencyTrace.panel_first_chunk_ms&&r.value&&r.value.byteLength)latencyTrace.panel_first_chunk_ms=Date.now();
        var chunk=decoder.decode(r.value,{stream:true});
        if(!attemptState.receivedValidContent)beforeContentRaw=(beforeContentRaw+chunk).slice(-4000);
        buffer+=chunk;
        // Large transport frames are progress before their final blank line.
        // SSE comments remain heartbeats, so a stalled reply can still recover.
        if(typeof chatNoteReplyProgress==='function'&&/(?:^|\n)(?:event|data):/.test(buffer))chatNoteReplyProgress(requestState,'stream_chunk');
        buffer=chatParseSse(buffer,handleStreamEvent);
        if(streamError)throw streamError;
        if(!attemptState.receivedValidContent&&chatContainsPlatformExitError(beforeContentRaw)){
          throw chatCreateRequestFailure(CHAT_PLATFORM_EXIT_ERROR,true);
        }
      }
      var tail=decoder.decode();
      if(tail){
        if(!attemptState.receivedValidContent)beforeContentRaw=(beforeContentRaw+tail).slice(-4000);
        buffer+=tail;
      }
      if(buffer.trim())chatParseSse(buffer+'\n\n',handleStreamEvent);
      if(streamError)throw streamError;
      if(!attemptState.receivedValidContent&&chatContainsPlatformExitError(beforeContentRaw)){
        throw chatCreateRequestFailure(CHAT_PLATFORM_EXIT_ERROR,true);
      }
      if(!streamCompleted)throw chatMarkNetworkFailure(new Error('回复连接提前中断，正在补收'));
      if(!assistantText.trim()&&!nativeThinkingText.trim()&&!toolEvents.length)throw chatCreateRequestFailure('上游返回了空回复',false);
      var clockSession=chatCurrentSession();
      clockSession.lastChatActivityAt=Date.now();
      clockSession.timeReminderRoundCount=Math.max(Number(clockSession.timeReminderRoundCount)||0,timeReminderContext.round);
      chatScheduleSessionSave(cfg.sessionId);
      latencyTrace.panel_stream_done_ms=Date.now();
      }finally{
        stopReplyWatch();
        if(reader){
          // done is the protocol boundary; some proxies leave HTTP open.
          // Cancellation itself must not become another completion wait.
          try{Promise.resolve(reader.cancel()).catch(function(){})}catch(e){}
          try{reader.releaseLock()}catch(e){}
        }
      }
    });
    if(requestState&&requestState.stopped)return;
    finishThinking();
    streamForceText=true;flushStreamRender();
    stopStreamRender();
    chatStreamProgressSet('整理回复');
    chatSetStatus('正在渲染回复...');
    markFirstReplyTs();
    await chatAppendAssistantReplies(assistantText||'',recallInfo,toolEvents,{splitAssistantReplies:cfg.splitAssistantReplies,alreadyShownCount:streamShownCount,renderCompletedTs:streamFinalRenderedAt,firstReplyTs:firstReplyTs,userSentTs:responseUserTs,latency:latencyTrace,usage:requestUsage,turnId:requestTurnId,replyVariants:carriedReplyVariants,thinking:nativeThinkingText,thinkingDurationMs:thinkingSeen?thinkingTotalMs:undefined,nativeThinkingVisible:cfg.nativeThinkingVisible!==false});
    // 旧版本已经挂到新回复那一组上了，用户消息上的临时字段可以清掉。
    carriedReplyOwners.forEach(function(m){delete m.replyVariantsCarry});
    chatClearInFlightMarks(userMessageIndexes);
    chatCurrentSession().replyDraft=null;chatSaveLocalMessages();
    requestCompleted=true;
    chatSetStatus('完成');
  }catch(e){
    if(requestState&&(requestState.stopped||!requestState.recovering&&chatRequestWasAborted(e,requestSignal))){
      requestState.stopped=true;
      chatFinalizeStoppedRequest(requestState);
    }else if(requestState&&requestState.recovering||e&&e.chatNetworkFailure){
      checkpointReply(true);
      chatSaveLocalMessages();chatSetStatus('连接恢复中，正在补收回复');
      chatScheduleRecovery(0);
    }else{
      checkpointReply(true);
      if(chatCurrentSession().replyDraft)chatCurrentSession().replyDraft.state='error';
      userMessageIndexes.forEach(function(idx){
        if(chatMessages[idx]){
          chatMessages[idx].sendFailed=true;
          chatMessages[idx].failedAt=Date.now();
          delete chatMessages[idx].inFlight;
          delete chatMessages[idx].inFlightAt;
          delete chatMessages[idx].inFlightTurnId;
        }
      });
      // 自动整理期间网关拒收：这一轮按普通发送失败保留，提示改为锁定说明并刷新状态。
      var autoLocked=typeof chatAutoDigestLockedError==='function'&&chatAutoDigestLockedError(e);
      var failure=autoLocked?null:chatMarkSubscriptionFailure(userMessageIndexes.map(function(idx){return chatMessages[idx]}),e,cfg);
      chatSaveLocalMessages();chatRenderMessages({respectUserScroll:true,newMessage:true});chatSetStatus(failure?failure.status:autoLocked?'自动整理中，暂不能发送':'请求失败');
      if(!failure&&!autoLocked)toast(chatFriendlyError(e),5000,{type:'error',closable:true,pauseOnHover:true});
    }
  }finally{
    stopStreamRender();
    chatRenderCurrentThinking();
    chatStreamProgressStop();
    streamBubbles.forEach(function(bubble){
      if(bubble&&bubble.parentNode&&bubble.parentNode.classList.contains('chat-ephemeral-row'))bubble.parentNode.remove();
    });
    if(out&&out.parentNode)out.parentNode.remove();
    var releasedSendingUi=chatReleaseSendingUi(requestState);
    chatRenderReplyDraft();
    if(releasedSendingUi&&!requestCompleted&&chatInterruptedInFlightMessages().length)chatSetStatus('正在补收回复');
    if(requestCompleted){
      if(releasedSendingUi)chatSendQueuedResponse(requestState);
      if(typeof chatScheduleNightlySync==='function')chatScheduleNightlySync();
      if(typeof chatAutoDigestSchedule==='function')chatAutoDigestSchedule();
      if(latencyTrace.metadata_to_footer_ms!==undefined)chatDebug('completion_render',{metadata_to_footer_ms:latencyTrace.metadata_to_footer_ms,debug_id:latencyTrace.debug_id});
      // 第 y 轮回复刚落定时立刻复核轮数上限，不必等待 15 秒定时器。
      // forceCheck 只跳过 30 秒节流，函数内部仍会检查是否真的达到上限。
      setTimeout(function(){chatMaybeAutoTrimAtIdleBoundary({forceCheck:true})},0);
      // 清理排在截断之后：先让截断决定这一轮还剩多少历史，再按最终轮数判断要不要清。
      setTimeout(function(){chatMaybeAutoClean({forceCheck:true})},0);
    }
  }
  // CK_STREAM_END: preparation guard also handles failures before streaming.
  }catch(error){
    if(requestState&&chatActiveRequest===requestState&&!requestState.stopped){
      requestState.stopped=true;
      if(requestState.controller)requestState.controller.abort();
      (requestState.pendingMessages||[]).forEach(function(message){
        if(chatMessages.indexOf(message)<0)return;
        if(message.inFlight)return;
        message.role='user';message.sendFailed=true;message.failedAt=Date.now();
      });
      chatSaveLocalMessages();chatRenderMessages({respectUserScroll:true});
      toast(chatFriendlyError(error),5000);
      if(chatInterruptedInFlightMessages().length)chatScheduleRecovery(0);
    }
  }finally{
    if(requestState&&chatActiveRequest===requestState){
      if(requestState.out&&requestState.out.parentNode)requestState.out.parentNode.remove();
      chatReleaseSendingUi(requestState);chatStreamProgressStop();
    }
  }
}
function switchPanelTab(tab,opts) {
  if(tab==='topics')tab='events';
  if(!document.getElementById('tab-'+tab))tab='chat';
  opts=opts||{};
  if(!isPanelAuthenticated()){
    ensurePanelAuthenticated().then(function(){switchPanelTab(tab,opts)});
    return;
  }
  currentPanelTab=tab;
  if(tab==='token-usage'&&typeof ckTokenUsageEnter==='function')ckTokenUsageEnter();
  else if(typeof ckTokenUsageLeave==='function')ckTokenUsageLeave();
  if(tab==='reminders'&&typeof ckRemindersEnter==='function')ckRemindersEnter();
  if(typeof memoryWorkbenchEnter==='function')memoryWorkbenchEnter(tab);
  document.body.classList.toggle('chat-active',tab==='chat');
  document.body.classList.toggle('reminders-active',tab==='reminders');
  document.querySelectorAll('.panel-tab').forEach(function(el){el.classList.remove('active')});
  document.querySelectorAll('.top-tab,.side-nav-item').forEach(function(el){
    var active=el.getAttribute('data-tab')===tab;
    el.classList.toggle('active',active);
    if(active)el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
  });
  var subTabs=document.getElementById('sub-tabs');
  if(subTabs)subTabs.style.display=(tab==='apiconfig')?'grid':'none';
  var panel=document.getElementById('tab-'+tab);
  if(panel)panel.classList.add('active');
  if(window.ckMonthly)ckMonthly.navigate(tab);
  if(window.CKMemoryReader&&typeof CKMemoryReader.navigate==='function')CKMemoryReader.navigate(tab);
  if(tab==='records'&&typeof ckActiveMemoryRefresh==='function')ckActiveMemoryRefresh();
  if(tab==='apiconfig'){
    renderApiConfig();
    if(currentApiTab==='polling')apiPollingStartStatusRealtime();
  }else{
    apiPollingStopStatusRealtime();
  }
  if(tab==='facts'){
    if(!factLibraryData)loadFactLibrary(true,true);
    else renderFactLibrary(factLibraryData);
  }
  if(tab==='status'){
    if(typeof ckStatusEnter==='function')ckStatusEnter();else{loadDailyStatus(true);startDailyStatusRealtime();}
  }else{
    stopDailyStatusRealtime();
  }
  if(tab==='chat'){
    chatInit();
  }
  if(typeof opts.restoreScroll==='number'){
    setTimeout(function(){window.scrollTo(0,opts.restoreScroll)},0);
  }else{
    window.scrollTo(0,0);
  }
  setTimeout(function(){
    ckUpdateScrollControls();
  },0);
}
var memoryRealtimeTimer=null;
var memoryLoadInFlight=false;
var MEMORY_SYNC_INTERVAL_MS=45000;
document.addEventListener('click',function(e){
  var badge=e.target.closest('.score-badge');
  if(!badge)return;
  e.stopPropagation();
  var old=document.querySelector('.score-popup');
  if(old)old.remove();
  var popup=document.createElement('div');
  popup.className='score-popup';
  popup.textContent=badge.getAttribute('data-score');
  badge.appendChild(popup);
  setTimeout(function(){popup.remove()},3000);
});

/* ===================== 页面滚动快捷键 ===================== */
var ckScrollControlsRaf=0;
function ckUpdateScrollControls(){
  var btn=document.getElementById('ck-backtop');
  if(!btn)return;
  var top=window.pageYOffset||document.documentElement.scrollTop||document.body.scrollTop||0;
  var show=!document.body.classList.contains('chat-active')&&top>360;
  btn.classList.toggle('show',show);
  btn.setAttribute('aria-hidden',show?'false':'true');
}
function ckScheduleScrollControlsUpdate(){
  if(ckScrollControlsRaf)cancelAnimationFrame(ckScrollControlsRaf);
  ckScrollControlsRaf=requestAnimationFrame(function(){
    ckScrollControlsRaf=0;
    ckUpdateScrollControls();
  });
}
function ckInitScrollControls(){
  if(window.__ckScrollControlsReady)return;
  window.__ckScrollControlsReady=true;
  window.addEventListener('scroll',ckScheduleScrollControlsUpdate,{passive:true});
  window.addEventListener('resize',ckScheduleScrollControlsUpdate,{passive:true});
  ckUpdateScrollControls();
}
function ckBackToTop(){
  try{window.scrollTo({top:0,left:0,behavior:ckPrefersReducedMotion()?'auto':'smooth'})}
  catch(e){window.scrollTo(0,0)}
  ckScheduleScrollControlsUpdate();
  setTimeout(ckScheduleScrollControlsUpdate,240);
}

/* ===================== CK 品牌页 ===================== */
var ckBrandReturnFocus=null;
function openCkBrand(){
  var veil=document.getElementById('ck-brand-veil');if(!veil)return;
  var ver=document.getElementById('ck-brand-ver');
  if(ver){
    var m=String(CK_PANEL_VERSION||'').match(/(?:^|-)v(\d+)(?:-|$)/i);
    ver.textContent=m?('Memory Loom · v'+m[1]):'Memory Loom';
  }
  ckBrandReturnFocus=document.activeElement;
  veil.classList.add('show');
  veil.setAttribute('aria-hidden','false');
  document.body.classList.add('ck-brand-open');
  requestAnimationFrame(function(){
    var close=veil.querySelector('.ck-brand-close');
    if(close)close.focus();
  });
}
function closeCkBrand(ev){
  if(ev&&ev.target&&ev.target.closest&&ev.target.closest('.ck-brand-sheet'))return;
  var veil=document.getElementById('ck-brand-veil');if(!veil)return;
  veil.classList.remove('show');
  veil.setAttribute('aria-hidden','true');
  document.body.classList.remove('ck-brand-open');
  if(ckBrandReturnFocus&&ckBrandReturnFocus.focus){
    try{ckBrandReturnFocus.focus()}catch(e){}
  }
  ckBrandReturnFocus=null;
}
document.addEventListener('keydown',function(ev){
  if(ev.key==='Escape'){
    var veil=document.getElementById('ck-brand-veil');
    if(veil&&veil.classList.contains('show'))closeCkBrand();
  }
});

/* ===================== 导航：汉堡侧栏 + API 配置页 (v4) ===================== */
var sidebarTrigger=null;
function openSidebar(){
  var d=document.getElementById('side-drawer'),m=document.getElementById('side-drawer-mask');
  if(!d||d.classList.contains('open'))return;
  var chat=document.body.classList.contains('chat-active');
  sidebarTrigger=document.querySelector(chat?'.chat-panel-nav':'#hamburger-btn');
  if(chat){
    chatToggleSessions(false,true);
    chatToggleSettings(false,true);
    chatTogglePlus(false);
  }
  ckAttachDrawerDismiss(d,m,function(){return d.classList.contains('open')},closeSidebar);
  d.addEventListener('keydown',sidebarKeydown);
  var day=new Date(),stamp=document.getElementById('side-date');
  stamp.dateTime=dateKey(day);
  stamp.textContent=day.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short'}).replace(/(日)(周)/,'$1  $2');
  d.inert=false;
  d.setAttribute('aria-hidden','false');
  d.classList.add('open');
  if(m)m.classList.add('show');
  if(sidebarTrigger)sidebarTrigger.setAttribute('aria-expanded','true');
  document.body.classList.add('drawer-open');
  var nav=d.querySelector('.side-nav'),current=nav.querySelector('.active');
  nav.scrollTop=0;
  if(current&&current.getBoundingClientRect().bottom>nav.getBoundingClientRect().bottom)
    nav.scrollTop=current.getBoundingClientRect().bottom-nav.getBoundingClientRect().bottom+8;
  (current||d.querySelector('.side-close')).focus({preventScroll:true});
}
function closeSidebar(){
  var d=document.getElementById('side-drawer'),m=document.getElementById('side-drawer-mask');
  if(!d||!d.classList.contains('open'))return;
  if(d.__ckDismissReset)d.__ckDismissReset();
  d.removeEventListener('keydown',sidebarKeydown);
  d.classList.remove('open');
  if(m)m.classList.remove('show');
  document.body.classList.remove('drawer-open');
  if(sidebarTrigger){
    sidebarTrigger.setAttribute('aria-expanded','false');
    if(d.contains(document.activeElement)||document.activeElement===document.body)
      sidebarTrigger.focus({preventScroll:true});
    sidebarTrigger=null;
  }
  d.inert=true;
  d.setAttribute('aria-hidden','true');
}
// Keep keyboard navigation inside the drawer without trapping a reminder above it.
function sidebarKeydown(e){
  if(e.key==='Escape'){
    e.preventDefault();
    e.stopPropagation();
    closeSidebar();
  }else if(e.key==='Tab'){
    var buttons=this.querySelectorAll('button:not([hidden]):not(:disabled)');
    var first=buttons[0],last=buttons[buttons.length-1];
    if(e.shiftKey?e.target===first:e.target===last){
      e.preventDefault();
      (e.shiftKey?last:first).focus();
    }
  }
}
function navTo(tab){
  chatCloseQuickFactMenu(false);
  closeSidebar();
  if(tab==='token-usage')history.replaceState(null,'',location.pathname+location.search+'#'+tab);
  else if(location.hash==='#token-usage')history.replaceState(null,'',location.pathname+location.search);
  switchPanelTab(tab);
}

/* ---- API 配置：数据结构与状态 ---- */
var currentApiTab='providers';
var apiProviders={};
var apiProvidersLoaded=false;
var apiProvidersLoadError='';
var apiProvIdSeq=0;
var pendingProvDel=null;
var RELOAD_CONFIG_URL=GRAPH_API_BASE+'/reload-config';
var PROVIDER_MODELS_URL=GRAPH_API_BASE+'/provider-models';
var CHAT_POLLING_STATUS_URL=GRAPH_API_BASE+'/ck/chat-polling/status';
function newProvId(){apiProvIdSeq++;return 'p'+Date.now().toString(36)+apiProvIdSeq}
function findApiTab(k){for(var i=0;i<API_TABS.length;i++){if(API_TABS[i].key===k)return API_TABS[i]}return API_TABS[0]}
function cleanModelList(list,selected){
  var out=[],seen=Object.create(null);
  function push(v){
    v=String(v||'').trim();
    if(!v||seen[v])return;
    seen[v]=1;out.push(v);
  }
  if(Array.isArray(list))list.forEach(push);
  // A configured/default model is not evidence that the provider returned it.
  return out;
}

function switchApiTab(k){
  if(k==='records'){navTo('records');return;}
  // 离开轮询页时丢弃未保存的草稿，避免下次进来看到上次没保存的排序，
  // 误以为已经生效。
  if(currentApiTab==='polling'&&k!=='polling')apiPollingDraftReset();
  currentApiTab=k;
  renderApiConfig();
  if(k==='polling')apiPollingStartStatusRealtime();
  else apiPollingStopStatusRealtime();
}


function toggleInfo(btn){
  var wrap=btn.nextElementSibling;
  if(!wrap||!wrap.classList||!wrap.classList.contains('api-info-wrap')){
    var head=btn.closest('.api-group-head');
    if(head)wrap=head.nextElementSibling;
  }
  if(!wrap||!wrap.classList||!wrap.classList.contains('api-info-wrap'))return;
  var open=wrap.classList.toggle('open');
  btn.classList.toggle('active',open);
}
function toggleProvCard(head){
  var card=head.closest('.prov-card');
  if(card)card.classList.toggle('expanded');
}
function pickProvModel(sel){
  var card=sel.closest('.prov-card');if(!card)return;
  var inp=card.querySelector('.prov-model');if(inp&&sel.value)inp.value=sel.value;
}
function closeProvDel(){
  pendingProvDel=null;
  var m=document.getElementById('provDelModal');if(m)m.classList.remove('show');
}

function persistApiProviders(){
  return keyCfgFetch({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({updates:{API_PROVIDERS:apiProviders}})})
    .then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}},function(){return {ok:r.ok,j:{}}})});
}
function reloadGatewayConfig(){
  return panelDataFetch(RELOAD_CONFIG_URL+'?_t='+Date.now(),{method:'POST'});
}
function persistAndReload(okMsg){
  return persistApiProviders().then(function(res){
    if(!res.ok){toast('保存失败：'+((res.j&&res.j.error)||''));return false}
    return reloadGatewayConfig().then(function(){toast(okMsg||'已保存并生效');return true},function(){toast('已保存，但刷新配置失败（稍后会自动生效）');return true});
  }).catch(function(){toast('保存失败，检查网络');return false});
}
function apiConfigErrorHtml(reason){
  reason=String(reason||'').trim();
  return '<div class="entity-error">读不到配置。'+esc(reason||'请确认 CK 网关面板 Key 正确。')+'</div>'+
    '<div class="api-error-actions">'+
    '<button class="btn btn-blue btn-sm" type="button" onclick="requestApiKeyDialog(&quot;CK 网关面板 Key&quot;).then(function(ok){if(ok){apiProvidersLoaded=false;renderApiConfig()}})">重新输入 Key</button>'+
    '<button class="btn btn-outline btn-sm" type="button" onclick="apiProvidersLoaded=false;renderApiConfig()">重新读取</button>'+
    '</div>';
}

/* ---- API 配置：供应商库 + 功能选择（新版） ---- */
var API_PROVIDER_LIBRARY_KEY='provider_library';
var API_TABS=[
  {key:'providers',label:'供应商',kind:'providers',info:'在这里维护可复用的 API 供应商和模型缓存。各功能页也会完整显示并保存当前供应商的 Key、站点地址和模型。'},
  {key:'main',label:'主链路',info:'你跟 AI 聊天，话都先经过这里：你说的每句话从这儿发给 AI，AI 的回复也从这儿送回来。这一栏就是设置“用哪个 AI、用哪个模型”。',groups:[
    {key:'main_io',label:'输入与输出',info:'选择聊天主链路要使用的供应商和默认模型。供应商本身在“供应商”页维护。'}
  ]},
  {key:'polling',label:'聊天轮询',kind:'polling',info:'给聊天排一队备用 API：你自己从供应商库里挑几个加进来，排好顺序，哪个报错就自动换下一个，全程不打扰你。没加进来的供应商完全不参与轮询。每条可以单独换模型，模型直接从这个供应商已拉取的列表里选，不用再填一遍 Key 和地址。也可以勾「随机模式」不按顺序、每次在队列里摇一个用。只影响聊天、Fact 和召回配置。'},
  {key:'memory',label:'记忆',info:'这一栏管 Fact 提取和截断总结。每日 Fact 任务直接读取原始聊天记录。',groups:[
    {key:'fact_extract',label:'Fact 提取',info:'直接读取原始聊天记录，提取独立 Fact，并判断重复印证、内容更新或全新事实。'},
    {key:'chat_digest',label:'截断总结',info:'截断前总结新增对话，并将上一份详细总结压成简版。主动记忆独立按每300轮检查。保留次数 Z 在「截断总结」设置，默认 3；更早简版直接复用，跨天不重写。未启用当前聊天线路时，生成与校对使用这一组 API。'}
  ]},
  {key:'topics',label:'事件整理 API',info:'事件整理与独立证据审核。',groups:[{key:'topic_materials',label:'事件整理',info:'整理供应商与模型；保留现有配置。'},{key:'topic_materials_fallback',label:'事件整理 · 备选',info:'主供应商限流或暂不可用时使用。'},{key:'event_audit',label:'事件证据审核',info:'独立选择审核供应商和模型，不再使用召回审核配置。未配置时等待，不重复消耗整理请求。'},{key:'event_audit_fallback',label:'事件证据审核 · 备选',info:'独立审核的备选供应商，留空可不启用。'}]},
  {key:'recall',label:'召回',info:'这一栏管“想起以前的事”：你一提到什么，系统就能从记忆里翻出相关内容递给 AI。',groups:[
    {key:'recall_rewrite',label:'意图改写',info:'同一份配置同时用于召回前的意图改写，以及候选记忆中的相关性筛选/精筛。这里直接选择两步共用的供应商和模型。'},
    {key:'recall_vector',label:'向量化',info:'把 Fact 变成电脑能比对“意思像不像”的向量，供 Fact 召回使用。这里选择向量化服务供应商和模型。'}
  ]}
];
var apiDirectConfig={};

function allApiGroups(){
  var out=[];
  API_TABS.forEach(function(t){(t.groups||[]).forEach(function(g){out.push(g)})});
  return out;
}
function apiProviderLibrarySlot(){
  if(!apiProviders||typeof apiProviders!=='object'||Array.isArray(apiProviders))apiProviders={};
  if(!apiProviders[API_PROVIDER_LIBRARY_KEY]||typeof apiProviders[API_PROVIDER_LIBRARY_KEY]!=='object'||Array.isArray(apiProviders[API_PROVIDER_LIBRARY_KEY])){
    apiProviders[API_PROVIDER_LIBRARY_KEY]={providers:[]};
  }
  var slot=apiProviders[API_PROVIDER_LIBRARY_KEY];
  if(!Array.isArray(slot.providers))slot.providers=[];
  return slot;
}
function apiGroupSlot(g){
  if(!apiProviders[g]||typeof apiProviders[g]!=='object'||Array.isArray(apiProviders[g]))apiProviders[g]={current:'',model:''};
  apiProviders[g].current=String(apiProviders[g].current||'');
  apiProviders[g].model=String(apiProviders[g].model||'');
  delete apiProviders[g].providers;
  return apiProviders[g];
}
function apiDirectValue(key){
  var item=apiDirectConfig&&apiDirectConfig[key];
  return item&&typeof item==='object'?String(item.display||''):'';
}
function normalizedProviderBase(value){
  return String(value||'').trim().replace(/\/+$/,'').toLowerCase();
}
function normalizeProvider(p){
  p=p&&typeof p==='object'&&!Array.isArray(p)?p:{};
  return {
    id:String(p.id||'').trim()||newProvId(),
    name:String(p.name||'').trim(),
    note:String(p.note||'').trim(),
    category:String(p.category||'').trim(),
    url:String(p.url||'').trim(),
    key:String(p.key||'').trim(),
    model:String(p.model||'').trim(),
    models:cleanModelList(p.models,p.model),
    api_type:providerNormalizeApiType(p.api_type||p.apiType,p.url),
    // 这两个都是可选的（2026-08-23 用户要求，从轮询页搬上来的）：
    // cache_strategy 空＝跟随聊天面板下面选的那一个；pricing null＝没维护过，按面板默认价。
    cache_strategy:providerNormalizeCacheStrategy(p.cache_strategy||p.cacheStrategy),
    pricing:providerNormalizePricing(p.pricing)
  };
}
function providerFingerprint(p){
  var url=String(p&&p.url||'').trim().toLowerCase();
  var key=String(p&&p.key||'').trim();
  return (url||key)?(url+'\n'+key):String(p&&p.id||'');
}

/* ---- 供应商自己的缓存策略和单价（可选，谁答的按谁的算）---- */
// 2026-08-23 用户定的分工：加供应商的时候就在供应商库里把费用和缓存策略一并维护好，
// 轮询页不再重复维护一次。轮询队列里那几条只挑"用哪个供应商、哪个模型"。
// 两个字段都可以不填：
//   cache_strategy 空 → 跟随聊天面板下面选的全局策略（和改造前行为完全一致）；
//   pricing null → 按面板默认单价兜底，绝不能因为没维护过就把价格显示成 0。
// 空值必须保持为空，不能被 chatNormalizeCacheStrategy 兜底成 single_5m。
function providerNormalizeCacheStrategy(value){
  var raw=String(value||'').trim();
  return raw?chatNormalizeCacheStrategy(raw):'';
}
function providerNormalizeApiType(value,url){
  var raw=String(value||'').trim().toLowerCase().replace(/-/g,'_');
  if(raw==='claude'||raw==='anthropic'||raw==='messages'||raw==='anthropic_messages')return 'claude';
  if(raw==='openai'||raw==='chat'||raw==='chat_completions'||raw==='openai_chat')return 'openai';
  var base=String(url||'').trim().toLowerCase();
  return /nowcoding\.ai|api\.anthropic\.com|anthropic\.com|\/messages(?:\/|$)/.test(base)?'claude':'openai';
}
// 缓存创建只让填一个价：5m/1h 两档对用户没意义，两档套同一个数。
function providerNormalizePricing(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  var d=chatDefaultCostPricing();
  var num=function(value,fallback){
    var n=Number(value);
    return (isFinite(n)&&n>=0)?n:fallback;
  };
  var pick=function(a,b){return a!==undefined&&a!==null&&a!==''?a:b};
  return {
    currency:String(raw.currency||d.currency||'¥').trim().slice(0,4)||'¥',
    input:num(pick(raw.input,raw.inputPerMTokens),d.inputPerMTokens),
    output:num(pick(raw.output,raw.outputPerMTokens),d.outputPerMTokens),
    cache_create:num(pick(raw.cache_create,raw.cacheCreate),d.cacheCreate5mPerMTokens),
    cache_read:num(pick(raw.cache_read,raw.cacheRead),d.cacheReadPerMTokens),
    multiplier:num(raw.multiplier,d.multiplier)
  };
}
function providerCacheStrategy(p){
  return providerNormalizeCacheStrategy(p&&p.cache_strategy);
}
// 没维护过就整份铺"现在实际在用的那份价"（面板默认价），供输入框预填和聊天页兜底共用。
// 必须用 chatCurrentCostPricing 而不是硬编码默认值：否则用户只是点了一下「保存供应商」，
// 价格就会从他自己的旧单价悄悄跳回出厂值。
function providerEffectivePricing(p){
  var kept=providerNormalizePricing(p&&p.pricing);
  if(kept)return kept;
  var d=(typeof chatCurrentCostPricing==='function')?chatCurrentCostPricing():chatDefaultCostPricing();
  return {
    currency:d.currency,
    input:d.inputPerMTokens,
    output:d.outputPerMTokens,
    cache_create:d.cacheCreate5mPerMTokens,
    cache_read:d.cacheReadPerMTokens,
    multiplier:d.multiplier
  };
}
// 聊天页要在 API 配置没加载时也能算价，所以把价格按"供应商 ID + 显示名"两种键
// 镜像一份到 localStorage。网关每轮回的是 provider_name，靠名字这一路对上。
// 镜像覆盖整个供应商库，不再只覆盖轮询队列里那几条——单链路那条也要能算价。
function providerPricingMirror(){
  var out=Object.create(null);
  var list=[];
  try{list=providerLibraryList()}catch(e){list=[]}
  list.forEach(function(p){
    var pricing=providerNormalizePricing(p&&p.pricing);
    if(!pricing)return;
    [p.id,p.name,(typeof providerDisplayName==='function'?providerDisplayName(p):'')].forEach(function(value){
      var key=chatApiPricingKey(value);
      if(key)out[key]=pricing;
    });
  });
  return out;
}
var PROVIDER_PRICE_FIELDS=[
  ['input','输入 / 1M'],
  ['output','输出 / 1M'],
  ['cache_create','缓存创建 / 1M'],
  ['cache_read','缓存命中 / 1M'],
  ['multiplier','倍率']
];
function providerPricePresetHtml(){
  var list=[];
  try{
    list=chatNormalizeCostDefaults(
      typeof chatReadCostDefaults==='function' && typeof chatCostDefaults==='function'
        ?chatReadCostDefaults(chatCostDefaults())
        :(typeof chatCostDefaults==='function'?chatCostDefaults():[])
    );
  }catch(e){list=[]}
  if(!list.length)return '';
  var html='<label class="prov-price-preset-label">费用模板<select class="prov-price-preset" onchange="applyProviderPricePreset(this)" aria-label="选择 CK 面板默认价格模板">'+
    '<option value="">选择 CK 面板默认价格</option>';
  list.forEach(function(entry,index){
    var name=entry.model||'兜底模板';
    var summary=entry.currency+' '+entry.input+' / '+entry.output+' · 倍率 '+entry.multiplier;
    html+='<option value="'+index+'">'+esc(name+' · '+summary)+'</option>';
  });
  return html+'</select></label>';
}
function applyProviderPricePreset(select){
  if(!select)return;
  var raw=String(select.value===undefined||select.value===null?'':select.value).trim();
  if(!raw)return;
  var index=Math.floor(Number(raw));
  if(!isFinite(index)||index<0)return;
  var list=[];
  try{
    list=chatNormalizeCostDefaults(
      typeof chatReadCostDefaults==='function' && typeof chatCostDefaults==='function'
        ?chatReadCostDefaults(chatCostDefaults())
        :(typeof chatCostDefaults==='function'?chatCostDefaults():[])
    );
  }catch(e){list=[]}
  var entry=list[index];
  if(!entry)return;
  var scope=select.closest?select.closest('.prov-price'):null;
  if(!scope)return;
  scope.setAttribute('data-price-edited','1');
  var values={currency:entry.currency,input:entry.input,output:entry.output,
    cache_create:entry.cache_create,cache_read:entry.cache_read,multiplier:entry.multiplier};
  Array.prototype.forEach.call(scope.querySelectorAll('.prov-price-input'),function(input){
    var field=input.getAttribute('data-price-field');
    if(Object.prototype.hasOwnProperty.call(values,field))input.value=String(values[field]);
  });
}
function markProviderPriceEdited(input){
  var scope=input&&input.closest?input.closest('.prov-price'):null;
  if(scope)scope.setAttribute('data-price-edited','1');
}
// 价格块和缓存策略块都长在供应商卡片里。价格默认折叠（大部分时候不用看），
// 输入框预填当前生效价，用户改哪个填哪个。
function providerPriceHtml(p){
  var price=providerEffectivePricing(p);
  var kept=providerNormalizePricing(p&&p.pricing);
  var summary=price.currency+' '+price.input+' / '+price.output+' · 倍率 '+price.multiplier+
    (kept?'':'（默认价）');
  var html='<details class="prov-price">'+
    '<summary><span>费用（可选）</span><b>'+esc(summary)+'</b></summary>'+
    '<div class="prov-price-grid">'+
    (typeof providerPricePresetHtml==='function'?providerPricePresetHtml():'')+
      '<label>币种<input class="prov-price-input" type="text" maxlength="4" data-price-field="currency" oninput="markProviderPriceEdited(this)" value="'+
      escAttr(price.currency)+'"></label>';
  PROVIDER_PRICE_FIELDS.forEach(function(field){
    html+='<label>'+esc(field[1])+'<input class="prov-price-input" type="number" min="0" step="0.0001" data-price-field="'+
      escAttr(field[0])+'" oninput="markProviderPriceEdited(this)" value="'+escAttr(String(price[field[0]]))+'"></label>';
  });
  html+='</div>'+
    '<p class="prov-price-note">按每 100 万 token 填。最终价＝（输入＋输出＋缓存创建＋缓存命中）× 倍率。'+
    '这一份只算这个供应商答的那几轮；没填过就按面板默认单价算。改完点下面的「保存供应商」。</p>'+
    '</details>';
  return html;
}
function providerCacheStrategyHtml(p){
  var current=providerCacheStrategy(p);
  var html='<div class="prov-row prov-row-wide"><label>缓存策略（可选）</label>'+
    '<select class="prov-cache-strategy" aria-label="这个供应商的缓存策略">'+
    '<option value=""'+(current?'':' selected')+'>不选：跟随聊天面板下面选的策略</option>';
  API_POLLING_STRATEGY_VALUES.forEach(function(value){
    var meta=chatCacheStrategyMeta(value);
    html+='<option value="'+escAttr(value)+'"'+(value===current?' selected':'')+'>'+esc(meta.label)+'</option>';
  });
  html+='</select>'+
    '<div class="prov-model-hint">选了就按这个走：用这个供应商发消息时，缓存断点换成它。不选留空也能保存，那就跟着聊天面板下面那一个全局策略。</div>'+
    '</div>';
  return html;
}

/* ---- 聊天 API 轮询配置 ---- */
// 设计约束（上一版就是踩了这几条才把面板搞崩的）：
// 1. apiPollingConfig() 是纯读取，绝不修改 apiProviders。渲染时顺手写全局配置，
//    会让"只是看了一眼页面"也把轮询字段混进下一次保存。写入一律走 apiPollingWrite()。
// 2. 只存供应商 ID 和模型，Key/URL 永远从供应商库实时解析，不复制。
// 3. 显示开关不参与 config_revision，否则用户勾一下复选框就会把网关的粘性游标
//    重置掉，白白丢失当前正在用的可用 API。价格同理，而且它已经不在这一页了。
// 4. 缓存策略和单价 2026-08-23 起统一在供应商库里维护，这一页不再重复填一次。
//    order 里仍然写一份 cache_strategy，但它是从供应商那边镜像下来的派生值——
//    网关读的还是这个字段，所以网关一行都不用改。用户在供应商库里改了策略，
//    saveProvider() 会顺手重刷这份镜像并重算 config_revision，否则别的热实例
//    不会重新拉配置，改了策略却还在按旧策略打断点。
var API_POLLING_KEY='chat_polling';
function apiPollingConfig(){
  var raw=(apiProviders&&typeof apiProviders==='object'&&!Array.isArray(apiProviders))
    ?apiProviders[API_POLLING_KEY]:null;
  if(!raw||typeof raw!=='object'||Array.isArray(raw))raw={};
  var order=[],seen=Object.create(null);
  (Array.isArray(raw.order)?raw.order:[]).forEach(function(item){
    if(!item||typeof item!=='object')return;
    var id=String(item.provider_id||item.providerId||'').trim();
    if(!id||seen[id])return;
    seen[id]=1;
    order.push({
      provider_id:id,
      model:String(item.model||'').trim(),
      // 派生值：真正的来源是供应商库。这里读出来只为了知道镜像有没有过期。
      cache_strategy:providerNormalizeCacheStrategy(item.cache_strategy||item.cacheStrategy)
    });
  });
  return {
    enabled:raw.enabled===true,
    primary_retry_enabled:raw.primary_retry_enabled===true,
    primary_retry_interval:Math.max(5,Math.min(200,Number(raw.primary_retry_interval)||20)),
    // 随机模式：不按队列顺序，摇一个用一个。勾了回主重试就变成"用满 N 轮后重新摇"。
    random_mode:raw.random_mode===true,
    // 过期换人：顺序模式回队列第 1 个，随机模式重摇一个。
    expired_return_primary:raw.expired_return_primary===true,
    show_message_status:raw.show_message_status===true,
    show_billing_price:raw.show_billing_price===true,
    order:order,
    config_revision:String(raw.config_revision||'').trim()
  };
}
function apiPollingWrite(next){
  next=next||{};
  if(!apiProviders||typeof apiProviders!=='object'||Array.isArray(apiProviders))apiProviders={};
  apiProviders[API_POLLING_KEY]={
    enabled:next.enabled===true,
    primary_retry_enabled:next.primary_retry_enabled===true,
    primary_retry_interval:Math.max(5,Math.min(200,Number(next.primary_retry_interval)||20)),
    random_mode:next.random_mode===true,
    expired_return_primary:next.expired_return_primary===true,
    show_message_status:next.show_message_status===true,
    show_billing_price:next.show_billing_price===true,
    order:(Array.isArray(next.order)?next.order:[]).map(function(x){
      var id=String(x&&x.provider_id||'');
      // 策略永远重新从供应商身上取一遍，别信调用方传进来的旧值。
      var provider=(typeof findLibraryProvider==='function')?findLibraryProvider(id):null;
      return {
        provider_id:id,
        model:String(x&&x.model||''),
        cache_strategy:provider?providerCacheStrategy(provider)
          :providerNormalizeCacheStrategy(x&&x.cache_strategy)
      };
    }),
    config_revision:String(next.config_revision||'')
  };
  chatPollingViewInvalidate();
  return apiProviders[API_POLLING_KEY];
}
// 在供应商库里改完缓存策略后调一次：把 order 里那份镜像刷新，并重算 config_revision，
// 让别的网关热实例知道要重新拉配置。轮询没配过就什么都不做。
function apiPollingSyncFromProviders(){
  if(!apiProviders||typeof apiProviders!=='object'||Array.isArray(apiProviders))return null;
  if(!apiProviders[API_POLLING_KEY])return null;
  var polling=apiPollingConfig();
  var items=apiPollingItemsFromOrder(polling.order);
  var next={
    enabled:polling.enabled,
    primary_retry_enabled:polling.primary_retry_enabled,
    primary_retry_interval:polling.primary_retry_interval,
    random_mode:polling.random_mode,
    expired_return_primary:polling.expired_return_primary,
    show_message_status:polling.show_message_status,
    show_billing_price:polling.show_billing_price,
    order:polling.order
  };
  next.config_revision=apiPollingRevision(next,items);
  return apiPollingWrite(next);
}
function apiPollingItemFor(p,model){
  model=String(model||(p&&p.model)||'').trim();
  var url=String(p&&p.url||'').trim();
  var key=String(p&&p.key||'').trim();
  var missing=!url?'URL':(!key?'Key':(!model?'模型':''));
  return {
    provider_id:String(p&&p.id||''),
    provider:p,
    model:model,
    // 策略和价格都直接取供应商身上那一份，这一页不再有自己的副本。
    cache_strategy:providerCacheStrategy(p),
    api_type:providerNormalizeApiType(p&&p.api_type,p&&p.url),
    pricing:providerNormalizePricing(p&&p.pricing),
    available:!missing,
    missing:missing
  };
}
// 只把用户自己加进来的候选算数。供应商库里没加进来的一律不出现，
// 更不会被静默塞进轮询——"全部供应商自动进轮询"正是上一版最难用的地方。
function apiPollingItems(){
  return apiPollingItemsFromOrder(apiPollingConfig().order);
}
function apiPollingItemsFromOrder(order){
  var byId=Object.create(null),used=Object.create(null),out=[];
  providerLibraryList().forEach(function(p){byId[String(p.id)]=p});
  (Array.isArray(order)?order:[]).forEach(function(item){
    var id=String(item&&item.provider_id||'');
    var p=byId[id];
    // 供应商库里已经删掉的引用自然消失，不用额外清理
    if(!p||used[id])return;
    used[id]=1;
    out.push(apiPollingItemFor(p,item.model));
  });
  return out;
}
function apiPollingAvailableItems(){
  return apiPollingItems().filter(function(x){return x.available});
}
function apiPollingRevision(polling,items){
  polling=polling||apiPollingConfig();
  items=items||apiPollingItems();
  var payload=JSON.stringify({
    enabled:polling.enabled===true,
    primary_retry_enabled:polling.primary_retry_enabled===true,
    primary_retry_interval:polling.primary_retry_interval,
    // 这两个开关直接决定网关这一轮挑哪个候选，必须参与修订：
    // 修订不变的话别的热实例不会重新拉配置，勾了也还按旧规则挑。
    random_mode:polling.random_mode===true,
    expired_return_primary:polling.expired_return_primary===true,
    order:items.filter(function(x){return x.available}).map(function(x){
       return [x.provider_id,x.model,x.cache_strategy,x.api_type,providerFingerprint(x.provider)];
    })
  });
  var hash=2166136261;
  for(var i=0;i<payload.length;i++){hash^=payload.charCodeAt(i);hash=Math.imul(hash,16777619)}
  return (hash>>>0).toString(16)+'-'+payload.length.toString(36);
}
// 聊天页要在 API 配置还没读到（或读取失败）时也能正确渲染，所以把轮询显示相关的
// 几个开关镜像一份到 localStorage。读不到时一律按"轮询关闭"处理，也就是强制显示
// √ 和价格——聊天界面绝不能因为 API 配置没加载就少显示东西。
var CHAT_POLLING_VIEW_KEY='ckChatPollingView';
var chatPollingViewCache=null;
function chatPollingViewInvalidate(){chatPollingViewCache=null}
function chatPollingViewPersist(){
  try{
    var polling=apiPollingConfig();
    localStorage.setItem(CHAT_POLLING_VIEW_KEY,JSON.stringify({
      enabled:polling.enabled===true,
      revision:String(polling.config_revision||''),
      showMessageStatus:polling.show_message_status===true,
      showBillingPrice:polling.show_billing_price===true,
      pricing:providerPricingMirror()
    }));
  }catch(e){}
  chatPollingViewInvalidate();
  chatApplyDisplayGateClasses();
}
function chatPollingView(){
  if(chatPollingViewCache)return chatPollingViewCache;
  var view={enabled:false,revision:'',showMessageStatus:false,showBillingPrice:false,pricing:null};
  if(typeof apiProvidersLoaded!=='undefined'&&apiProvidersLoaded){
    var polling=apiPollingConfig();
    view={
      enabled:polling.enabled===true,
      revision:polling.config_revision||apiPollingRevision(polling),
      showMessageStatus:polling.show_message_status===true,
      showBillingPrice:polling.show_billing_price===true,
      pricing:providerPricingMirror()
    };
  }else{
    try{
      var raw=JSON.parse(localStorage.getItem(CHAT_POLLING_VIEW_KEY)||'{}');
      view={
        enabled:raw.enabled===true,
        revision:String(raw.revision||''),
        showMessageStatus:raw.showMessageStatus===true,
        showBillingPrice:raw.showBillingPrice===true,
        pricing:(raw.pricing&&typeof raw.pricing==='object'&&!Array.isArray(raw.pricing))?raw.pricing:null
      };
    }catch(e){}
  }
  chatPollingViewCache=view;
  return view;
}
// 轮询关闭时照常显示 √ 和价格；开启轮询后这两样各由轮询页自己的勾选框决定（默认关）。
// 价格头上还压着一道总闸：设置页关掉计费，轮询这边勾了也不显示。
function chatShouldShowMessageStatus(){
  var view=chatPollingView();
  if(view.enabled!==true)return true;
  return view.showMessageStatus===true;
}
function chatShouldShowBillingPrice(){
  if(!chatBillingEnabled())return false;
  var view=chatPollingView();
  if(view.enabled!==true)return true;
  return view.showBillingPrice===true;
}
// 渲染路径已经按上面两个判断决定要不要输出节点，body 上这两个类只是给 CSS
// 留一道兜底（增量刷新、旧节点残留时不至于漏出来）。
function chatApplyDisplayGateClasses(){
  if(!document.body)return;
  document.body.classList.toggle('chat-polling-on',chatPollingView().enabled===true);
  document.body.classList.toggle('chat-hide-tick',!chatShouldShowMessageStatus());
  document.body.classList.toggle('chat-hide-cost',!chatShouldShowBillingPrice());
  document.body.classList.toggle('chat-hide-recall',!chatShouldShowRecallBox());
}
function isGgProvider(p){
  var name=String(p&&p.name||'').trim().toLowerCase();
  var host=providerHost(p&&p.url).toLowerCase();
  return /(^|[^a-z0-9])gg([^a-z0-9]|$)/.test(name)||host==='gcli.ggchan.dev'||/(^|\.)ggchan\.dev$/.test(host);
}
function isGgGeminiProvider(p,model){
  return isGgProvider(p)&&cleanModelList(p&&p.models,p&&p.model).indexOf(model)>=0;
}
function addProviderToLibrary(raw,opts){
  var slot=apiProviderLibrarySlot();
  var p=normalizeProvider(raw);
  var fp=providerFingerprint(p);
  for(var i=0;i<slot.providers.length;i++){
    var old=slot.providers[i];
    if(old.id===p.id||providerFingerprint(old)===fp){
      old.name=old.name||p.name;
      old.note=old.note||p.note;
      old.category=old.category||p.category;
      old.url=old.url||p.url;
      old.key=old.key||p.key;
      old.model=old.model||p.model;
      old.models=cleanModelList(opts&&opts.replaceModels?p.models:(old.models||[]).concat(p.models||[]));
      old.cache_strategy=providerNormalizeCacheStrategy(old.cache_strategy||p.cache_strategy);
      if(!providerNormalizePricing(old.pricing))old.pricing=providerNormalizePricing(p.pricing);
      return old.id;
    }
  }
  slot.providers.push(p);
  return p.id;
}
function normalizeApiProviders(raw){
  apiProviders=(raw&&typeof raw==='object'&&!Array.isArray(raw))?raw:{};
  ['mem_chatlog','roll_sys','roll_status','recall_keyword'].forEach(function(key){delete apiProviders[key]});
  var sourceProviders=[];
  var existingLibrary=apiProviders[API_PROVIDER_LIBRARY_KEY];
  if(existingLibrary&&typeof existingLibrary==='object'&&!Array.isArray(existingLibrary)&&Array.isArray(existingLibrary.providers)){
    sourceProviders=sourceProviders.concat(existingLibrary.providers);
  }
  var oldGroupRefs=[];
  var oldCurrentMap={};
  allApiGroups().forEach(function(g){
    var slot=apiProviders[g.key];
    if(slot&&typeof slot==='object'&&!Array.isArray(slot)&&Array.isArray(slot.providers)){
      var current=String(slot.current||'');
      slot.providers.forEach(function(p){
        sourceProviders.push(p);
        oldGroupRefs.push({group:g.key,current:current,provider:p});
      });
    }
  });
  var library=apiProviderLibrarySlot();
  library.providers=[];
  sourceProviders.forEach(function(p){addProviderToLibrary(p)});
  oldGroupRefs.forEach(function(ref){
    var p=ref.provider;
    if(String(p&&p.id||'')===ref.current){
      oldCurrentMap[ref.group]={id:addProviderToLibrary(p),model:String(p.model||'')};
    }
  });
  allApiGroups().forEach(function(g){
    var slot=apiProviders[g.key];
    if(!slot||typeof slot!=='object'||Array.isArray(slot))slot=apiProviders[g.key]={};
    if(oldCurrentMap[g.key]){
      slot.current=oldCurrentMap[g.key].id;
      if(!slot.model)slot.model=oldCurrentMap[g.key].model;
    }
    slot.current=String(slot.current||'');
    slot.model=String(slot.model||'');
    delete slot.providers;
  });
  var rewriteSlot=apiGroupSlot('recall_rewrite');
  if(!findLibraryProvider(rewriteSlot.current)){
    var rewriteBase=normalizedProviderBase(apiDirectValue('RECALL_REWRITE_BASE'));
    var rewriteModel=apiDirectValue('RECALL_REWRITE_MODEL').trim();
    var matches=rewriteBase?providerLibraryList().filter(function(p){return normalizedProviderBase(p.url)===rewriteBase}):[];
    if(matches.length>1&&rewriteModel){
      var modelMatches=matches.filter(function(p){return cleanModelList(p.models,p.model).indexOf(rewriteModel)>=0});
      if(modelMatches.length===1)matches=modelMatches;
    }
    if(matches.length===1)rewriteSlot.current=matches[0].id;
    if(!rewriteSlot.model&&rewriteModel)rewriteSlot.model=rewriteModel;
  }
  var factSlot=apiGroupSlot('fact_extract');
  if(!findLibraryProvider(factSlot.current)){
    var factBase=normalizedProviderBase(apiDirectValue('FACT_EXTRACT_BASE'));
    var factModel=apiDirectValue('FACT_EXTRACT_MODEL').trim();
    var factMatches=factBase?providerLibraryList().filter(function(p){return normalizedProviderBase(p.url)===factBase}):[];
    if(factMatches.length>1&&factModel){
      var factModelMatches=factMatches.filter(function(p){return cleanModelList(p.models,p.model).indexOf(factModel)>=0});
      if(factModelMatches.length===1)factMatches=factModelMatches;
    }
    if(factMatches.length===1)factSlot.current=factMatches[0].id;
    if(!factSlot.model&&factModel)factSlot.model=factModel;
  }
  providerAdoptLegacyPollingFields();
}
// v208 把缓存策略和单价存在轮询 order 的每一条上；v209 起统一存在供应商身上。
// 这里做一次搬家：供应商自己没维护过时，把老配置那份接过来，用户不用重新填一遍。
// 只补不覆盖，所以每次加载都跑也是幂等的。
function providerAdoptLegacyPollingFields(){
  var raw=(apiProviders&&typeof apiProviders==='object'&&!Array.isArray(apiProviders))
    ?apiProviders[API_POLLING_KEY]:null;
  var order=(raw&&Array.isArray(raw.order))?raw.order:null;
  if(!order||!order.length)return;
  order.forEach(function(item){
    if(!item||typeof item!=='object')return;
    var p=findLibraryProvider(String(item.provider_id||item.providerId||''));
    if(!p)return;
    if(!providerNormalizeCacheStrategy(p.cache_strategy)){
      p.cache_strategy=providerNormalizeCacheStrategy(item.cache_strategy||item.cacheStrategy);
    }
    if(!providerNormalizePricing(p.pricing)){
      p.pricing=providerNormalizePricing(item.pricing);
    }
  });
}
function providerLibraryList(){return apiProviderLibrarySlot().providers}
function findLibraryProvider(id){
  id=String(id||'');
  var list=providerLibraryList();
  for(var i=0;i<list.length;i++){if(String(list[i].id)===id)return list[i]}
  return null;
}
function providerHost(url){
  try{return new URL(String(url||'')).host}catch(e){return String(url||'').replace(/^https?:\/\//,'').split('/')[0]}
}
function providerDisplayName(p){return (p&&p.name)||providerHost(p&&p.url)||'未命名供应商'}
function providerUsage(id){
  var used=[];
  allApiGroups().forEach(function(g){if(apiGroupSlot(g.key).current===id)used.push(g.label)});
  return used;
}
function apiConfigStats(){
  var providers=providerLibraryList(),groups=allApiGroups();
  var configured=0,modelCount=0,usedProviders={};
  groups.forEach(function(g){
    var slot=apiGroupSlot(g.key);
    if(slot.current){configured++;usedProviders[slot.current]=1}
  });
  providers.forEach(function(p){modelCount+=cleanModelList(p.models,p.model).length});
  return {providers:providers.length,used:Object.keys(usedProviders).length,configured:configured,total:groups.length,models:modelCount};
}
function apiPageHeadHtml(title,subtitle,actionHtml){
  var s=apiConfigStats();
  return '<div class="api-page-head"><span class="ck-page-stamp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4H7a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h10q4 0 4-4v-5M7 9h5M7 15h1m4 0h5"/><rect class="side-pixel" x="17" y="3" width="4" height="4" rx=".55" stroke="none" fill="currentColor"/></svg></span><div class="api-page-title"><h2>'+esc(title)+'</h2><p>'+esc(subtitle)+'</p><div class="api-page-stats">'+
    '<span>'+s.providers+' 供应商</span><span>'+s.configured+'/'+s.total+' 已绑定</span><span>'+s.models+' 模型</span>'+
    '</div></div><div class="api-page-actions">'+(actionHtml||'')+'</div></div>';
}
function modelOptionsHtml(models,selected){
  var html='<option value="">选择已拉取模型</option>';
  cleanModelList(models,selected).forEach(function(m){
    html+='<option value="'+escAttr(m)+'"'+(m===selected?' selected':'')+'>'+esc(m)+'</option>';
  });
  return html;
}
function modelSearchHtml(models){
  var has=cleanModelList(models,'').length>0;
  return '<input class="prov-model-search" type="search" value="" placeholder="'+(has?'搜索模型':'拉取模型后可搜索')+'" oninput="filterModelOptions(this)" autocomplete="off" autocapitalize="off" spellcheck="false"'+(has?'':' disabled')+'>';
}
function filterModelOptions(input){
  var wrap=input&&input.closest?input.closest('.prov-model-picker'):null;
  var sel=wrap?wrap.querySelector('select'):null;
  if(!sel)return;
  var q=String(input.value||'').trim().toLowerCase();
  for(var i=0;i<sel.options.length;i++){
    var opt=sel.options[i];
    if(!opt.value){opt.hidden=false;continue}
    var text=(opt.textContent||opt.value||'').toLowerCase();
    opt.hidden=!!q&&text.indexOf(q)<0;
  }
}
function setModelSearchState(scope,models){
  var input=scope&&scope.querySelector?scope.querySelector('.prov-model-search'):null;
  if(!input)return;
  var has=cleanModelList(models,'').length>0;
  input.value='';
  input.disabled=!has;
  input.placeholder=has?'搜索模型':'拉取模型后可搜索';
  filterModelOptions(input);
}
/* ---- 选供应商：按文件夹分层的两级选择器（2026-08-24 用户要求）---- */
// 为什么不再用原生 <select> + <optgroup>：optgroup 不能折叠，25 个供应商照样一次全铺出来，
// 用户明确说过"还是会出来一串，翻找很麻烦"。这里改成先点文件夹、再点里面的供应商，
// 复用面板既有的 ckChooseDialog（自带 Esc、焦点陷阱、移动端可点）。
// 「未分类」是只在选择时出现的虚拟文件夹：供应商页刻意不显示它（用户要求），
// 但选的时候必须有个地方装那些没归类的，否则它们就没处可去。恒定排在最后。
var PROVIDER_PICKER_LOOSE_LABEL='未分类';
function providerCategoryLabel(p){
  return String((p&&p.category)||'').trim()||PROVIDER_PICKER_LOOSE_LABEL;
}
function providerPickerGroups(list){
  var named={},order=[],loose=[];
  (list||[]).forEach(function(p){
    var category=String((p&&p.category)||'').trim();
    if(!category){loose.push(p);return}
    if(!named[category]){named[category]=[];order.push(category)}
    named[category].push(p);
  });
  order.sort(function(a,b){return a.localeCompare(b,'zh-CN')});
  var groups=order.map(function(name){return {name:name,providers:named[name]}});
  if(loose.length)groups.push({name:PROVIDER_PICKER_LOOSE_LABEL,providers:loose});
  return groups;
}
function providerPickerFolder(groups,name){
  for(var i=0;i<groups.length;i++){if(groups[i].name===name)return groups[i].providers.slice()}
  return [];
}
function providerPickerButtonInner(p,emptyLabel){
  return '<span class="provider-pick-name">'+esc(p?providerDisplayName(p):(emptyLabel||'点这里选供应商'))+'</span>'+
    '<span class="provider-pick-meta">'+esc(p
      ?(providerCategoryLabel(p)+(providerHost(p.url)?(' · '+providerHost(p.url)):''))
      :'按文件夹分层，不用在一长串里翻')+'</span>';
}
// 值放在隐藏 input 上，class 保持 .assign-provider：readAssignmentRow / onAssignProviderChange
// 都是按 class 取 .value 的，换成隐藏 input 后它们一行都不用改。
function providerPickerHtml(selected,opts){
  opts=opts||{};
  var p=findLibraryProvider(selected);
  var valueClass='provider-pick-value'+(opts.valueClass?(' '+opts.valueClass):'');
  var attrs=' data-empty-label="'+escAttr(opts.emptyLabel||'点这里选供应商')+'"';
  if(opts.scope)attrs+=' data-pick-scope="'+escAttr(opts.scope)+'"';
  if(opts.allowEmpty)attrs+=' data-allow-empty="1"';
  if(opts.title)attrs+=' data-pick-title="'+escAttr(opts.title)+'"';
  return '<input class="'+escAttr(valueClass)+'" type="hidden" value="'+escAttr(selected||'')+'">'+
    '<button class="provider-pick-btn'+(p?'':' empty')+'" type="button"'+attrs+
      ' onclick="openProviderPicker(this)" aria-label="选择供应商">'+
      providerPickerButtonInner(p,opts.emptyLabel)+
    '</button>';
}
function providerPickerValueEl(button){
  if(!button||!button.closest)return null;
  var scope=button.closest('label')||button.closest('.api-polling-add')||button.parentNode;
  return scope&&scope.querySelector?scope.querySelector('.provider-pick-value'):null;
}
function providerPickerRefresh(button){
  var valueEl=providerPickerValueEl(button);
  var p=findLibraryProvider(valueEl?valueEl.value:'');
  button.classList.toggle('empty',!p);
  button.innerHTML=providerPickerButtonInner(p,button.getAttribute('data-empty-label')||'');
}
// 两级选择：先文件夹、再供应商。只有一个文件夹时直接跳到第二级，不让用户白点一下。
async function providerPickerChoose(list,current,opts){
  opts=opts||{};
  var groups=providerPickerGroups(list);
  if(!groups.length)return null;
  var multi=groups.length>1;
  var currentProvider=findLibraryProvider(current);
  var inList=currentProvider&&list.some(function(p){return p.id===currentProvider.id});
  // 已经选过的，直接打开它所在的文件夹：一进来就能看到当前选择。
  var open=multi?(inList?providerCategoryLabel(currentProvider):null):groups[0].name;
  // 「全部」用独立布尔量表示，不拿魔法字符串当哨兵：真有一个文件夹叫那个名字就会撞车。
  var flat=false;
  while(true){
    if(!flat&&open===null){
      var folders=groups.map(function(group){
        var mine=group.providers.some(function(p){return p.id===current});
        return {
          value:'folder:'+group.name,
          label:'📁 '+group.name,
          hint:group.providers.length+' 个'+(mine?' · 当前选择在这里':''),
          active:mine
        };
      });
      folders.push({value:'all',label:'📋 全部（'+list.length+' 个）',hint:'不分文件夹，平铺列出'});
      if(opts.allowEmpty)folders.push({value:'none',label:'不选择',hint:'清空这一项',danger:true});
      var folderAnswer=await ckChooseDialog(opts.title||'选择供应商',folders,{
        message:'选择文件夹，查看里面的供应商。',providerPicker:true,
        navigationValues:folders.filter(function(choice){return choice.value!=='none'}).map(function(choice){return choice.value})
      });
      if(folderAnswer===null||folderAnswer===undefined||folderAnswer==='')return null;
      if(folderAnswer==='none')return '';
      if(folderAnswer==='all')flat=true;
      else if(folderAnswer.indexOf('folder:')===0)open=folderAnswer.slice(7);
      // 认不出的值不当成选择：重画这一层，绝不拿它去 slice 出一个不存在的 id。
      continue;
    }
    var inFolder=flat?list.slice():providerPickerFolder(groups,open);
    var choices=inFolder.map(function(p){
      var bits=[];
      if(flat)bits.push(providerCategoryLabel(p));
      var host=providerHost(p.url);
      if(host)bits.push(host);
      if(p.model)bits.push(p.model);
      return {value:'id:'+p.id,label:providerDisplayName(p),hint:bits.join(' · '),active:p.id===current};
    });
    if(multi)choices.unshift({value:'back',label:'⬅ 返回文件夹',hint:'重新选一个文件夹'});
    if(opts.allowEmpty)choices.push({value:'none',label:'不选择',hint:'清空这一项',danger:true});
    var pick=await ckChooseDialog(flat?'全部供应商':('📁 '+open),choices,{message:'选择一个供应商。',providerPicker:true,navigationValues:['back']});
    if(pick===null||pick===undefined||pick==='')return null;
    if(pick==='back'){open=null;flat=false;continue}
    if(pick==='none')return '';
    if(pick.indexOf('id:')!==0)continue;
    return pick.slice(3);
  }
}
async function openProviderPicker(button){
  var valueEl=providerPickerValueEl(button);
  if(!valueEl)return;
  var scope=String(button.getAttribute('data-pick-scope')||'');
  // 轮询的「加入轮询」只列还没进队列的：把已经在队列里的也列出来，点了只会弹"已经在队列里了"。
  var list=scope==='polling_add'?apiPollingAddable():providerLibraryList();
  if(!list.length){
    toast(scope==='polling_add'?'供应商库里的 API 已经全部加进队列了':'供应商库还是空的，先去「供应商」页添一个');
    return;
  }
  var picked=await providerPickerChoose(list,String(valueEl.value||''),{
    allowEmpty:button.getAttribute('data-allow-empty')==='1',
    title:button.getAttribute('data-pick-title')||'选择供应商'
  });
  if(picked===null||picked===undefined)return;
  valueEl.value=picked;
  providerPickerRefresh(button);
  if(scope==='assign')onAssignProviderChange(valueEl);
  if(scope==='window')chatWindowApiProviderChanged(String(valueEl.value||''));
}
function providerCategories(){
  var seen={};
  return providerLibraryList().map(function(provider){return String(provider.category||'').trim()}).filter(function(category){if(!category||seen[category])return false;seen[category]=true;return true}).sort(function(a,b){return a.localeCompare(b,'zh-CN')});
}
var API_PROVIDER_CATEGORY_VIEW_KEY='ckApiProviderCategoryViewV1';
function providerCategoryView(){try{return JSON.parse(localStorage.getItem(API_PROVIDER_CATEGORY_VIEW_KEY)||'{}')||{}}catch(e){return {}}}
function toggleProviderCategory(button){
  var section=button&&button.closest?button.closest('.prov-category'):null;if(!section)return;
  var category=section.getAttribute('data-category')||'';
  var collapsed=!section.classList.contains('collapsed');
  var view=providerCategoryView();
  document.querySelectorAll('.api-provider-list .prov-category').forEach(function(folder){
    var close=folder===section?collapsed:true;
    folder.classList.toggle('collapsed',close);
    var trigger=folder.querySelector('.prov-category-head>button');
    if(trigger)trigger.setAttribute('aria-expanded',close?'false':'true');
    view[folder.getAttribute('data-category')||'']=close;
  });
  try{localStorage.setItem(API_PROVIDER_CATEGORY_VIEW_KEY,JSON.stringify(view))}catch(e){}
}
var providerLibrarySearchTerm='';
function filterProviderLibrary(value){
  providerLibrarySearchTerm=String(value||'');
  var words=providerLibrarySearchTerm.trim().toLowerCase().split(/\s+/).filter(Boolean);
  var list=document.querySelector('.api-provider-list');
  if(!list)return;
  list.classList.toggle('is-searching',words.length>0);
  var count=0,providers=providerLibraryList();
  list.querySelectorAll('.prov-card').forEach(function(card){
    var provider=providers.find(function(p){return String(p.id)===card.getAttribute('data-id')})||{};
    var text=[provider.name,provider.category,provider.url,provider.note,provider.model].concat(provider.models||[]);
    ['.prov-name-input','.prov-category-input','.prov-note-input','.prov-url','.prov-model'].forEach(function(selector){var input=card.querySelector(selector);if(input)text.push(input.value)});
    var haystack=text.join(' ').toLowerCase();
    card.hidden=!words.every(function(word){return haystack.indexOf(word)>=0});
    if(!card.hidden)count++;
  });
  list.querySelectorAll('.prov-category,.prov-loose').forEach(function(folder){folder.hidden=!folder.querySelector('.prov-card:not([hidden])')});
  var status=document.getElementById('provider-library-search-status');
  if(status)status.textContent=words.length?(count?'找到 '+count+' 个供应商':'没有匹配的供应商'):'共 '+providers.length+' 个供应商';
  var clear=document.getElementById('provider-library-search-clear');if(clear)clear.hidden=!words.length;
}
function clearProviderLibrarySearch(){
  var input=document.getElementById('provider-library-search');if(input){input.value='';input.focus()}
  filterProviderLibrary('');
}
function setProviderCategoryChip(button){
  var card=button&&button.closest?button.closest('.prov-card'):null;
  var input=card?card.querySelector('.prov-category-input'):null;
  if(input)input.value=button.getAttribute('data-value')||'';
}
function renameProviderCategory(button){
  var section=button&&button.closest?button.closest('.prov-category'):null;
  if(!section)return;
  var current=String(section.getAttribute('data-category')||'');
  if(!current)return;
  ckPromptDialog('重命名文件夹',current,{
    message:'留空＝把里面的供应商移到文件夹外面。填一个已有文件夹名＝合并进那个文件夹。',
    placeholder:'文件夹名称',
    confirmText:'保存'
  }).then(function(value){
    if(value===null||value===undefined)return;
    var next=String(value||'').trim();
    if(next===current)return;
    var members=providerLibraryList().filter(function(p){return String(p.category||'').trim()===current});
    if(!members.length){renderApiConfig();return}
    members.forEach(function(p){p.category=next});
    var view=providerCategoryView();
    if(Object.prototype.hasOwnProperty.call(view,current)){
      if(next)view[next]=view[current];
      delete view[current];
      try{localStorage.setItem(API_PROVIDER_CATEGORY_VIEW_KEY,JSON.stringify(view))}catch(e){}
    }
    persistAndReload(next?('文件夹已改名为「'+next+'」'):'已把 '+members.length+' 个供应商移出文件夹').then(function(ok){
      if(!ok)members.forEach(function(p){p.category=current});
      renderApiConfig();
    });
  });
}
function renderApiConfig(){
  if(currentApiTab==='records')currentApiTab='providers';
  var body=document.getElementById('api-config-body');
  if(!body)return;
  document.querySelectorAll('.sub-tab').forEach(function(el){el.classList.toggle('active',el.getAttribute('data-subtab')===currentApiTab)});
  if(!apiProvidersLoaded){
    body.innerHTML='<div class="empty-state small">读取中...</div>';
    loadApiProviders();
    return;
  }
  var tab=findApiTab(currentApiTab);
  body.innerHTML=tab.kind==='providers'
    ?renderProviderLibrary()
    :(tab.kind==='polling'?renderApiPolling():renderApiAssignments(tab));
  body.scrollTop=0;
  if(tab.kind==='providers')filterProviderLibrary(providerLibrarySearchTerm);
  chatRenderMainRouteSummary();
  chatUpdateRuntime(chatLoadConfig());
  // 状态读取放在 innerHTML 之后、且只写单个节点，绝不在渲染里再触发整页重渲染。
  if(tab.kind==='polling')apiPollingRefreshStatus();
}

/* ---- 聊天轮询页 ---- */
// 草稿：增删、排序、换模型和开关改动先存在内存里，点"保存"才写回 apiProviders
// 并推给网关。这样页面上的任何操作都不会偷偷改动全局配置。
var apiPollingDraft=null;
function apiPollingDraftReset(){apiPollingDraft=null}
function apiPollingDraftGet(){
  if(!apiPollingDraft){
    var polling=apiPollingConfig();
    apiPollingDraft={
      enabled:polling.enabled,
      primary_retry_enabled:polling.primary_retry_enabled,
      primary_retry_interval:polling.primary_retry_interval,
      random_mode:polling.random_mode,
      expired_return_primary:polling.expired_return_primary,
      show_message_status:polling.show_message_status,
      show_billing_price:polling.show_billing_price,
      order:polling.order.map(function(x){
        return {provider_id:x.provider_id,model:x.model};
      })
    };
  }
  return apiPollingDraft;
}
function apiPollingDraftItems(){
  return apiPollingItemsFromOrder(apiPollingDraftGet().order);
}
// 每次改完都把 order 写回成"当前真实可见的这几条"，
// 顺带清掉指向已删除供应商的死引用。
function apiPollingDraftSync(items){
  apiPollingDraftGet().order=items.map(function(x){
    return {provider_id:x.provider_id,model:x.model};
  });
}
// 供应商库里还没加进轮询的那些，才是"可以添加"的
function apiPollingAddable(){
  var used=Object.create(null);
  apiPollingDraftGet().order.forEach(function(x){used[String(x.provider_id)]=1});
  return providerLibraryList().filter(function(p){return !used[String(p.id)]});
}
function apiPollingModelSelectHtml(item,index){
  var models=cleanModelList(item.provider&&item.provider.models,item.provider&&item.provider.model);
  if(item.model&&models.indexOf(item.model)<0)models=[item.model].concat(models);
  if(!models.length){
    return '<span class="api-polling-model-empty">这个供应商还没有模型，'+
      '<button type="button" onclick="switchApiTab(\'providers\')">去供应商页拉取</button></span>';
  }
  var defaultModel=String((item.provider&&item.provider.model)||'').trim();
  var html='<select class="api-polling-model" aria-label="选择模型" onchange="setApiPollingModel('+index+',this.value)">';
  html+='<option value=""'+(item.model===defaultModel||!item.model?' selected':'')+'>'+
    (defaultModel?('跟随默认：'+esc(defaultModel)):'未设置默认模型')+'</option>';
  models.forEach(function(m){
    if(m===defaultModel)return;
    html+='<option value="'+escAttr(m)+'"'+(m===item.model?' selected':'')+'>'+esc(m)+'</option>';
  });
  html+='</select>';
  return html;
}
// 缓存策略和价格都在供应商库里维护，这一页只读地显示一眼，避免两处都能改、
// 改完还要猜哪边生效。标签直接取聊天页那份 meta，避免两处文案走样。
var API_POLLING_STRATEGY_VALUES=['single_5m','assistant_latest','native_5m','native_stable','native_tiered','prefix_24h'];
function apiPollingProviderSummaryHtml(item){
  var strategy=providerCacheStrategy(item&&item.provider);
  var strategyText=strategy?('缓存：'+chatCacheStrategyMeta(strategy).label):'缓存：跟随聊天面板';
  var pricing=providerNormalizePricing(item&&item.provider&&item.provider.pricing);
  var priceText=pricing
    ?('价格：'+pricing.currency+' '+pricing.input+' / '+pricing.output+' · 倍率 '+pricing.multiplier)
    :'价格：按面板默认单价';
  return '<div class="api-polling-inherit">'+
    '<span'+(strategy?' class="is-set"':'')+'>'+esc(strategyText)+'</span>'+
    '<span'+(pricing?' class="is-set"':'')+'>'+esc(priceText)+'</span>'+
    '<button type="button" onclick="switchApiTab(\'providers\')">去供应商库改</button>'+
    '</div>';
}
function renderApiPolling(){
  var draft=apiPollingDraftGet();
  var items=apiPollingDraftItems();
  apiPollingDraftSync(items);
  var available=items.filter(function(x){return x.available});
  var saved=apiPollingConfig();
  var addable=apiPollingAddable();
  var html=apiPageHeadHtml('聊天 API 轮询','自己挑几个 API 排成一队；某个报错就静默换下一个。',
    '<button class="btn btn-blue btn-sm" type="button" onclick="saveApiPolling()">保存轮询配置</button>'+
    (items.length?'<button class="btn btn-outline btn-sm" type="button" onclick="clearApiPolling()">清空队列</button>':''));
  html+=renderApiIntro(findApiTab('polling'));
  html+='<section class="api-polling-overview">'+
    '<div><b>当前模式</b><span>'+(saved.enabled?('聊天 API 轮询 · '+(saved.random_mode?'随机':'顺序')):'单链路')+'</span></div>'+
    '<div><b>队列</b><span>'+items.length+' 个（'+available.length+' 个可用）</span></div>'+
    '<div class="api-polling-current"><b>正在使用</b><span id="api-polling-current-text">'+
      (saved.enabled?'读取中…':'单链路（轮询未开启）')+'</span></div>'+
    '</section>';
  html+='<div class="api-polling-options">'+
    '<label class="api-toggle"><input id="api-polling-enabled" type="checkbox"'+(draft.enabled?' checked':'')+' onchange="apiPollingToggleControls()"><span>启用聊天 API 轮询</span></label>'+
    '<div class="api-polling-random'+(draft.enabled?'':' disabled')+(draft.random_mode?'':' off')+'">'+
      '<label class="api-toggle"><input id="api-polling-random" type="checkbox"'+(draft.random_mode?' checked':'')+(draft.enabled?'':' disabled')+' onchange="apiPollingToggleRandom()"><span>随机模式</span></label>'+
      '<p>不按队列顺序：每次发消息时在队列里随机摇一个用。摇到的那个会一直用下去，只有它报错才换（换人也是随机的）。想让它定期换人就勾下面的「回主重试」。</p>'+
    '</div>'+
    '<div class="api-primary-retry '+(draft.enabled?'':'disabled')+(draft.random_mode?' random':'')+(draft.primary_retry_enabled?'':' off')+'">'+
      '<label class="api-toggle"><input id="api-polling-primary-retry" type="checkbox"'+(draft.primary_retry_enabled?' checked':'')+(draft.enabled?'':' disabled')+' onchange="apiPollingToggleControls()"><span>'+(draft.random_mode?'定期重摇':'回主重试')+'</span></label>'+
      '<label class="api-primary-retry-interval"><span>'+(draft.random_mode?'同一个 API 连续使用':'备用 API 连续使用')+'</span>'+
        '<input id="api-polling-primary-interval" type="number" min="5" max="200" step="1" value="'+draft.primary_retry_interval+'"'+(draft.enabled&&draft.primary_retry_enabled?'':' disabled')+' onblur="this.value=Math.max(5,Math.min(200,Number(this.value)||20))">'+
        '<span>'+(draft.random_mode?'次后重新摇一个':'次后重试第 1 个')+'</span></label>'+
      '<p>'+(draft.random_mode
        ?'随机模式下这里是「重摇」而不是「回主」：用满这么多轮就在队列里重新摇一个继续，摇到谁都算数（可能还是原来那个）。'
        :'第 1 个恢复后会继续固定使用；仍失败则按队列顺序回到备用。')+'</p>'+
    '</div>'+
    '<div class="api-polling-expired'+(draft.enabled?'':' disabled')+(draft.expired_return_primary?'':' off')+(draft.random_mode?' random':'')+'">'+
      '<label class="api-toggle"><input id="api-polling-expired-primary" type="checkbox"'+(draft.expired_return_primary?' checked':'')+(draft.enabled?'':' disabled')+' onchange="apiPollingToggleControls()"><span>'+(draft.random_mode?'缓存过期就重摇':'缓存过期就回主')+'</span></label>'+
      '<p>距上一次成功已经超过当前缓存策略的有效期（原生1h / 分层算 1 小时，5min / 助手 / 原生5min 算 5 分钟）时，缓存反正已经读不到了，'+
        (draft.random_mode
          ?'这一次就在队列里重新摇一个，而不是继续粘着上次摇到的那个（摇到谁都算数，可能还是原来那个）。'
          :'这一次直接回队列第 1 个，而不是继续用上次轮到的那个备用。')+
        '共同前缀 24h 策略算不出到期点，不触发。</p>'+
    '</div>'+
    '<div class="api-polling-display'+(draft.enabled?'':' disabled')+'">'+
      '<label class="api-toggle"><input id="api-polling-show-price" type="checkbox"'+(draft.show_billing_price?' checked':'')+(draft.enabled?'':' disabled')+' onchange="apiPollingToggleControls()"><span>显示价格</span></label>'+
      '<label class="api-toggle"><input id="api-polling-show-status" type="checkbox"'+(draft.show_message_status?' checked':'')+(draft.enabled?'':' disabled')+' onchange="apiPollingToggleControls()"><span>显示 √</span></label>'+
      '<p>只在开启轮询后起作用：轮询开着时默认两样都不显示，勾上才显示。关闭轮询一律照常显示。价格还要看聊天页「设置」里的计费总闸——那边关掉，这里勾了也不显示。</p>'+
    '</div>'+
    '</div>';
  html+='<p class="api-polling-note">每个候选 API 单次最多等待 60 秒，超时立即切下一个；开启轮询后回复会等整段生成完再显示。</p>';
  html+='<div class="api-polling-list">';
  if(!items.length){
    html+='<div class="api-polling-empty">轮询队列是空的。从下面挑一个供应商加进来，加几个就轮几个。</div>';
  }else{
    items.forEach(function(item,index){
      var p=item.provider;
      var status=item.available?'可用':('缺少 '+item.missing);
      html+='<article class="api-polling-row'+(item.available?'':' is-unavailable')+'" data-provider-id="'+escAttr(item.provider_id)+'">'+
        '<b class="api-polling-index">'+(index+1)+'</b>'+
        '<div class="api-polling-main"><strong>'+esc(providerDisplayName(p))+'</strong>'+
          '<span>'+esc(providerHost(p.url)||'未填写 URL')+'</span>'+
          '<div class="api-polling-selects">'+
            apiPollingModelSelectHtml(item,index)+
          '</div>'+
          apiPollingProviderSummaryHtml(item)+
        '</div>'+
        '<span class="api-polling-status" data-base-status="'+escAttr(status)+'">'+esc(status)+'</span>'+
        '<div class="api-polling-actions">'+
          '<button class="btn btn-outline btn-sm" type="button" title="上移" aria-label="上移"'+(index===0?' disabled':'')+' onclick="moveApiPolling('+index+',-1)">↑</button>'+
          '<button class="btn btn-outline btn-sm" type="button" title="下移" aria-label="下移"'+(index===items.length-1?' disabled':'')+' onclick="moveApiPolling('+index+',1)">↓</button>'+
          '<button class="btn btn-outline btn-sm api-polling-remove" type="button" title="移出轮询" aria-label="移出轮询" onclick="removeApiPolling('+index+')">移出</button>'+
        '</div></article>';
    });
  }
  html+='</div>';
  // 添加行放在队列正下方：从供应商库里直接挑，Key、地址、模型都跟着供应商走，不用重填。
  html+='<div class="api-polling-add">';
  if(!providerLibraryList().length){
    html+='<span class="api-polling-add-note">供应商库还是空的。</span>'+
      '<button class="btn btn-outline btn-sm" type="button" onclick="switchApiTab(\'providers\')">去添加供应商</button>';
  }else if(!addable.length){
    html+='<span class="api-polling-add-note">供应商库里的 API 已经全部加进队列了。</span>'+
      '<button class="btn btn-outline btn-sm" type="button" onclick="switchApiTab(\'providers\')">再添一个供应商</button>';
  }else{
    html+=providerPickerHtml('',{scope:'polling_add',emptyLabel:'点这里挑一个供应商',title:'加入轮询 · 选择供应商'})+
      '<button class="btn btn-blue btn-sm" type="button" onclick="addApiPollingProvider()">加入轮询</button>';
  }
  html+='</div>';
  html+='<p class="api-polling-note">顺序从上到下依次尝试，第一个能用的就用它。缺 URL / Key / 模型的会被跳过，不会发给网关。这一页只保存"用哪个供应商、哪个模型"，Key 和地址始终由网关自己去供应商库里取，不在这里显示也不重复填写。</p>';
  html+='<p class="api-polling-note">价格和缓存策略不在这一页维护：加供应商的时候在「供应商库」里一次填好，谁答的就按谁的算。上面每条只把供应商身上那份读出来给你看一眼。没维护缓存策略的按聊天面板下面选的那一个走，没维护价格的按面板默认单价算。</p>';
  return html;
}
function apiPollingCollectSwitches(){
  var draft=apiPollingDraftGet();
  var enabled=document.getElementById('api-polling-enabled');
  var retry=document.getElementById('api-polling-primary-retry');
  var interval=document.getElementById('api-polling-primary-interval');
  var randomMode=document.getElementById('api-polling-random');
  var expired=document.getElementById('api-polling-expired-primary');
  var showPrice=document.getElementById('api-polling-show-price');
  var showStatus=document.getElementById('api-polling-show-status');
  if(enabled)draft.enabled=!!enabled.checked;
  if(retry)draft.primary_retry_enabled=!!retry.checked;
  if(interval)draft.primary_retry_interval=Math.max(5,Math.min(200,Number(interval.value)||20));
  if(randomMode)draft.random_mode=!!randomMode.checked;
  if(expired)draft.expired_return_primary=!!expired.checked;
  if(showPrice)draft.show_billing_price=!!showPrice.checked;
  if(showStatus)draft.show_message_status=!!showStatus.checked;
  return draft;
}
// 随机模式一改，「回主重试」整块的文案要跟着变成「定期重摇」，
// 「缓存过期回主」也要跟着置灰，所以这一个开关走整页重渲染（其余开关只切 class）。
function apiPollingToggleRandom(){
  apiPollingCollectSwitches();
  renderApiConfig();
}
function apiPollingToggleControls(){
  var draft=apiPollingCollectSwitches();
  var card=document.querySelector?document.querySelector('.api-primary-retry'):null;
  var display=document.querySelector?document.querySelector('.api-polling-display'):null;
  var randomCard=document.querySelector?document.querySelector('.api-polling-random'):null;
  var expiredCard=document.querySelector?document.querySelector('.api-polling-expired'):null;
  var retry=document.getElementById('api-polling-primary-retry');
  var interval=document.getElementById('api-polling-primary-interval');
  var randomMode=document.getElementById('api-polling-random');
  var expired=document.getElementById('api-polling-expired-primary');
  var showPrice=document.getElementById('api-polling-show-price');
  var showStatus=document.getElementById('api-polling-show-status');
  if(card){
    card.classList.toggle('disabled',!draft.enabled);
    card.classList.toggle('off',!draft.primary_retry_enabled);
    card.classList.toggle('random',!!draft.random_mode);
  }
  if(display)display.classList.toggle('disabled',!draft.enabled);
  if(randomCard){
    randomCard.classList.toggle('disabled',!draft.enabled);
    randomCard.classList.toggle('off',!draft.random_mode);
  }
  if(expiredCard){
    expiredCard.classList.toggle('disabled',!draft.enabled);
    expiredCard.classList.toggle('random',!!draft.random_mode);
    expiredCard.classList.toggle('off',!draft.expired_return_primary);
  }
  if(retry)retry.disabled=!draft.enabled;
  if(interval)interval.disabled=!draft.enabled||!draft.primary_retry_enabled;
  if(randomMode)randomMode.disabled=!draft.enabled;
  // 两种模式都用得上：顺序模式回队列第 1 个，随机模式重摇一个。
  if(expired)expired.disabled=!draft.enabled;
  if(showPrice)showPrice.disabled=!draft.enabled;
  if(showStatus)showStatus.disabled=!draft.enabled;
}
function moveApiPolling(index,delta){
  apiPollingCollectSwitches();
  var items=apiPollingDraftItems();
  var to=index+delta;
  if(index<0||to<0||index>=items.length||to>=items.length)return;
  var moved=items.splice(index,1)[0];
  items.splice(to,0,moved);
  apiPollingDraftSync(items);
  renderApiConfig();
}
function addApiPollingProvider(){
  apiPollingCollectSwitches();
  var wrap=document.querySelector?document.querySelector('.api-polling-add'):null;
  var valueEl=wrap?wrap.querySelector('.provider-pick-value'):null;
  var id=String((valueEl&&valueEl.value)||'').trim();
  if(!id){toast('先选一个供应商');return}
  var provider=findLibraryProvider(id);
  if(!provider){toast('这个供应商已经不在供应商库里了');return}
  var draft=apiPollingDraftGet();
  if(draft.order.some(function(x){return String(x.provider_id)===id})){toast('这个供应商已经在队列里了');return}
  // 模型默认跟随供应商的默认模型；缓存策略和价格跟着供应商走，这一页不复制一份。
  draft.order.push({provider_id:id,model:''});
  renderApiConfig();
  toast('已加入队列：'+providerDisplayName(provider)+'（记得点「保存轮询配置」）',4000);
}
function removeApiPolling(index){
  apiPollingCollectSwitches();
  var items=apiPollingDraftItems();
  if(index<0||index>=items.length)return;
  items.splice(index,1);
  apiPollingDraftSync(items);
  renderApiConfig();
}
// 老配置是"所有供应商自动进轮询"留下来的，一条条移出太累。
// 给一个一键清空，然后只把真正想轮的几个加回来。
function clearApiPolling(){
  apiPollingCollectSwitches();
  if(!apiPollingDraftGet().order.length)return;
  if(typeof confirm==='function'&&!confirm('清空轮询队列？清空后可以只把你真正想轮的几个 API 加回来。（点「保存轮询配置」才会真正生效）'))return;
  apiPollingDraftGet().order=[];
  renderApiConfig();
  toast('队列已清空，记得点「保存轮询配置」',4000);
}
function setApiPollingModel(index,model){
  apiPollingCollectSwitches();
  var draft=apiPollingDraftGet();
  if(index<0||index>=draft.order.length)return;
  draft.order[index].model=String(model||'').trim();
  renderApiConfig();
}
function saveApiPolling(){
  var draft=apiPollingCollectSwitches();
  var items=apiPollingDraftItems();
  var available=items.filter(function(x){return x.available});
  if(draft.enabled&&!available.length){
    toast(items.length?'队列里没有可用 API（缺 URL / Key / 模型），无法启用轮询':'轮询队列是空的，先加一个供应商');
    return;
  }
  var next={
    enabled:draft.enabled,
    primary_retry_enabled:draft.primary_retry_enabled,
    primary_retry_interval:draft.primary_retry_interval,
    random_mode:draft.random_mode,
    // 两种模式都生效：顺序模式回队列第 1 个，随机模式重摇一个。
    expired_return_primary:draft.expired_return_primary,
    show_message_status:draft.show_message_status,
    show_billing_price:draft.show_billing_price,
    // 顺序保存用户自己排好的这几条（含暂时不可用的），保留他的优先级意图。
    // cache_strategy 由 apiPollingWrite 现从供应商身上取，这里不用带。
    order:items.map(function(x){
      return {provider_id:x.provider_id,model:x.model};
    })
  };
  next.config_revision=apiPollingRevision(next,items);
  apiPollingWrite(next);
  chatPollingViewPersist();
  apiPollingStatusState={revision:'',text:'',loading:false,data:null};
  persistAndReload(draft.enabled?'聊天轮询已保存并启用':'聊天轮询配置已保存').then(function(ok){
    if(ok){
      apiPollingDraftReset();
      apiProvidersLoaded=false;
      loadApiProviders();
    }
  });
}
// 只读状态。关键：失败也要把 revision 记下来，否则会"失败→重渲染→再请求"无限循环，
// 这正是上一版把面板拖垮的原因之一。并且这里只改一个文本节点，不重渲染整页。
var apiPollingStatusState={revision:'',text:'',loading:false,data:null};
var apiPollingStatusTimer=0;
function apiPollingStatusApply(text){
  apiPollingStatusState.text=text;
  var node=document.getElementById('api-polling-current-text');
  if(node)node.textContent=text;
}
function apiPollingStatusText(data){
  data=data&&typeof data==='object'?data:{};
  var state=String(data.state||'');
  var name=String(data.active_provider_name||data.provider_name||'').trim();
  var index=Number(data.active_provider_index);
  if(!isFinite(index)||index<0)index=Number(data.provider_index);
  var number=isFinite(index)&&index>=0?index+1:0;
  var label={trying:'调用中',failed:'刚失败',timeout:'已超时',success:'本轮成功',exhausted:'全部失败'}[state]||'正在用';
  var text=name?(label+' '+(number?number+' · ':'')+name):(state==='exhausted'?'全部失败':'尚未成功调用过任何 API');
  var attempt=Number(data.attempt_number||0),total=Number(data.attempt_total||data.candidate_count||0);
  if(attempt>0&&total>0)text+=' · 本轮 '+attempt+'/'+total;
  if(data.primary_retry_enabled){
    text+=(data.random_mode===true?' · 距下次重摇 ':' · 距下次回主 ')+Math.max(0,Number(data.remaining_to_primary||0))+' 轮';
  }
  if(data.select_reason==='cache_expired')text+=' · 缓存过期已回主';
  else if(data.select_reason==='cache_expired_reroll')text+=' · 缓存过期已重摇';
  else if(data.select_reason==='random_roll'||data.select_reason==='random_reroll')text+=' · 本轮重摇';
  if(data.cache_strategy){
    var cacheMeta=chatCacheStrategyMeta(data.cache_strategy);
    if(cacheMeta&&cacheMeta.shortLabel)text+=' · 缓存 '+cacheMeta.shortLabel;
  }
  if(state==='trying')text+=' · 单次上限 '+Math.max(1,Number(data.timeout_seconds||60))+'s';
  return text;
}
function apiPollingPaintRows(data){
  data=data&&typeof data==='object'?data:{};
  var active=String(data.active_provider_id||data.provider_id||'');
  var state=String(data.state||'');
  document.querySelectorAll('.api-polling-row[data-provider-id]').forEach(function(row){
    var same=!!active&&row.getAttribute('data-provider-id')===active;
    row.classList.toggle('is-active',same&&state==='trying');
    row.classList.toggle('is-failed',same&&(state==='failed'||state==='timeout'));
    row.classList.toggle('is-success',same&&state==='success');
    var badge=row.querySelector('.api-polling-status');
    if(!badge)return;
    var base=badge.getAttribute('data-base-status')||badge.textContent||'';
    if(!same)badge.textContent=base;
    else if(state==='trying')badge.textContent='调用中';
    else if(state==='timeout')badge.textContent='1 分钟超时';
    else if(state==='failed')badge.textContent='本轮失败';
    else if(state==='success')badge.textContent='正在使用';
  });
}
function chatApplyPollingLiveState(data){
  chatPollingLiveState=data&&typeof data==='object'?Object.assign({},data):null;
  if(!chatPollingLiveState)return;
  var text=apiPollingStatusText(chatPollingLiveState);
  apiPollingStatusState.data=chatPollingLiveState;
  apiPollingStatusApply(text);
  apiPollingPaintRows(chatPollingLiveState);
  if(chatSending){
    var state=String(chatPollingLiveState.state||'');
    if(state==='trying')chatSetStatus(text);
    else if(state==='failed'||state==='timeout')chatSetStatus(text+'，正在切换下一个 API');
    else if(state==='success')chatSetStatus(text+'，正在接收回复');
  }
}
function apiPollingStartStatusRealtime(){
  if(apiPollingStatusTimer)return;
  apiPollingRefreshStatus(true);
  apiPollingStatusTimer=setInterval(function(){
    if(currentPanelTab==='apiconfig'&&currentApiTab==='polling')apiPollingRefreshStatus(true);
  },1000);
}
function apiPollingStopStatusRealtime(){
  if(apiPollingStatusTimer){clearInterval(apiPollingStatusTimer);apiPollingStatusTimer=0}
}
function apiPollingRefreshStatus(force){
  var saved=apiPollingConfig();
  if(!saved.enabled){
    apiPollingStatusApply('单链路（轮询未开启）');
    return;
  }
  var revision=saved.config_revision||apiPollingRevision(saved);
  if(apiPollingStatusState.loading)return;
  if(!force&&apiPollingStatusState.revision===revision&&apiPollingStatusState.data){
    apiPollingStatusApply(apiPollingStatusState.text||'读取中…');
    return;
  }
  apiPollingStatusState.loading=true;
  var requestRevision=revision;
  panelDataFetch(CHAT_POLLING_STATUS_URL+'?config_revision='+encodeURIComponent(revision)+'&_t='+Date.now(),
    {cache:'no-store'},{label:'CK 网关面板 Key'})
    .then(function(resp){return resp.json().then(function(data){
      if(!resp.ok||data.ok===false)throw new Error(data.error||('HTTP '+resp.status));
      return data;
    })})
    .then(function(data){
      var currentData=apiPollingStatusState.data;
      var currentUpdated=Number(currentData&&currentData.status_updated_at||currentData&&currentData.updated_at||0);
      var incomingUpdated=Number(data.status_updated_at||0);
      if(currentUpdated&&incomingUpdated&&incomingUpdated<currentUpdated)return;
      apiPollingStatusState.data=data;
      chatPollingLiveState=data;
      apiPollingStatusApply(apiPollingStatusText(data));
      apiPollingPaintRows(data);
    })
    .catch(function(){
      apiPollingStatusApply('状态暂时读不到');
    })
    .then(function(){
      // 成功或失败都记下 revision，保证同一份配置最多只请求一次。
      if(apiPollingConfig().config_revision===requestRevision)apiPollingStatusState.revision=requestRevision;
      apiPollingStatusState.loading=false;
    });
}
function renderApiIntro(tab){
  return '<div class="api-info-row"><button class="api-info-btn api-info-main" type="button" onclick="toggleInfo(this)" aria-label="查看说明"><span>页面说明</span><i aria-hidden="true">›</i></button><div class="api-info-wrap"><div class="api-info-text">'+esc(tab.info||'')+'</div></div></div>';
}
function renderProviderLibrary(){
  var tab=findApiTab('providers'),list=providerLibraryList();
  var html=apiPageHeadHtml('供应商库','维护 API URL / Key 和模型列表。','<button class="prov-add compact" type="button" onclick="addProvider()">添加供应商</button>');
  html+=renderApiIntro(tab);
  html+='<div class="provider-library-search"><label for="provider-library-search">搜索供应商</label><div><input id="provider-library-search" type="search" autocomplete="off" placeholder="名称、网址、模型或备注" value="'+escAttr(providerLibrarySearchTerm)+'" oninput="filterProviderLibrary(this.value)"><button id="provider-library-search-clear" type="button" onclick="clearProviderLibrarySearch()" aria-label="清空供应商搜索" hidden>×</button></div><small id="provider-library-search-status" role="status"></small></div>';
  if(!list.length){
    html+='<div class="api-empty-callout"><b>还没有供应商</b><p>先添加一个供应商，再到主链路、记忆或召回页选择它。</p><button class="prov-add" type="button" onclick="addProvider()">添加供应商</button></div>';
  }else{
    html+='<div class="api-provider-list">';
    var categories={},loose=[];
    list.forEach(function(p){
      var category=String(p.category||'').trim();
      if(!category){loose.push(p);return}
      (categories[category]||(categories[category]=[])).push(p);
    });
    var view=providerCategoryView(),collapseDefault=list.length>8,opened=false;
    Object.keys(categories).sort(function(a,b){return a.localeCompare(b,'zh-CN')}).forEach(function(category){
      var collapsed=Object.prototype.hasOwnProperty.call(view,category)?view[category]===true:collapseDefault;
      if(!collapsed&&opened)collapsed=true;
      if(!collapsed)opened=true;
      html+='<section class="prov-category'+(collapsed?' collapsed':'')+'" data-category="'+escAttr(category)+'"><div class="prov-category-head"><button type="button" onclick="toggleProviderCategory(this)" aria-expanded="'+(collapsed?'false':'true')+'"><span class="prov-category-chevron">⌄</span><b>'+esc(category)+'</b><small>'+categories[category].length+' 个供应商</small></button><button class="prov-category-rename" type="button" onclick="renameProviderCategory(this)" title="重命名文件夹" aria-label="重命名文件夹 '+escAttr(category)+'">改名</button></div><div class="prov-category-body">';
      categories[category].forEach(function(p){html+=providerCardHtml(p)});
      html+='</div></section>';
    });
    if(loose.length){
      html+='<div class="prov-loose">';
      loose.forEach(function(p){html+=providerCardHtml(p)});
      html+='</div>';
    }
    html+='</div>';
  }
  return html;
}
function providerCardHtml(p){
  var usage=providerUsage(p.id);
  var usageHtml=usage.length?'<div class="prov-usage">'+usage.map(function(x){return '<span>'+esc(x)+'</span>'}).join('')+'</div>':'';
  var models=cleanModelList(p.models,p.model);
  var modelHint=models.length?'<div class="prov-model-hint">上次拉取返回 '+models.length+' 个模型。默认模型可手填；已拉取列表仅展示最近一次接口返回的模型。</div>':'<div class="prov-model-hint">先填 API URL 和 API Key，再拉取模型；也可以直接手填默认模型。</div>';
  var usedLabel=usage.length?(usage.length+' 处使用'):'未使用';
  var category=String(p.category||'').trim();
  var note=String(p.note||'');
  var noteFirst=note.split(/\r?\n/)[0].trim();
  var noteDate=(note.match(/\b\d{4}-\d{2}-\d{2}\b/)||[])[0]||'';
  var categoryOptions=providerCategories();
  var datalistId='prov-categories-'+String(p.id||'').replace(/[^a-zA-Z0-9_-]/g,'');
  var categoryChips=categoryOptions.length?'<div class="prov-category-chips">'+categoryOptions.map(function(value){return '<button type="button" data-value="'+escAttr(value)+'" onclick="setProviderCategoryChip(this)">'+esc(value)+'</button>'}).join('')+'</div>':'';
  var apiType=providerNormalizeApiType(p.api_type,p.url);
  var apiTypeOptions='<option value="claude"'+(apiType==='claude'?' selected':'')+'>Claude 接口</option>'+
    '<option value="openai"'+(apiType==='openai'?' selected':'')+'>OpenAI 接口</option>';
  return '<div class="prov-card" data-id="'+escAttr(p.id)+'">'+
    '<div class="prov-card-head" onclick="toggleProvCard(this)"><div class="prov-title-wrap"><span class="prov-name">'+esc(providerDisplayName(p))+'</span>'+(noteFirst?'<small class="prov-note-preview" title="'+escAttr(note)+'">备注 · '+esc(noteFirst)+'</small>':'')+'<small>'+esc(providerHost(p.url)||'未填写 URL')+'</small></div><div class="prov-card-badges">'+(category?'<span class="prov-status prov-category-badge">'+esc(category)+'</span>':'')+(noteDate?'<span class="prov-status prov-date-badge">日期 '+esc(noteDate.slice(5))+'</span>':'')+'<span class="prov-status prov-status-model">'+models.length+' 模型</span><span class="prov-status '+(usage.length?'prov-status-on':'prov-status-off')+'">'+usedLabel+'</span></div></div>'+
    usageHtml+
    '<div class="prov-card-body">'+
      '<div class="prov-row"><label>名称</label><input class="prov-name-input" type="text" value="'+escAttr(p.name||'')+'" placeholder="给这个供应商起个名字"></div>'+
      '<div class="prov-row"><label>归类（文件夹）</label><input class="prov-category-input" type="text" list="'+escAttr(datalistId)+'" value="'+escAttr(p.category||'')+'" placeholder="选择已有归类或输入新归类"><datalist id="'+escAttr(datalistId)+'">'+categoryOptions.map(function(value){return '<option value="'+escAttr(value)+'"></option>'}).join('')+'</datalist>'+categoryChips+'</div>'+
      '<div class="prov-row prov-row-wide"><label>备注</label><textarea class="prov-note-input" rows="4" placeholder="例：\n限速 3 次/分钟\n只有 opus 能用，sonnet 会 404\n2026-09-01 到期">'+esc(p.note||'')+'</textarea></div>'+
      '<div class="prov-row"><label>API 接口类型</label><select class="prov-api-type">'+apiTypeOptions+'</select></div>'+
      '<div class="prov-row"><label>API Key</label><input class="prov-key" type="text" value="'+escAttr(p.key||'')+'" placeholder="sk-..." autocomplete="off" autocapitalize="off" spellcheck="false"></div>'+
      '<div class="prov-row prov-row-wide"><label>API URL</label><input class="prov-url" type="text" value="'+escAttr(p.url||'')+'" placeholder="https://..." autocapitalize="off" spellcheck="false"></div>'+
      '<div class="prov-row prov-row-wide"><label>默认模型</label><input class="prov-model" type="text" value="'+escAttr(p.model||'')+'" placeholder="模型名称" autocapitalize="off" spellcheck="false"><div class="prov-model-tools"><div class="prov-model-picker">'+modelSearchHtml(models)+'<select class="prov-model-select" onchange="pickProvModel(this)">'+modelOptionsHtml(models,p.model)+'</select></div><button class="prov-fetch-models" type="button" onclick="fetchProviderModels(this)">拉取模型</button></div>'+modelHint+'</div>'+
      providerCacheStrategyHtml(p)+
      '<div class="prov-row prov-row-wide">'+providerPriceHtml(p)+'</div>'+
      '<div class="prov-actions"><button class="btn btn-blue prov-save" type="button" onclick="saveProvider(this)">保存供应商</button></div>'+
      '<button class="prov-del" type="button" onclick="deleteProvider(this)">删除此供应商</button>'+
    '</div></div>';
}
function renderApiAssignments(tab){
  var list=providerLibraryList();
  var html=apiPageHeadHtml(tab.label,'选择此类任务使用的供应商和模型。','');
  html+=renderApiIntro(tab);
  var groups=tab.groups||[];
  if(!list.length){
    html+='<div class="api-empty-callout"><b>先添加供应商</b><p>功能页只负责选择供应商；请到供应商页新增 API URL / Key。</p><button class="prov-add" type="button" onclick="switchApiTab(\'providers\')">去添加供应商</button></div>';
    return html;
  }
  groups.forEach(function(g){if(list.length)html+=assignmentCardHtml(g)});
  return html;
}
function assignmentCardHtml(g){
  var slot=apiGroupSlot(g.key),p=findLibraryProvider(slot.current);
  var selectedModel=slot.model||(p&&p.model)||'';
  var models=p?cleanModelList(p.models,selectedModel):[];
  var providerText=p?('当前供应商：'+providerDisplayName(p)):'当前未选择供应商';
  return '<div class="api-assign-card" data-group="'+escAttr(g.key)+'">'+
    '<div class="api-group-head"><span class="api-group-title">'+esc(g.label)+'</span><button class="api-info-btn small" type="button" onclick="toggleInfo(this)" aria-label="查看说明">说明</button></div>'+
    '<div class="api-info-wrap"><div class="api-info-text">'+esc(g.info)+'</div></div>'+
    '<div class="api-assign-summary'+(p?'':' empty')+'">'+esc(providerText)+'</div>'+
    '<div class="api-assign-grid"><label><span>供应商</span>'+providerPickerHtml(slot.current,{scope:'assign',valueClass:'assign-provider',allowEmpty:true,title:'选择供应商 · '+g.label})+'</label><label><span>模型名</span><input class="assign-model" type="text" value="'+escAttr(selectedModel)+'" placeholder="模型名称" autocapitalize="off" spellcheck="false"></label></div>'+
    '<div class="prov-model-tools"><div class="prov-model-picker">'+modelSearchHtml(models)+'<select class="assign-model-select" onchange="pickAssignModel(this)">'+modelOptionsHtml(models,selectedModel)+'</select></div><button class="prov-fetch-models" type="button" onclick="fetchAssignmentModels(this)">拉取模型</button></div>'+
    '<div class="prov-model-hint">'+(models.length?'上次拉取返回 '+models.length+' 个模型，可直接选择。Key 和站点地址在「供应商库」里管理。':'选择供应商后可拉取模型，也可以直接填写模型名。Key 和站点地址在「供应商库」里管理。')+'</div>'+
    '<div class="prov-actions"><button class="btn btn-blue prov-save" type="button" onclick="saveAssignment(this)">保存配置</button></div>'+
  '</div>';
}
function readProvCard(card){
  function v(sel){var el=card.querySelector(sel);return el?el.value:''}
  var id=card.getAttribute('data-id');
  var old=findLibraryProvider(id);
  return {id:id,name:v('.prov-name-input'),category:v('.prov-category-input'),note:v('.prov-note-input'),url:v('.prov-url'),key:v('.prov-key'),model:v('.prov-model'),models:old&&Array.isArray(old.models)?old.models:[],
    cache_strategy:providerNormalizeCacheStrategy(v('.prov-cache-strategy')),
    pricing:readProvCardPricing(card,old),
    api_type:providerNormalizeApiType(v('.prov-api-type'),v('.prov-url'))};
}
// 先把当前生效价整份铺开再用输入框覆盖，避免只改一个格子就把其余清成 0。
// 注意 Number('')===0：清空的输入框必须当成"没改"。
function readProvCardPricing(card,old){
  var price=providerEffectivePricing(old);
  var kept=providerNormalizePricing(old&&old.pricing);
  var nodes=card.querySelectorAll?card.querySelectorAll('.prov-price-input'):null;
  if(!nodes||!nodes.length)return kept;
  var edited=false;
  var priceScope=card.querySelector?card.querySelector('.prov-price'):null;
  if(priceScope&&priceScope.getAttribute('data-price-edited')==='1')edited=true;
  Array.prototype.forEach.call(nodes,function(node){
    var field=String(node.getAttribute('data-price-field')||'');
    if(!field)return;
    if(field==='currency'){
      var nextCurrency=String(node.value||'').trim().slice(0,4)||'¥';
      if(String(price.currency||'')!==nextCurrency)edited=true;
      price.currency=nextCurrency;
      return;
    }
    var raw=String(node.value===undefined||node.value===null?'':node.value).trim();
    if(!raw)return;
    var n=Number(raw);
    if(isFinite(n)&&n>=0){
      if(Number(price[field])!==n)edited=true;
      price[field]=n;
    }
  });
  if(!kept&&!edited)return null;
  return providerNormalizePricing(price);
}
function addProvider(){
  switchApiTab('providers');
  var id=newProvId();
  apiProviderLibrarySlot().providers.push({id:id,name:'',category:'',note:'',url:'',key:'',model:'',models:[],cache_strategy:'',pricing:null,api_type:'openai'});
  renderApiConfig();
  setTimeout(function(){
    var card=document.querySelector('.prov-card[data-id="'+id+'"]');
    if(card){card.classList.add('expanded');card.scrollIntoView({behavior:'smooth',block:'center'});var ni=card.querySelector('.prov-name-input');if(ni)ni.focus()}
  },30);
}
function pickAssignModel(sel){
  var row=sel.closest('.api-assign-card');if(!row)return;
  var inp=row.querySelector('.assign-model');if(inp&&sel.value)inp.value=sel.value;
}
function fetchModelsForProvider(p){
  return panelDataFetch(PROVIDER_MODELS_URL+'?_t='+Date.now(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:p.url,key:p.key,api_type:providerNormalizeApiType(p.api_type,p.url)})}).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}},function(){return {ok:r.ok,j:{}}})}).then(function(res){
    if(!res.ok||!res.j||!res.j.ok)throw new Error((res.j&&res.j.error)||'拉取失败');
    return cleanModelList(res.j.models,p.model);
  });
}
function fetchProviderModels(btn){
  var card=btn.closest('.prov-card');if(!card)return;
  var d=readProvCard(card);
  if(!d.url.trim()){toast('先填写 API URL');return}
  if(!d.key.trim()){toast('先填写 API Key');return}
  var p=findLibraryProvider(d.id)||{};
  p.id=d.id;p.name=d.name.trim();p.category=d.category.trim();p.note=d.note.trim();p.url=d.url.trim();p.key=d.key.trim();p.model=d.model.trim();
  p.cache_strategy=d.cache_strategy;p.pricing=d.pricing;p.api_type=providerNormalizeApiType(d.api_type,d.url);
  var expanded=Array.from(document.querySelectorAll('.prov-card.expanded')).map(function(el){return el.getAttribute('data-id')});
  var anchorTop=btn.getBoundingClientRect().top;
  var scrollParents=[],ancestor=card.parentElement;
  while(ancestor){if(ancestor.scrollHeight>ancestor.clientHeight)scrollParents.push([ancestor,ancestor.scrollTop]);ancestor=ancestor.parentElement}
  var pageY=window.scrollY;
  btn.disabled=true;var old=btn.textContent;btn.textContent='拉取中...';
  fetchModelsForProvider(p).then(function(models){
    p.models=cleanModelList(models,p.model);
    if(!p.model&&p.models.length)p.model=p.models[0];
    addProviderToLibrary(p,{replaceModels:true});
    return persistAndReload('已拉取 '+p.models.length+' 个模型');
  }).then(function(ok){
    if(ok===false)throw new Error('模型已拉取，但保存失败，请重试');
    renderApiConfig();
    document.querySelectorAll('.prov-card').forEach(function(el){if(expanded.includes(el.getAttribute('data-id')))el.classList.add('expanded')});
    scrollParents.forEach(function(pair){pair[0].scrollTop=pair[1]});window.scrollTo({top:pageY,behavior:'instant'});
    requestAnimationFrame(function(){
      var next=Array.from(document.querySelectorAll('.prov-card')).find(function(el){return el.getAttribute('data-id')===d.id});
      var button=next&&next.querySelector('[onclick="fetchProviderModels(this)"]');
      if(button){var delta=button.getBoundingClientRect().top-anchorTop;var parent=scrollParents.find(function(pair){return pair[0]!==document.body&&pair[0]!==document.documentElement});if(parent)parent[0].scrollTop+=delta;else window.scrollBy({top:delta,behavior:'instant'})}
    });
  })
    .catch(function(e){toast((e&&e.message)?e.message:'拉取模型失败')})
    .finally(function(){btn.disabled=false;btn.textContent=old});
}
function saveProvider(btn){
  var card=btn.closest('.prov-card');if(!card)return;
  var d=readProvCard(card);
  var p=findLibraryProvider(d.id);
  if(!p){
    var fp=providerFingerprint(normalizeProvider(d));
    var list=apiProviderLibrarySlot().providers;
    for(var i=0;i<list.length;i++){if(providerFingerprint(list[i])===fp){p=list[i];break}}
    if(!p){list.push(normalizeProvider(d));p=findLibraryProvider(d.id)}
  }
  p.name=d.name.trim();p.category=d.category.trim();p.note=d.note.trim();p.url=d.url.trim();p.key=d.key.trim();p.model=d.model.trim();p.models=cleanModelList(d.models,p.model);
  p.cache_strategy=d.cache_strategy;
  p.pricing=d.pricing;
  p.api_type=providerNormalizeApiType(d.api_type,d.url);
  // 缓存策略改了以后必须重刷轮询那份镜像并重算 config_revision，
  // 否则网关的别的热实例不会重新拉配置，改了策略还在按旧策略打断点。
  apiPollingSyncFromProviders();
  chatPollingViewPersist();
  btn.disabled=true;var old=btn.textContent;btn.textContent='保存中...';
  return persistAndReload('供应商已保存').then(function(ok){
    if(!ok||!card.isConnected)return ok;
    // 保留正在编辑的明细、其他卡片的草稿和焦点。文件夹归类下次进入时重排。
    var template=document.createElement('div');template.innerHTML=providerCardHtml(p);
    var head=card.querySelector('.prov-card-head'),next=template.querySelector('.prov-card-head');
    if(head&&next){
      var parents=[],node=card.parentElement;
      while(node){parents.push([node,node.scrollTop]);node=node.parentElement}
      var anchor=btn.getBoundingClientRect().top;
      head.innerHTML=next.innerHTML;
      parents.forEach(function(pair){pair[0].scrollTop=pair[1]});
      var scroller=parents.find(function(pair){return pair[0].scrollHeight>pair[0].clientHeight&&/auto|scroll/.test(getComputedStyle(pair[0]).overflowY)});
      if(scroller)scroller[0].scrollTop+=btn.getBoundingClientRect().top-anchor;
    }
    chatRenderMainRouteSummary();
    return ok;
  }).finally(function(){btn.disabled=false;btn.textContent=old});
}
function deleteProvider(btn){
  var card=btn.closest('.prov-card');if(!card)return;
  var id=card.getAttribute('data-id');
  var used=providerUsage(id);
  if(used.length){toast('先在 '+used.join('、')+' 切换供应商');return}
  pendingProvDel={id:id};
  var m=document.getElementById('provDelModal');if(m)m.classList.add('show');
}
function confirmProvDel(){
  if(!pendingProvDel){closeProvDel();return}
  var id=pendingProvDel.id,slot=apiProviderLibrarySlot();
  slot.providers=slot.providers.filter(function(x){return x.id!==id});
  closeProvDel();
  persistAndReload('已删除供应商').then(function(){renderApiConfig()});
}
function readAssignmentRow(row){
  function v(sel){var el=row.querySelector(sel);return el?el.value:''}
  var providerId=v('.assign-provider');
  var p=findLibraryProvider(providerId);
  return {group:row.getAttribute('data-group'),providerId:providerId,model:v('.assign-model'),key:(p&&p.key)||'',url:(p&&p.url)||''};
}
function onAssignProviderChange(sel){
  var row=sel.closest('.api-assign-card');if(!row)return;
  var p=findLibraryProvider(sel.value);
  var input=row.querySelector('.assign-model');if(input)input.value=(p&&p.model)||'';
  var ms=row.querySelector('.assign-model-select');if(ms)ms.innerHTML=modelOptionsHtml(p?p.models:[],(p&&p.model)||'');
  setModelSearchState(row,p?p.models:[]);
  var summary=row.querySelector('.api-assign-summary');if(summary)summary.textContent=p?('当前供应商：'+providerDisplayName(p)):'当前未选择供应商';
  var hint=row.querySelector('.prov-model-hint');
  if(hint){
    var models=p?cleanModelList(p.models,(p&&p.model)||''):[];
    hint.textContent=models.length?'上次拉取返回 '+models.length+' 个模型，可直接选择。Key 和站点地址在「供应商库」里管理。':'选择供应商后可拉取模型，也可以直接填写模型名。Key 和站点地址在「供应商库」里管理。';
  }
}
function saveAssignment(btn){
  var row=btn.closest('.api-assign-card');if(!row)return;
  var d=readAssignmentRow(row),slot=apiGroupSlot(d.group),p=findLibraryProvider(d.providerId);
  if(!p){toast('请选择供应商');return}
  if(!d.model.trim()){toast('请填写模型名');return}
  if(!d.key.trim()){toast('该供应商还没填 API Key，请到「供应商库」补全');return}
  if(!d.url.trim()){toast('该供应商还没填站点地址，请到「供应商库」补全');return}
  slot.current=d.providerId;slot.model=d.model.trim();
  btn.disabled=true;var old=btn.textContent;btn.textContent='保存中...';
  var updates={API_PROVIDERS:apiProviders};
  if(d.group==='recall_rewrite'){
    updates.RECALL_REWRITE_MODEL=slot.model;updates.RECALL_REWRITE_BASE=p.url;updates.RECALL_REWRITE_API_KEY=p.key;
  }
  if(d.group==='fact_extract'){
    updates.FACT_EXTRACT_MODEL=slot.model;updates.FACT_EXTRACT_BASE=p.url;updates.FACT_EXTRACT_API_KEY=p.key;
  }
  keyCfgFetch({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({updates:updates})})
    .then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}},function(){return {ok:r.ok,j:{}}})})
    .then(function(res){if(!res.ok)throw new Error((res.j&&res.j.error)||'保存失败');return reloadGatewayConfig()})
    .then(function(){toast('配置已保存并生效');apiProvidersLoaded=false;return loadApiProviders()})
    .catch(function(e){toast((e&&e.message)?e.message:'保存失败，检查网络')})
    .finally(function(){btn.disabled=false;btn.textContent=old});
}
function fetchAssignmentModels(btn){
  var row=btn.closest('.api-assign-card');if(!row)return;
  var d=readAssignmentRow(row),p=findLibraryProvider(d.providerId);
  if(!p){toast('先选择供应商');return}
  if(!p.url){toast('该供应商还没填站点地址，请到「供应商库」补全');return}
  if(!p.key){toast('该供应商还没填 API Key，请到「供应商库」补全');return}
  var slot=apiGroupSlot(d.group);
  slot.current=d.providerId;slot.model=d.model.trim()||slot.model;
  btn.disabled=true;var old=btn.textContent;btn.textContent='拉取中...';
  fetchModelsForProvider(p).then(function(models){
    p.models=cleanModelList(models,slot.model||p.model);
    if(!slot.model&&p.model)slot.model=p.model;
    if(!slot.model&&p.models.length)slot.model=p.models[0];
    if(!p.model&&p.models.length)p.model=p.models[0];
    return persistAndReload('模型已拉取并保存');
  }).then(function(){renderApiConfig()})
    .catch(function(e){toast((e&&e.message)?e.message:'拉取模型失败')})
    .finally(function(){btn.disabled=false;btn.textContent=old});
}
var apiProvidersLoadInFlight=null;
function loadApiProviders(opts){
  if(apiProvidersLoadInFlight)return apiProvidersLoadInFlight;
  apiProvidersLoadError='';
  apiProvidersLoadInFlight=keyCfgFetch(undefined,opts||{}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(d){
    var prov=(d&&d.providers&&typeof d.providers==='object'&&!Array.isArray(d.providers))?d.providers:{};
    apiDirectConfig={};
    if(d&&Array.isArray(d.keys))d.keys.forEach(function(item){if(item&&item.key)apiDirectConfig[item.key]=item});
    normalizeApiProviders(prov);
    apiProvidersLoaded=true;
    // 把轮询显示开关镜像到本地，聊天页在配置未加载时也能照旧渲染。
    chatPollingViewPersist();
    renderApiConfig();
    chatRenderMainRouteSummary();
    chatRenderWindowApi();
    chatUpdateRuntime(chatLoadConfig());
    return true;
  }).catch(function(e){
    apiProvidersLoaded=false;
    apiProvidersLoadError=(e&&e.message)||'读取失败';
    var body=document.getElementById('api-config-body');
    if(body)body.innerHTML=apiConfigErrorHtml((e&&e.message)||'请确认 CK 网关面板 Key 正确。');
    chatRenderMainRouteSummary();
    chatRenderWindowApi();
    chatUpdateRuntime(chatLoadConfig());
    return false;
  }).then(function(result){
    apiProvidersLoadInFlight=null;
    return result;
  },function(err){
    apiProvidersLoadInFlight=null;
    throw err;
  });
  return apiProvidersLoadInFlight;
}

init();

function chatSelectCompactTab(tab){
  ['trim','digest'].forEach(function(name){var active=name===tab,panel=document.getElementById('chat-compact-'+name),button=document.getElementById('chat-compact-tab-'+name);if(panel)panel.hidden=!active;if(button){button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;}});
}
document.addEventListener('keydown',function(e){if(!e.target.closest||!e.target.closest('.chat-compact-tabs'))return;if(['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key)<0)return;e.preventDefault();var tab=e.key==='Home'?'trim':e.key==='End'?'digest':e.target.id.endsWith('trim')?'digest':'trim';chatSelectCompactTab(tab);document.getElementById('chat-compact-tab-'+tab).focus();});
