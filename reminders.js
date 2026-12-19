(function(root){
  'use strict';

  var DEFAULT_CONFIRM_PHRASE='已续费';
  var DEFAULT_REMIND_TIME='08:00';
  var CACHE_KEY='ckRemindersCacheV1';
  var SCHEDULE_LABELS={
    monthly:'每月固定日',
    interval_days:'每隔固定天数',
    yearly:'每年固定日',
    once:'单次提醒'
  };

  function pad2(n){return String(n).padStart(2,'0')}

  function beijingParts(nowMs){
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    var shifted=new Date(ms+8*3600*1000);
    return {
      year:shifted.getUTCFullYear(),
      month:shifted.getUTCMonth()+1,
      day:shifted.getUTCDate(),
      hour:shifted.getUTCHours(),
      minute:shifted.getUTCMinutes(),
      second:shifted.getUTCSeconds(),
      dateStr:shifted.getUTCFullYear()+'-'+pad2(shifted.getUTCMonth()+1)+'-'+pad2(shifted.getUTCDate()),
      timeStr:pad2(shifted.getUTCHours())+':'+pad2(shifted.getUTCMinutes())
    };
  }

  function daysInMonth(year,month){
    return new Date(Date.UTC(year,month,0)).getUTCDate();
  }

  function parseDateParts(dateStr){
    var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr||'').trim());
    if(!m)return null;
    var y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]);
    if(mo<1||mo>12||d<1||d>daysInMonth(y,mo))return null;
    return {year:y,month:mo,day:d};
  }

  function parseTimeParts(timeStr){
    var m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(timeStr||DEFAULT_REMIND_TIME).trim());
    if(!m)return {hour:8,minute:0,text:DEFAULT_REMIND_TIME};
    return {hour:Number(m[1]),minute:Number(m[2]),text:m[1]+':'+m[2]};
  }

  function formatDateParts(y,m,d){
    return String(y).padStart(4,'0')+'-'+pad2(m)+'-'+pad2(d);
  }

  function addDaysStr(dateStr,deltaDays){
    var p=parseDateParts(dateStr);
    if(!p)return '';
    var dt=new Date(Date.UTC(p.year,p.month-1,p.day+deltaDays));
    return formatDateParts(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
  }

  function diffDaysStr(fromDateStr,toDateStr){
    var a=parseDateParts(fromDateStr),b=parseDateParts(toDateStr);
    if(!a||!b)return 0;
    var msA=Date.UTC(a.year,a.month-1,a.day);
    var msB=Date.UTC(b.year,b.month-1,b.day);
    return Math.round((msB-msA)/86400000);
  }

  function beijingEpochMs(dateStr,timeStr){
    var p=parseDateParts(dateStr);
    if(!p)return null;
    var t=parseTimeParts(timeStr);
    return Date.UTC(p.year,p.month-1,p.day,t.hour-8,t.minute,0,0);
  }

  function effectiveTriggerDate(item){
    if(!item)return '';
    var snooze=String(item.snooze_until_date||'').trim();
    if(snooze&&parseDateParts(snooze))return snooze;
    return String(item.next_due_date||'').trim();
  }

  function effectiveTriggerMs(item){
    var dateStr=effectiveTriggerDate(item);
    if(!dateStr)return null;
    return beijingEpochMs(dateStr,item.remind_time||DEFAULT_REMIND_TIME);
  }

  function isItemDue(item,nowMs){
    if(!item||item.enabled===false||item.completed===true)return false;
    var trigger=effectiveTriggerMs(item);
    if(trigger===null)return false;
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    return ms>=trigger;
  }

  function computeNextDueDate(item,todayStr){
    var schedule=item&&item.schedule_type||'monthly';
    var anchor=parseDateParts(item&&item.next_due_date);
    if(!anchor)return '';
    if(schedule==='once')return '';
    if(schedule==='monthly'){
      var targetDay=Math.max(1,Math.min(31,Number(item.day_of_month)||anchor.day));
      var y=anchor.year,m=anchor.month;
      for(var i=0;i<1200;i++){
        m+=1;
        if(m>12){m=1;y+=1}
        var d=Math.min(targetDay,daysInMonth(y,m));
        var cand=formatDateParts(y,m,d);
        if(cand>todayStr)return cand;
      }
      return '';
    }
    if(schedule==='yearly'){
      var ty=anchor.year;
      var tm=Math.max(1,Math.min(12,Number(item.month_of_year)||anchor.month));
      var td=Math.max(1,Math.min(31,Number(item.day_of_month)||anchor.day));
      for(var j=0;j<200;j++){
        ty+=1;
        var cd=Math.min(td,daysInMonth(ty,tm));
        var ycand=formatDateParts(ty,tm,cd);
        if(ycand>todayStr)return ycand;
      }
      return '';
    }
    if(schedule==='interval_days'){
      var step=Math.max(1,Math.min(3650,Number(item.interval_days)||30));
      var next=addDaysStr(item.next_due_date,step);
      if(next<=todayStr){
        var delta=diffDaysStr(item.next_due_date,todayStr);
        var jumps=Math.floor(delta/step)+1;
        next=addDaysStr(item.next_due_date,jumps*step);
      }
      return next;
    }
    return '';
  }

  function applyResponseLocal(item,text,nowMs){
    var clean=String(text||'').trim();
    if(!clean)throw new Error('请先在输入框填写内容后再提交');
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    var ts=Math.floor(ms/1000);
    var todayStr=beijingParts(ms).dateStr;
    var phrase=String(item.confirm_phrase||DEFAULT_CONFIRM_PHRASE).trim()||DEFAULT_CONFIRM_PHRASE;
    var matched=(clean===phrase);
    var copy=JSON.parse(JSON.stringify(item));
    copy.last_response_at=ts;
    copy.last_response_text=clean;
    copy.last_response_matched=matched;
    copy.updated_at=ts;
    var nextDate='';
    var message='';
    if(matched){
      copy.snooze_until_date='';
      copy.last_confirmed_at=ts;
      if(copy.schedule_type==='once'){
        copy.completed=true;
        nextDate='';
        message='已确认「'+phrase+'」，该单次提醒已完成，后续不再提醒。';
      }else{
        nextDate=computeNextDueDate(copy,todayStr);
        copy.next_due_date=nextDate;
        copy.completed=false;
        message='已确认「'+phrase+'」，本期不再提醒；下次提醒：'+nextDate+' '+(copy.remind_time||DEFAULT_REMIND_TIME)+'。';
      }
    }else{
      nextDate=addDaysStr(todayStr,1);
      copy.snooze_until_date=nextDate;
      copy.completed=false;
      message='已记录「'+clean+'」（未输入「'+phrase+'」），将于明天 '+nextDate+' '+(copy.remind_time||DEFAULT_REMIND_TIME)+'（及之后打开 CK 时）继续提醒。';
    }
    if(!Array.isArray(copy.history))copy.history=[];
    copy.history.push({
      at:ts,
      text:clean,
      matched:matched,
      scheduled_date:item.next_due_date||'',
      next_trigger_date:nextDate,
      next_trigger_time:nextDate?(copy.remind_time||DEFAULT_REMIND_TIME):''
    });
    if(copy.history.length>30)copy.history=copy.history.slice(-30);
    return {
      item:copy,
      outcome:{
        id:copy.id,
        matched:matched,
        confirm_phrase:phrase,
        reply_text:clean,
        completed:copy.completed,
        next_trigger_date:nextDate,
        next_trigger_time:nextDate?(copy.remind_time||DEFAULT_REMIND_TIME):'',
        message:message
      }
    };
  }

  function getDueItems(items,nowMs){
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    return (Array.isArray(items)?items:[])
      .filter(function(item){return isItemDue(item,ms)})
      .sort(function(a,b){
        var ta=effectiveTriggerMs(a)||0,tb=effectiveTriggerMs(b)||0;
        if(ta!==tb)return ta-tb;
        return String(a.id||'').localeCompare(String(b.id||''));
      });
  }

  function sortItemsForDisplay(items,nowMs){
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    function rank(item){
      if(isItemDue(item,ms))return 0;
      if(item.enabled===false)return 3;
      if(item.completed===true)return 4;
      if(item.snooze_until_date)return 1;
      return 2;
    }
    return (Array.isArray(items)?items.slice():[]).sort(function(a,b){
      var ra=rank(a),rb=rank(b);
      if(ra!==rb)return ra-rb;
      var ta=effectiveTriggerMs(a)||Infinity,tb=effectiveTriggerMs(b)||Infinity;
      if(ta!==tb)return ta-tb;
      return (b.updated_at||0)-(a.updated_at||0);
    });
  }

  function describeSchedule(item){
    var time=item&&item.remind_time||DEFAULT_REMIND_TIME;
    if(!item)return '';
    if(item.schedule_type==='monthly')return '每月 '+(item.day_of_month||1)+' 日 · '+time;
    if(item.schedule_type==='interval_days')return '每 '+(item.interval_days||30)+' 天 · '+time;
    if(item.schedule_type==='yearly')return '每年 '+(item.month_of_year||1)+' 月 '+(item.day_of_month||1)+' 日 · '+time;
    return '单次 · '+(item.next_due_date||'')+' '+time;
  }

  function describeStatus(item,nowMs){
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    var todayStr=beijingParts(ms).dateStr;
    if(item.completed)return {kind:'completed',label:'已完成'};
    if(item.enabled===false)return {kind:'paused',label:'已暂停'};
    if(isItemDue(item,ms)){
      var overdue=diffDaysStr(item.next_due_date,todayStr);
      if(overdue>0)return {kind:'due',label:'已逾期 '+overdue+' 天 · 待处理'};
      return {kind:'due',label:'已到点 · 待处理'};
    }
    if(item.snooze_until_date){
      var snoozeDays=diffDaysStr(todayStr,item.snooze_until_date);
      if(snoozeDays===1)return {kind:'snoozed',label:'未续费 · 明天继续提醒'};
      if(snoozeDays>1)return {kind:'snoozed',label:'未续费 · '+snoozeDays+' 天后继续提醒'};
      return {kind:'snoozed',label:'未续费 · 今日 '+(item.remind_time||DEFAULT_REMIND_TIME)+' 继续提醒'};
    }
    var days=diffDaysStr(todayStr,item.next_due_date);
    if(days<=0)return {kind:'upcoming',label:'今日 '+(item.remind_time||DEFAULT_REMIND_TIME)};
    if(days===1)return {kind:'upcoming',label:'明天 '+(item.remind_time||DEFAULT_REMIND_TIME)};
    return {kind:'upcoming',label:days+' 天后'};
  }

  var exported={
    DEFAULT_CONFIRM_PHRASE:DEFAULT_CONFIRM_PHRASE,
    DEFAULT_REMIND_TIME:DEFAULT_REMIND_TIME,
    SCHEDULE_LABELS:SCHEDULE_LABELS,
    beijingParts:beijingParts,
    parseDateParts:parseDateParts,
    parseTimeParts:parseTimeParts,
    addDaysStr:addDaysStr,
    diffDaysStr:diffDaysStr,
    beijingEpochMs:beijingEpochMs,
    effectiveTriggerDate:effectiveTriggerDate,
    effectiveTriggerMs:effectiveTriggerMs,
    isItemDue:isItemDue,
    computeNextDueDate:computeNextDueDate,
    applyResponseLocal:applyResponseLocal,
    getDueItems:getDueItems,
    sortItemsForDisplay:sortItemsForDisplay,
    describeSchedule:describeSchedule,
    describeStatus:describeStatus
  };

  if(typeof module==='object'&&module.exports){
    module.exports=exported;
    return;
  }

  root.CKRemindersCore=exported;

  var PRESETS=[
    {
      label:'Claude 订阅礼品卡充值',
      title:'Claude 订阅礼品卡充值',
      note:'提前检查美区 Apple ID 余额并充值礼品卡，避免 Claude 订阅自动扣款失败。',
      schedule_type:'monthly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    },
    {
      label:'美国 VPS 提前续费',
      title:'美国 VPS 提前续费',
      note:'检查美国固定 IP VPS 到期日并提前续费，防止到期停机影响订阅固定出口。',
      schedule_type:'monthly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    },
    {
      label:'国内 VPS 提前续费',
      title:'国内 VPS 提前续费',
      note:'检查国内 VPS 到期日并提前续费，保证网关与任务中心不断线。',
      schedule_type:'monthly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    },
    {
      label:'年付域名 / 服务续费',
      title:'域名提前续费',
      note:'检查域名到期时间并提前续费。',
      schedule_type:'yearly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    }
  ];

  var state={
    booted:false,
    loaded:false,
    busy:false,
    submitting:false,
    revision:0,
    updatedAt:0,
    writable:true,
    stale:false,
    items:[],
    lastFetchAt:0,
    principal:'',
    banner:'',
    bannerKind:'',
    editingId:null,
    forceItemId:null,
    forcePreviewItem:null,
    forceQueueTotal:0,
    timerId:0,
    fallbackTimerId:0
  };

  function nowMs(){
    if(typeof root.__CK_REMINDERS_NOW_FN==='function'){
      var v=root.__CK_REMINDERS_NOW_FN();
      if(typeof v==='number'&&isFinite(v))return v;
    }
    return Date.now();
  }

  function $(id){return document.getElementById(id)}

  function formatStamp(sec){
    if(!sec)return '—';
    try{
      return new Date(sec*1000).toLocaleString('zh-CN',{
        timeZone:'Asia/Shanghai',
        hour12:false,
        year:'numeric',
        month:'2-digit',
        day:'2-digit',
        hour:'2-digit',
        minute:'2-digit'
      });
    }catch(e){
      var p=beijingParts(sec*1000);
      return p.dateStr+' '+p.timeStr;
    }
  }

  function showNotice(msg){
    if(typeof root.showToast==='function'){
      try{root.showToast(msg)}catch(e){}
    }
  }

  function isAuthenticated(){
    if(typeof root.isPanelAuthenticated==='function'){
      try{return !!root.isPanelAuthenticated()}catch(e){}
    }
    return true;
  }

  function getEndpointAndScope(){
    var endpoint='',key='';
    if(typeof root.chatLoadConfig==='function'&&typeof root.chatEndpoint==='function'){
      try{
        var cfg=root.chatLoadConfig();
        key=String(cfg&&cfg.panelKey||'').trim();
        var chatUrl=root.chatEndpoint(cfg);
        if(chatUrl)endpoint=chatUrl.replace(/\/chat$/,'/reminders');
      }catch(e){}
    }
    if(!endpoint&&typeof root.GATEWAY_BASE==='string'&&root.GATEWAY_BASE){
      endpoint=root.GATEWAY_BASE.replace(/\/+$/,'')+'/ck/reminders';
    }
    if(!key&&typeof root.panelAuthKey==='string'){
      key=root.panelAuthKey.trim();
    }
    if(!key&&typeof root.readStoredPanelKey==='function'){
      try{key=String(root.readStoredPanelKey()||'').trim()}catch(e){}
    }
    return {
      url:endpoint?(endpoint+(key?('?key='+encodeURIComponent(key)):'')):'',
      scope:endpoint+'|'+key
    };
  }

  function readLocalCache(scope){
    try{
      var raw=root.localStorage.getItem(CACHE_KEY);
      if(!raw)return null;
      var parsed=JSON.parse(raw);
      if(!parsed||!Array.isArray(parsed.items))return null;
      if(scope&&parsed.scope&&parsed.scope!==scope)return null;
      return parsed;
    }catch(e){
      return null;
    }
  }

  function writeLocalCache(scope){
    try{
      root.localStorage.setItem(CACHE_KEY,JSON.stringify({
        scope:scope||state.principal||'',
        revision:state.revision,
        updatedAt:state.updatedAt,
        savedAt:Math.floor(nowMs()/1000),
        items:state.items
      }));
    }catch(e){}
  }

  function applyServerDoc(data,scope){
    if(!data||!Array.isArray(data.items))return;
    state.loaded=true;
    state.revision=Number.isInteger(data.revision)?data.revision:0;
    state.updatedAt=Number(data.updated_at)||0;
    state.writable=data.writable!==false;
    state.stale=!!data.stale;
    state.items=data.items;
    state.lastFetchAt=nowMs();
    if(scope)state.principal=scope;
    writeLocalCache(scope||state.principal);
  }

  function setBanner(text,kind){
    state.banner=text||'';
    state.bannerKind=kind||'';
    renderPage();
  }

  function updateNavBadge(){
    var badge=$('ck-reminders-nav-badge');
    if(!badge)return;
    var due=getDueItems(state.items,nowMs());
    if(due.length>0){
      badge.textContent=due.length+' 待办';
      badge.className='is-due';
      return;
    }
    var active=state.items.filter(function(it){return it.enabled!==false&&!it.completed});
    if(active.length>0){
      var sorted=sortItemsForDisplay(active,nowMs());
      var next=sorted[0];
      var days=diffDaysStr(beijingParts(nowMs()).dateStr,effectiveTriggerDate(next));
      if(days<=3&&days>=0){
        badge.textContent=days===0?'今日':days===1?'明天':days+'天后';
        badge.className='is-upcoming';
        return;
      }
    }
    badge.textContent='';
    badge.className='';
  }

  function buildForceModalOnce(){
    if($('ck-reminder-force-modal'))return;
    var wrap=document.createElement('div');
    wrap.id='ck-reminder-force-modal';
    wrap.className='rem-force-backdrop';
    wrap.setAttribute('role','dialog');
    wrap.setAttribute('aria-modal','true');
    wrap.setAttribute('aria-labelledby','ck-rem-force-title');
    wrap.innerHTML=
      '<div class="rem-force-card" id="ck-rem-force-card">'+
        '<div class="rem-force-preview-bar" id="ck-rem-force-preview-bar" hidden>'+
          '<span>演练预览模式 · 提交不会修改真实提醒日期</span>'+
          '<button type="button" class="rem-btn rem-btn-sm" id="ck-rem-force-preview-close">退出预览</button>'+
        '</div>'+
        '<div class="rem-force-top">'+
          '<span class="rem-force-pill" id="ck-rem-force-pill">到点强制提醒</span>'+
          '<span class="rem-force-counter" id="ck-rem-force-counter"></span>'+
        '</div>'+
        '<h3 class="rem-force-title" id="ck-rem-force-title"></h3>'+
        '<div class="rem-force-meta" id="ck-rem-force-meta"></div>'+
        '<div class="rem-force-note" id="ck-rem-force-note" hidden></div>'+
        '<div class="rem-force-prev" id="ck-rem-force-prev" hidden></div>'+
        '<div class="rem-force-rule" id="ck-rem-force-rule"></div>'+
        '<form class="rem-force-form" id="ck-rem-force-form" novalidate>'+
          '<input type="text" class="rem-force-input" id="ck-rem-force-input" autocomplete="off" spellcheck="false" enterkeyhint="done" />'+
          '<div class="rem-force-feedback" id="ck-rem-force-feedback" aria-live="polite"></div>'+
          '<button type="submit" class="rem-btn rem-btn-primary rem-force-submit" id="ck-rem-force-submit">提交确认</button>'+
        '</form>'+
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener('click',function(e){
      if(e.target===wrap){
        if(state.forcePreviewItem){
          closeForceModal();
          return;
        }
        shakeForceCard('请先在输入框填写内容后再提交，无法跳过。');
      }
    });

    $('ck-rem-force-preview-close').addEventListener('click',function(){
      closeForceModal();
    });

    $('ck-rem-force-form').addEventListener('submit',function(e){
      e.preventDefault();
      handleForceSubmit();
    });

    document.addEventListener('keydown',function(e){
      if(!wrap.classList.contains('open'))return;
      if(e.key==='Escape'){
        if(state.forcePreviewItem){
          closeForceModal();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        shakeForceCard('当前为强制提醒，需在输入框提交后才能继续。');
      }
    },true);
  }

  function buildEditorModalOnce(){
    if($('ck-reminder-editor-modal'))return;
    var wrap=document.createElement('div');
    wrap.id='ck-reminder-editor-modal';
    wrap.className='rem-dialog-backdrop';
    wrap.setAttribute('role','dialog');
    wrap.setAttribute('aria-modal','true');
    wrap.setAttribute('aria-labelledby','ck-rem-editor-title');
    wrap.innerHTML=
      '<div class="rem-dialog-card">'+
        '<div class="rem-dialog-head">'+
          '<h3 id="ck-rem-editor-title">新建强制提醒</h3>'+
          '<button type="button" class="rem-dialog-close" id="ck-rem-editor-close" aria-label="关闭">×</button>'+
        '</div>'+
        '<div class="rem-presets" id="ck-rem-editor-presets"></div>'+
        '<form id="ck-rem-editor-form" novalidate>'+
          '<div class="rem-form-grid">'+
            '<div class="rem-field wide">'+
              '<label for="ck-rem-f-title">提醒名称</label>'+
              '<input id="ck-rem-f-title" type="text" maxlength="80" placeholder="例如：Claude 订阅礼品卡充值" required />'+
            '</div>'+
            '<div class="rem-field">'+
              '<label for="ck-rem-f-schedule">重复周期</label>'+
              '<select id="ck-rem-f-schedule">'+
                '<option value="monthly">每月固定日</option>'+
                '<option value="interval_days">每隔固定天数</option>'+
                '<option value="yearly">每年固定日</option>'+
                '<option value="once">单次提醒</option>'+
              '</select>'+
            '</div>'+
            '<div class="rem-field">'+
              '<label for="ck-rem-f-time">提醒时间（北京时间）</label>'+
              '<input id="ck-rem-f-time" type="time" value="08:00" required />'+
            '</div>'+
            '<div class="rem-field">'+
              '<label for="ck-rem-f-date">下次提醒日期</label>'+
              '<input id="ck-rem-f-date" type="date" required />'+
            '</div>'+
            '<div class="rem-field" id="ck-rem-f-day-wrap">'+
              '<label for="ck-rem-f-day">每月几号（1-31）</label>'+
              '<input id="ck-rem-f-day" type="number" min="1" max="31" value="1" />'+
              '<small>若当月不足该天数会自动落到月底最后一天</small>'+
            '</div>'+
            '<div class="rem-field" id="ck-rem-f-interval-wrap" hidden>'+
              '<label for="ck-rem-f-interval">间隔天数</label>'+
              '<input id="ck-rem-f-interval" type="number" min="1" max="3650" value="30" />'+
            '</div>'+
            '<div class="rem-field" id="ck-rem-f-month-wrap" hidden>'+
              '<label for="ck-rem-f-month">每年几月（1-12）</label>'+
              '<input id="ck-rem-f-month" type="number" min="1" max="12" value="1" />'+
            '</div>'+
            '<div class="rem-field wide">'+
              '<label for="ck-rem-f-phrase">结束本期确认口令</label>'+
              '<input id="ck-rem-f-phrase" type="text" maxlength="30" value="已续费" placeholder="已续费" />'+
              '<small>只有精确输入这个词才会结束本期；输入其他任意内容则明天同时间继续提醒。</small>'+
            '</div>'+
            '<div class="rem-field wide">'+
              '<label for="ck-rem-f-note">备注说明（可选）</label>'+
              '<textarea id="ck-rem-f-note" maxlength="500" placeholder="可写到期日、金额、账号提示等（勿存密码）"></textarea>'+
            '</div>'+
          '</div>'+
          '<div class="rem-form-preview" id="ck-rem-f-preview"></div>'+
          '<div class="rem-form-error" id="ck-rem-f-error"></div>'+
          '<div class="rem-dialog-foot">'+
            '<button type="button" class="rem-btn" id="ck-rem-editor-cancel">取消</button>'+
            '<button type="submit" class="rem-btn rem-btn-primary" id="ck-rem-editor-save">保存提醒</button>'+
          '</div>'+
        '</form>'+
      '</div>';
    document.body.appendChild(wrap);

    var presetsBox=$('ck-rem-editor-presets');
    var pLabel=document.createElement('span');
    pLabel.className='rem-presets-label';
    pLabel.textContent='快捷模板：';
    presetsBox.appendChild(pLabel);
    PRESETS.forEach(function(preset){
      var btn=document.createElement('button');
      btn.type='button';
      btn.className='rem-preset-chip';
      btn.textContent=preset.label;
      btn.addEventListener('click',function(){applyPresetToEditor(preset)});
      presetsBox.appendChild(btn);
    });

    $('ck-rem-editor-close').addEventListener('click',closeEditorModal);
    $('ck-rem-editor-cancel').addEventListener('click',closeEditorModal);
    wrap.addEventListener('click',function(e){if(e.target===wrap)closeEditorModal()});
    $('ck-rem-f-schedule').addEventListener('change',syncEditorFieldVisibility);
    ['ck-rem-f-date','ck-rem-f-time','ck-rem-f-day','ck-rem-f-interval','ck-rem-f-month','ck-rem-f-phrase'].forEach(function(id){
      $(id).addEventListener('input',function(){
        if(id==='ck-rem-f-date')syncDayMonthFromDate();
        updateEditorPreview();
      });
    });
    $('ck-rem-editor-form').addEventListener('submit',function(e){
      e.preventDefault();
      submitEditorForm();
    });
  }

  function shakeForceCard(msg){
    var card=$('ck-rem-force-card');
    var fb=$('ck-rem-force-feedback');
    if(fb){fb.className='rem-force-feedback';fb.textContent=msg}
    if(card){
      card.classList.remove('is-shake');
      void card.offsetWidth;
      card.classList.add('is-shake');
    }
    var input=$('ck-rem-force-input');
    if(input)input.focus();
  }

  function openForceModalFor(item,opts){
    opts=opts||{};
    buildForceModalOnce();
    var modal=$('ck-reminder-force-modal');
    var preview=!!opts.preview;
    state.forcePreviewItem=preview?item:null;
    state.forceItemId=preview?null:item.id;
    state.forceQueueTotal=preview?1:(opts.total||1);

    var phrase=String(item.confirm_phrase||DEFAULT_CONFIRM_PHRASE).trim()||DEFAULT_CONFIRM_PHRASE;
    var timeStr=item.remind_time||DEFAULT_REMIND_TIME;
    var todayStr=beijingParts(nowMs()).dateStr;
    var overdue=diffDaysStr(item.next_due_date,todayStr);

    $('ck-rem-force-preview-bar').hidden=!preview;
    $('ck-rem-force-pill').textContent=preview
      ?'演练预览 · 强制提醒'
      :(overdue>0?'已逾期 '+overdue+' 天 · 强制提醒':'到点强制提醒');
    $('ck-rem-force-counter').textContent=preview
      ?'预览模式'
      :(state.forceQueueTotal>1?('待处理 1 / '+state.forceQueueTotal+' 条'):'待处理 1 条');
    $('ck-rem-force-title').textContent=item.title||'未命名提醒';

    var metaParts=['周期：'+describeSchedule(item),'原定日期：'+(item.next_due_date||'')+' '+timeStr];
    if(item.snooze_until_date){
      metaParts.push('本次顺延提醒：'+item.snooze_until_date+' '+timeStr);
    }
    $('ck-rem-force-meta').textContent=metaParts.join(' · ');

    var noteEl=$('ck-rem-force-note');
    if(item.note){
      noteEl.hidden=false;
      noteEl.textContent=item.note;
    }else{
      noteEl.hidden=true;
      noteEl.textContent='';
    }

    var prevEl=$('ck-rem-force-prev');
    if(item.last_response_at&&item.last_response_matched===false&&item.last_response_text){
      prevEl.hidden=false;
      prevEl.textContent='上次（'+formatStamp(item.last_response_at)+'）你回复了「'+item.last_response_text+'」，尚未确认完成。';
    }else{
      prevEl.hidden=true;
      prevEl.textContent='';
    }

    var ruleEl=$('ck-rem-force-rule');
    ruleEl.innerHTML='';
    var s1=document.createTextNode('已完成请精确输入 ');
    var b1=document.createElement('strong');
    b1.textContent='「'+phrase+'」';
    var s2=document.createTextNode('，本期将不再提醒；输入其他任意文字将记为未完成，并于明天 '+timeStr+'（及之后打开 CK 时）继续强制提醒。');
    ruleEl.append(s1,b1,s2);

    var input=$('ck-rem-force-input');
    input.value='';
    input.placeholder='请输入「'+phrase+'」或填写未续费说明';
    input.disabled=false;

    var fb=$('ck-rem-force-feedback');
    fb.className='rem-force-feedback';
    fb.textContent='';

    var submitBtn=$('ck-rem-force-submit');
    submitBtn.disabled=false;
    submitBtn.textContent=preview?'演练提交':'提交确认';

    modal.classList.add('open');
    document.body.classList.add('ck-rem-force-open');
    setTimeout(function(){try{input.focus()}catch(e){}},40);
  }

  function closeForceModal(){
    var modal=$('ck-reminder-force-modal');
    if(modal)modal.classList.remove('open');
    document.body.classList.remove('ck-rem-force-open');
    state.forceItemId=null;
    state.forcePreviewItem=null;
    state.forceQueueTotal=0;
  }

  function checkDueAndEnforce(){
    updateNavBadge();
    if(!isAuthenticated())return;
    if(state.forcePreviewItem)return;
    var due=getDueItems(state.items,nowMs());
    if(!due.length){
      if(state.forceItemId)closeForceModal();
      return;
    }
    var modal=$('ck-reminder-force-modal');
    if(modal&&modal.classList.contains('open')&&state.forceItemId){
      var stillDue=due.find(function(it){return it.id===state.forceItemId});
      if(stillDue){
        state.forceQueueTotal=due.length;
        var counter=$('ck-rem-force-counter');
        if(counter)counter.textContent=due.length>1?('待处理 1 / '+due.length+' 条'):'待处理 1 条';
        return;
      }
    }
    openForceModalFor(due[0],{preview:false,total:due.length});
  }

  async function apiRequest(method,body,retried){
    var target=getEndpointAndScope();
    if(!target.url)throw new Error('尚未配置网关地址');
    var controller=new AbortController();
    var timer=setTimeout(function(){controller.abort()},18000);
    try{
      var init=method==='POST'
        ?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal}
        :{cache:'no-store',signal:controller.signal};
      var resp=await fetch(target.url,init);
      var data=null;
      try{data=await resp.json()}catch(e){data=null}
      if(resp.status===409&&method==='POST'&&data&&Array.isArray(data.items)){
        applyServerDoc(data,target.scope);
        renderPage();
        if(!retried&&body&&typeof body==='object'){
          if(body.action==='respond'){
            var refreshed=state.items.find(function(it){return it.id===body.id});
            if(!refreshed||!isItemDue(refreshed,nowMs())){
              return {ok:true,items:state.items,revision:state.revision,outcome:{already_handled:true,message:'该提醒已在另一设备处理，已为你同步最新状态。'}};
            }
          }
          var retryBody=Object.assign({},body,{revision:state.revision});
          return apiRequest('POST',retryBody,true);
        }
      }
      if(!resp.ok||!data||data.ok!==true){
        throw new Error((data&&data.error)||('请求失败（HTTP '+resp.status+'）'));
      }
      applyServerDoc(data,target.scope);
      return data;
    }finally{
      clearTimeout(timer);
    }
  }

  async function handleForceSubmit(){
    if(state.submitting)return;
    var input=$('ck-rem-force-input');
    var fb=$('ck-rem-force-feedback');
    var submitBtn=$('ck-rem-force-submit');
    var text=String(input&&input.value||'').trim();
    var currentItem=state.forcePreviewItem||state.items.find(function(it){return it.id===state.forceItemId});
    if(!currentItem){
      closeForceModal();
      return;
    }
    var phrase=String(currentItem.confirm_phrase||DEFAULT_CONFIRM_PHRASE).trim()||DEFAULT_CONFIRM_PHRASE;
    if(!text){
      shakeForceCard('请先输入「'+phrase+'」或说明未续费原因后再提交。');
      return;
    }

    if(state.forcePreviewItem){
      var sim=applyResponseLocal(state.forcePreviewItem,text,nowMs());
      fb.className='rem-force-feedback '+(sim.outcome.matched?'is-ok':'');
      fb.textContent='【演练结果】'+sim.outcome.message;
      input.value='';
      return;
    }

    state.submitting=true;
    submitBtn.disabled=true;
    submitBtn.textContent='正在保存…';
    input.disabled=true;
    fb.className='rem-force-feedback';
    fb.textContent='';

    try{
      var res=await apiRequest('POST',{
        action:'respond',
        id:currentItem.id,
        text:text,
        revision:state.revision
      });
      var msg=(res&&res.outcome&&res.outcome.message)||'已保存处理结果。';
      showNotice(msg);
      state.banner=msg;
      state.bannerKind=res&&res.outcome&&res.outcome.matched?'':'is-warn';
      closeForceModal();
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      fb.className='rem-force-feedback';
      fb.textContent='保存失败：'+(err&&err.message||'网络异常，请重试');
      submitBtn.disabled=false;
      submitBtn.textContent='重试提交';
      input.disabled=false;
      try{input.focus()}catch(e){}
    }finally{
      state.submitting=false;
    }
  }

  function applyPresetToEditor(preset){
    var today=beijingParts(nowMs()).dateStr;
    $('ck-rem-f-title').value=preset.title||'';
    $('ck-rem-f-schedule').value=preset.schedule_type||'monthly';
    $('ck-rem-f-time').value=preset.remind_time||DEFAULT_REMIND_TIME;
    $('ck-rem-f-date').value=today;
    $('ck-rem-f-phrase').value=preset.confirm_phrase||DEFAULT_CONFIRM_PHRASE;
    $('ck-rem-f-note').value=preset.note||'';
    syncDayMonthFromDate();
    syncEditorFieldVisibility();
    updateEditorPreview();
  }

  function syncDayMonthFromDate(){
    var parts=parseDateParts($('ck-rem-f-date').value);
    if(!parts)return;
    $('ck-rem-f-day').value=String(parts.day);
    $('ck-rem-f-month').value=String(parts.month);
  }

  function syncEditorFieldVisibility(){
    var type=$('ck-rem-f-schedule').value;
    $('ck-rem-f-day-wrap').hidden=(type!=='monthly'&&type!=='yearly');
    $('ck-rem-f-interval-wrap').hidden=(type!=='interval_days');
    $('ck-rem-f-month-wrap').hidden=(type!=='yearly');
    updateEditorPreview();
  }

  function updateEditorPreview(){
    var box=$('ck-rem-f-preview');
    if(!box)return;
    var dateVal=$('ck-rem-f-date').value||beijingParts(nowMs()).dateStr;
    var timeVal=$('ck-rem-f-time').value||DEFAULT_REMIND_TIME;
    var phrase=String($('ck-rem-f-phrase').value||'').trim()||DEFAULT_CONFIRM_PHRASE;
    var type=$('ck-rem-f-schedule').value;
    var fake={
      schedule_type:type,
      next_due_date:dateVal,
      day_of_month:Number($('ck-rem-f-day').value)||1,
      month_of_year:Number($('ck-rem-f-month').value)||1,
      interval_days:Number($('ck-rem-f-interval').value)||30,
      remind_time:timeVal
    };
    box.textContent='规则预览：'+describeSchedule(fake)+'。若 '+dateVal+' '+timeVal+' 未打开 CK，将在该时刻后首次打开 CK 时立刻强制弹窗；输入「'+phrase+'」结束本期，输入其他内容则第二天 '+timeVal+' 继续提醒。';
  }

  function openEditorModal(item,preset){
    buildEditorModalOnce();
    var isEdit=!!item;
    state.editingId=isEdit?item.id:null;
    $('ck-rem-editor-title').textContent=isEdit?'编辑强制提醒':'新建强制提醒';
    $('ck-rem-editor-presets').hidden=isEdit;
    $('ck-rem-f-error').textContent='';
    var today=beijingParts(nowMs()).dateStr;
    if(isEdit){
      $('ck-rem-f-title').value=item.title||'';
      $('ck-rem-f-schedule').value=item.schedule_type||'monthly';
      $('ck-rem-f-time').value=item.remind_time||DEFAULT_REMIND_TIME;
      $('ck-rem-f-date').value=item.next_due_date||today;
      $('ck-rem-f-day').value=String(item.day_of_month||1);
      $('ck-rem-f-month').value=String(item.month_of_year||1);
      $('ck-rem-f-interval').value=String(item.interval_days||30);
      $('ck-rem-f-phrase').value=item.confirm_phrase||DEFAULT_CONFIRM_PHRASE;
      $('ck-rem-f-note').value=item.note||'';
    }else if(preset){
      applyPresetToEditor(preset);
    }else{
      $('ck-rem-f-title').value='';
      $('ck-rem-f-schedule').value='monthly';
      $('ck-rem-f-time').value=DEFAULT_REMIND_TIME;
      $('ck-rem-f-date').value=today;
      $('ck-rem-f-interval').value='30';
      $('ck-rem-f-phrase').value=DEFAULT_CONFIRM_PHRASE;
      $('ck-rem-f-note').value='';
      syncDayMonthFromDate();
    }
    syncEditorFieldVisibility();
    updateEditorPreview();
    $('ck-reminder-editor-modal').classList.add('open');
    setTimeout(function(){try{$('ck-rem-f-title').focus()}catch(e){}},30);
  }

  function closeEditorModal(){
    var modal=$('ck-reminder-editor-modal');
    if(modal)modal.classList.remove('open');
    state.editingId=null;
  }

  async function submitEditorForm(){
    var errEl=$('ck-rem-f-error');
    var saveBtn=$('ck-rem-editor-save');
    errEl.textContent='';
    var title=String($('ck-rem-f-title').value||'').trim();
    var scheduleType=$('ck-rem-f-schedule').value;
    var remindTime=$('ck-rem-f-time').value||DEFAULT_REMIND_TIME;
    var nextDueDate=$('ck-rem-f-date').value;
    var phrase=String($('ck-rem-f-phrase').value||'').trim()||DEFAULT_CONFIRM_PHRASE;
    var note=String($('ck-rem-f-note').value||'').trim();

    if(!title){errEl.textContent='请填写提醒名称';return}
    if(!parseDateParts(nextDueDate)){errEl.textContent='请选择有效的下次提醒日期';return}

    var itemPayload={
      title:title,
      note:note,
      schedule_type:scheduleType,
      remind_time:remindTime,
      next_due_date:nextDueDate,
      day_of_month:Number($('ck-rem-f-day').value)||parseDateParts(nextDueDate).day,
      month_of_year:Number($('ck-rem-f-month').value)||parseDateParts(nextDueDate).month,
      interval_days:Number($('ck-rem-f-interval').value)||30,
      confirm_phrase:phrase
    };
    if(state.editingId)itemPayload.id=state.editingId;

    saveBtn.disabled=true;
    saveBtn.textContent='保存中…';
    try{
      await apiRequest('POST',{
        action:'upsert',
        item:itemPayload,
        revision:state.revision
      });
      var wasEdit=!!state.editingId;
      closeEditorModal();
      showNotice(wasEdit?'提醒已更新':'已添加强制提醒');
      state.banner=wasEdit?'提醒设置已同步保存。':'新提醒已添加并同步到云端。';
      state.bannerKind='';
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      errEl.textContent='保存失败：'+(err&&err.message||'请稍后重试');
    }finally{
      saveBtn.disabled=false;
      saveBtn.textContent='保存提醒';
    }
  }

  async function toggleReminder(item){
    try{
      await apiRequest('POST',{
        action:'toggle',
        id:item.id,
        enabled:item.enabled===false,
        revision:state.revision
      });
      showNotice(item.enabled===false?'已启用提醒':'已暂停提醒');
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      setBanner('切换状态失败：'+(err&&err.message||'网络异常'),'is-error');
    }
  }

  async function deleteReminder(item){
    var ok=typeof root.confirm==='function'?root.confirm('确定删除提醒「'+item.title+'」吗？删除后无法恢复。'):true;
    if(!ok)return;
    try{
      await apiRequest('POST',{
        action:'delete',
        id:item.id,
        revision:state.revision
      });
      showNotice('已删除提醒');
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      setBanner('删除失败：'+(err&&err.message||'网络异常'),'is-error');
    }
  }

  function renderPage(){
    updateNavBadge();
    var rootEl=$('tab-reminders');
    if(!rootEl)return;
    var container=$('ck-reminders-app');
    if(!container)return;

    var now=nowMs();
    var due=getDueItems(state.items,now);
    var activeCount=state.items.filter(function(it){return it.enabled!==false&&!it.completed}).length;
    var sorted=sortItemsForDisplay(state.items,now);

    var nextLabel='暂无待提醒';
    var nextActive=sorted.find(function(it){return it.enabled!==false&&!it.completed});
    if(nextActive){
      var effDate=effectiveTriggerDate(nextActive);
      nextLabel=isItemDue(nextActive,now)?'已到点待处理':(effDate.slice(5)+' '+(nextActive.remind_time||DEFAULT_REMIND_TIME));
    }

    $('rem-stat-due').textContent=String(due.length);
    $('rem-stat-due-card').classList.toggle('is-due',due.length>0);
    $('rem-stat-active').textContent=String(activeCount);
    $('rem-stat-next').textContent=nextLabel;

    var refreshBtn=$('rem-refresh-btn');
    if(refreshBtn){
      refreshBtn.disabled=state.busy;
      refreshBtn.textContent=state.busy?'同步中…':'刷新同步';
    }

    var bannerEl=$('rem-banner');
    var bannerText=state.banner;
    var bannerKind=state.bannerKind;
    if(!bannerText&&state.stale){
      bannerText='当前显示本地缓存数据（云端暂不可读），网络恢复后会自动同步。';
      bannerKind='is-warn';
    }
    if(bannerEl){
      bannerEl.hidden=!bannerText;
      bannerEl.className='rem-banner'+(bannerKind?' '+bannerKind:'');
      bannerEl.textContent=bannerText;
    }

    var listEl=$('rem-list');
    listEl.replaceChildren();

    if(!state.loaded&&state.busy&&!state.items.length){
      var loading=document.createElement('div');
      loading.className='rem-empty';
      loading.textContent='正在同步提醒清单…';
      listEl.appendChild(loading);
      return;
    }

    if(!sorted.length){
      var empty=document.createElement('div');
      empty.className='rem-empty';
      var h3=document.createElement('h3');
      h3.textContent='还没有设置强制提醒';
      var p=document.createElement('p');
      p.textContent='添加需要按时处理的事项（如 Claude 订阅礼品卡充值、VPS 提前续费）。到日子并过了设定时间后，打开 CK 就会全屏强制提醒，只有输入「已续费」才会结束本期；输入其他内容则明天同时间继续提醒。';
      var presetsWrap=document.createElement('div');
      presetsWrap.className='rem-presets';
      presetsWrap.style.justifyContent='center';
      PRESETS.forEach(function(preset){
        var btn=document.createElement('button');
        btn.type='button';
        btn.className='rem-preset-chip';
        btn.textContent='+ '+preset.label;
        btn.addEventListener('click',function(){openEditorModal(null,preset)});
        presetsWrap.appendChild(btn);
      });
      empty.append(h3,p,presetsWrap);
      listEl.appendChild(empty);
      return;
    }

    sorted.forEach(function(item){
      var status=describeStatus(item,now);
      var card=document.createElement('article');
      card.className='rem-card is-'+status.kind;
      card.setAttribute('data-rem-id',item.id);

      var top=document.createElement('div');
      top.className='rem-card-top';
      var titleWrap=document.createElement('div');
      titleWrap.className='rem-card-title-wrap';
      var title=document.createElement('h3');
      title.className='rem-card-title';
      title.textContent=item.title;
      titleWrap.appendChild(title);
      if(item.note){
        var note=document.createElement('p');
        note.className='rem-card-note';
        note.textContent=item.note;
        titleWrap.appendChild(note);
      }
      var badge=document.createElement('span');
      badge.className='rem-badge is-'+status.kind;
      badge.textContent=status.label;
      top.append(titleWrap,badge);
      card.appendChild(top);

      var meta=document.createElement('div');
      meta.className='rem-meta';
      var effDate=effectiveTriggerDate(item);
      var timeStr=item.remind_time||DEFAULT_REMIND_TIME;
      var metaEntries=[
        ['周期',describeSchedule(item)],
        ['下次弹出',item.completed?'不再提醒':(effDate+' '+timeStr)],
        ['确认口令','「'+(item.confirm_phrase||DEFAULT_CONFIRM_PHRASE)+'」']
      ];
      if(item.snooze_until_date&&item.next_due_date){
        metaEntries.splice(1,0,['本期原定',item.next_due_date+' '+timeStr]);
      }
      metaEntries.forEach(function(pair){
        var sp=document.createElement('span');
        sp.append(document.createTextNode(pair[0]+'：'));
        var st=document.createElement('strong');
        st.textContent=pair[1];
        sp.appendChild(st);
        meta.appendChild(sp);
      });
      card.appendChild(meta);

      if(item.last_response_at&&item.last_response_text){
        var last=document.createElement('div');
        last.className='rem-last-reply';
        last.textContent='最近回复（'+formatStamp(item.last_response_at)+'）：「'+item.last_response_text+'」'+(item.last_response_matched?' · 已确认完成':' · 未匹配口令，已顺延次日提醒');
        card.appendChild(last);
      }

      var actions=document.createElement('div');
      actions.className='rem-card-actions';

      if(status.kind==='due'){
        var handleBtn=document.createElement('button');
        handleBtn.type='button';
        handleBtn.className='rem-btn rem-btn-primary rem-btn-sm';
        handleBtn.textContent='立即处理';
        handleBtn.addEventListener('click',function(){openForceModalFor(item,{preview:false,total:due.length})});
        actions.appendChild(handleBtn);
      }

      var testBtn=document.createElement('button');
      testBtn.type='button';
      testBtn.className='rem-btn rem-btn-sm';
      testBtn.textContent='演练弹窗';
      testBtn.addEventListener('click',function(){openForceModalFor(item,{preview:true})});
      actions.appendChild(testBtn);

      var editBtn=document.createElement('button');
      editBtn.type='button';
      editBtn.className='rem-btn rem-btn-sm';
      editBtn.textContent='编辑';
      editBtn.addEventListener('click',function(){openEditorModal(item)});
      actions.appendChild(editBtn);

      var toggleBtn=document.createElement('button');
      toggleBtn.type='button';
      toggleBtn.className='rem-btn rem-btn-sm';
      toggleBtn.textContent=item.enabled===false?'恢复启用':'暂停';
      toggleBtn.addEventListener('click',function(){toggleReminder(item)});
      actions.appendChild(toggleBtn);

      var delBtn=document.createElement('button');
      delBtn.type='button';
      delBtn.className='rem-btn rem-btn-danger rem-btn-sm';
      delBtn.textContent='删除';
      delBtn.addEventListener('click',function(){deleteReminder(item)});
      actions.appendChild(delBtn);

      card.appendChild(actions);

      if(Array.isArray(item.history)&&item.history.length){
        var details=document.createElement('details');
        details.className='rem-history-box';
        var summary=document.createElement('summary');
        summary.textContent='查看处理记录（'+item.history.length+' 条）';
        var ul=document.createElement('ul');
        ul.className='rem-history-list';
        item.history.slice().reverse().forEach(function(h){
          var li=document.createElement('li');
          var tag=document.createElement('span');
          tag.className='rem-history-tag '+(h.matched?'is-ok':'is-defer');
          tag.textContent=h.matched?'已确认':'顺延次日';
          var txt=formatStamp(h.at)+' · 回复「'+h.text+'」'+(h.next_trigger_date?(' → 下次 '+h.next_trigger_date+' '+(h.next_trigger_time||'')):' → 已结束');
          li.append(tag,document.createTextNode(txt));
          ul.appendChild(li);
        });
        details.append(summary,ul);
        card.appendChild(details);
      }

      listEl.appendChild(card);
    });
  }

  async function refreshFromServer(opts){
    opts=opts||{};
    if(!isAuthenticated())return false;
    var target=getEndpointAndScope();
    if(!target.url)return false;
    if(state.busy)return false;
    state.busy=true;
    if(opts.render!==false)renderPage();

    try{
      await apiRequest('GET');
      if(state.bannerKind==='is-error')state.banner='';
      return true;
    }catch(err){
      var cached=readLocalCache(target.scope);
      if(cached&&!state.loaded){
        state.items=cached.items||[];
        state.revision=cached.revision||0;
        state.stale=true;
        state.writable=false;
        state.loaded=true;
      }
      if(opts.silent!==true){
        state.banner='同步提醒失败：'+(err&&err.message||'请检查网关连接');
        state.bannerKind='is-error';
      }
      return false;
    }finally{
      state.busy=false;
      renderPage();
      checkDueAndEnforce();
    }
  }

  function ensurePageScaffold(){
    var section=$('tab-reminders');
    if(!section||$('ck-reminders-app'))return;
    section.innerHTML=
      '<div class="rem-page" id="ck-reminders-app">'+
        '<header class="rem-head">'+
          '<div>'+
            '<h2 id="reminders-title">强制提醒</h2>'+
            '<p>到日子并过了设定时间（北京时间），打开 CK 即全屏强制提醒；输入「已续费」结束本期，输入其他文字则明天同时间继续提醒。</p>'+
          '</div>'+
          '<div class="rem-head-actions">'+
            '<button type="button" class="rem-btn" id="rem-refresh-btn">刷新同步</button>'+
            '<button type="button" class="rem-btn rem-btn-primary" id="rem-add-btn">+ 新建提醒</button>'+
          '</div>'+
        '</header>'+
        '<div class="rem-summary-grid">'+
          '<div class="rem-stat" id="rem-stat-due-card"><span class="rem-stat-label">当前到期未处理</span><strong class="rem-stat-val" id="rem-stat-due">0</strong></div>'+
          '<div class="rem-stat"><span class="rem-stat-label">启用中提醒</span><strong class="rem-stat-val" id="rem-stat-active">0</strong></div>'+
          '<div class="rem-stat"><span class="rem-stat-label">最近一次提醒</span><strong class="rem-stat-val" id="rem-stat-next">—</strong></div>'+
        '</div>'+
        '<div class="rem-banner" id="rem-banner" hidden></div>'+
        '<div class="rem-presets" id="rem-page-presets"></div>'+
        '<div class="rem-list" id="rem-list"></div>'+
      '</div>';

    $('rem-refresh-btn').addEventListener('click',function(){refreshFromServer({silent:false})});
    $('rem-add-btn').addEventListener('click',function(){openEditorModal(null,null)});

    var presetsBar=$('rem-page-presets');
    var label=document.createElement('span');
    label.className='rem-presets-label';
    label.textContent='快速添加：';
    presetsBar.appendChild(label);
    PRESETS.forEach(function(preset){
      var btn=document.createElement('button');
      btn.type='button';
      btn.className='rem-preset-chip';
      btn.textContent='+ '+preset.label;
      btn.addEventListener('click',function(){openEditorModal(null,preset)});
      presetsBar.appendChild(btn);
    });
  }

  function boot(){
    ensurePageScaffold();
    buildForceModalOnce();
    if(state.booted){
      refreshFromServer({silent:true});
      return;
    }
    state.booted=true;

    var target=getEndpointAndScope();
    var cached=readLocalCache(target.scope);
    if(cached&&Array.isArray(cached.items)&&cached.items.length){
      state.items=cached.items;
      state.revision=cached.revision||0;
      state.principal=target.scope;
      updateNavBadge();
      clearTimeout(state.fallbackTimerId);
      state.fallbackTimerId=setTimeout(function(){
        if(!state.loaded)checkDueAndEnforce();
      },1200);
    }

    refreshFromServer({silent:true});

    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState==='visible'){
        checkDueAndEnforce();
        if(nowMs()-state.lastFetchAt>20000)refreshFromServer({silent:true});
      }
    });
    root.addEventListener('focus',function(){
      checkDueAndEnforce();
      if(nowMs()-state.lastFetchAt>20000)refreshFromServer({silent:true});
    });
    root.addEventListener('online',function(){
      refreshFromServer({silent:true});
    });

    clearInterval(state.timerId);
    state.timerId=setInterval(function(){
      if(document.visibilityState==='hidden')return;
      checkDueAndEnforce();
      if(nowMs()-state.lastFetchAt>180000)refreshFromServer({silent:true,render:false});
    },30000);
  }

  function enterTab(){
    ensurePageScaffold();
    renderPage();
    refreshFromServer({silent:false});
  }

  root.ckRemindersBoot=boot;
  root.ckRemindersEnter=enterTab;
  root.ckRemindersRefresh=function(){return refreshFromServer({silent:false})};
  root.ckRemindersCheckDue=checkDueAndEnforce;
  root.ckRemindersOpenEditor=function(){openEditorModal(null,null)};
})(typeof window!=='undefined'?window:globalThis);
