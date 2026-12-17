/* Existing event memories reader. */
(function(){
  'use strict';
  var state={key:'',eventSeq:0,eventsLoaded:false};
  function el(id){return document.getElementById(id)}
  function validKey(key){return state.key===key&&storedPanelKey()===key}
  function button(action,label,extra){return '<button type="button" class="btn btn-outline btn-sm" data-mw="'+action+'" '+(extra||'')+'>'+esc(label)+'</button>'}
  function header(title,description,path){return '<header class="ck-notebook-heading"><span class="ck-notebook-stamp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg></span><div><h2>'+title+'</h2><p>'+description+'</p></div></header>'}
  async function request(path,body){
    var key=state.key,controller=new AbortController(),timer=setTimeout(function(){controller.abort()},90000);
    var response;
    try{response=await panelDataFetch(function(authKey){if(authKey!==key)throw new Error('面板 Key 已变化，请重新进入本页。');return GRAPH_API_BASE+path},body===undefined?{cache:'no-store',signal:controller.signal}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal},{label:'记忆工作台'})}
    catch(e){if(e.name==='AbortError')throw new Error('等待超时。服务端可能仍在处理，请稍后核对结果。');throw e}
    finally{clearTimeout(timer)}
    var data;try{data=await response.json()}catch(e){throw new Error('返回内容无法读取，请重试')}
    if(!validKey(key))throw new Error('面板 Key 已变化，请重新进入本页。');
    if(!response.ok||!data||data.ok===false){var error=new Error(data&&data.error||(response.status===404?'请先更新 CK 网关，再使用此功能':'读取失败（HTTP '+response.status+'）'));error.status=response.status;throw error}
    return data;
  }
  function buildEvents(){
    var page=el('tab-events');
    page.innerHTML=header('事件记忆','查看事情的起因、经过与结果，随时核对原始出处。','M5 4h14v16H5zM9 4v16M12 8h4M12 12h4M12 16h2')+'<section id="mw-events" class="mw-reader"></section>';
    page.addEventListener('click',function(e){
      var button=e.target.closest('[data-mw]');if(!button)return;
      var action=button.dataset.mw;
      if(action==='fact')openFactDetail(button.dataset.id);
      else if(action==='events-vps')showEvents(false);
      else if(action==='events-git')showEvents(true);
      else if(action==='events-status'){navTo('status');ckSelectStatusTab('events');}
    });
  }

  async function showEvents(fromGit){
    var key=state.key,seq=(state.eventSeq||0)+1;state.eventSeq=seq;
    var root=el('mw-events');root.hidden=false;root.textContent='正在读取事件记忆…';
    try{
      var data=await request('/ck/event-memories'+(fromGit?'?source=git':''));
      if(!validKey(key)||state.eventSeq!==seq)return;
      var events=data.events.slice().sort(function(a,b){return String(b.latest_date||'').localeCompare(String(a.latest_date||''))||String(b.id||'').localeCompare(String(a.id||''))});
      var git=data.git||{},status=data.status||{};
      root.innerHTML='<header class="mw-reader-head"><h3>事件记忆'+(fromGit?' · Git 备份':'')+'</h3></header><div class="mw-toolbar">'+button('events-vps','刷新 VPS 内容')+button('events-git','拉取 Git 备份')+button('events-status','自动化与状态')+'</div><p class="mw-note">'+esc(fromGit?'这是独立保存的备份，可能包含已失效的旧记录；聊天只召回当前证据有效的事件。':'按最新材料日期从近到远排列；无日期的事件放在最后。点击出处可核对原始 Fact。')+'</p><p role="status">'+events.length+' 条事件 · '+esc(git.status==='synced'?'Git 已同步':git.status==='restored'?'已从 Git 恢复':git.status==='retry'?'Git 同步待重试':'Git 同步待确认')+(status.manual_pending_scopes?' · '+status.manual_pending_scopes+' 组旧材料待人工整理':'')+'</p>'+
        '<label for="mw-event-search">查找事件</label><input id="mw-event-search" type="search" placeholder="输入事件、人物或细节"><p id="mw-event-count" class="mw-note"></p><div id="mw-event-cards"></div><button class="btn btn-outline btn-sm" id="mw-event-more" type="button" hidden>显示更多事件</button>';
      var limit=30;
      function renderCards(){
        var query=el('mw-event-search').value.trim().toLowerCase();
        var matched=events.filter(function(event){return !query||(event.title+' '+event.beats.map(function(b){return b.text}).join(' ')).toLowerCase().includes(query)});
        el('mw-event-cards').innerHTML=matched.slice(0,limit).map(function(event){return '<article class="mw-card"><h4>'+esc(event.title)+'</h4><p class="mw-note">'+esc(event.latest_date?(event.earliest_date!==event.latest_date?event.earliest_date+' 至 '+event.latest_date:event.latest_date):'事件日期未确认')+'</p>'+event.beats.map(function(beat){return '<p>'+esc(beat.text)+'</p><div class="mw-toolbar">'+beat.fact_ids.map(function(fid){return button('fact','查看出处','data-id="'+escAttr(fid)+'"')}).join('')+'</div>'}).join('')+(event.unresolved?'<p class="mw-note">尚未确定：'+esc(event.unresolved)+'</p>':'')+'<details><summary>查看召回正文</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(event.injection)+'</pre><p class="mw-note">这是该事件的正文。实际注入可能包含其他命中事件，并使用网关统一的记忆边界包装。</p></details></article>'}).join('')||'<p>暂无匹配事件。</p>';
        el('mw-event-count').textContent='显示 '+Math.min(limit,matched.length)+' / '+matched.length+' 条';
        el('mw-event-more').hidden=limit>=matched.length;
      }
      el('mw-event-search').oninput=function(){limit=30;renderCards()};
      el('mw-event-more').onclick=function(){limit+=30;renderCards()};
      renderCards();state.eventsLoaded=true;

    }catch(e){if(validKey(key)&&state.eventSeq===seq)root.innerHTML='<p role="alert">'+esc(e.message)+'</p>'+button('events-vps','重新读取')}
  }

  window.memoryWorkbenchEnter=function(tab){
    if(tab!=='events')return;
    var key=storedPanelKey();
    if(state.key!==key){
      state={key:key,eventSeq:state.eventSeq+1,eventsLoaded:false};
      var node=el('tab-events');
      if(node)node.replaceWith(node.cloneNode(false));
    }
    if(!el('mw-events'))buildEvents();
    if(!state.eventsLoaded)showEvents(false);
  };
})();
