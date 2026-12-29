(function(root){
  'use strict';
  var fields=['calls','input_tokens','output_tokens','cache_read_tokens','input_known_calls','output_known_calls','cache_known_calls','output_partial_calls','cache_rate_input_tokens','cache_rate_read_tokens','cache_rate_calls','pending_calls','failed_calls','incomplete_calls'];
  var monthPattern=/^[0-9]{4}-(0[1-9]|1[0-2])$/;
  function empty(){var value={};fields.forEach(function(k){value[k]=0});return value}
  function add(target,value){fields.forEach(function(k){target[k]+=value[k]||0});return target}
  function valid(data){
    return !!(data&&data.ok===true&&data.timezone==='Asia/Shanghai'&&Number.isFinite(data.tracking_since)&&data.tracking_since>0&&data.period&&Array.isArray(data.daily)&&Array.isArray(data.breakdown)&&[data.totals].concat(data.daily,data.breakdown).every(function(row){return row&&fields.every(function(k){return Number.isSafeInteger(row[k])&&row[k]>=0})}));
  }
  function combine(sources){
    var total=empty(),days={},keepalive=0,since=[],covered=false,pending=0;
    sources.forEach(function(source){
      var data=source.data;if(!valid(data))return;
      add(total,data.totals);since.push(data.tracking_since);covered=covered||data.daily.length>0;
      pending+=data.pending_updates||0;
      data.breakdown.forEach(function(row){if(row.kind==='keepalive')keepalive+=row.calls});
      data.daily.forEach(function(row){if(!days[row.date])days[row.date]=Object.assign({date:row.date},empty());add(days[row.date],row)});
    });
    return {totals:total,daily:Object.keys(days).sort().reverse().map(function(day){return days[day]}),keepalive:keepalive,covered:covered,trackingSince:since.length?Math.min.apply(null,since):null,pending:pending};
  }
  function count(value){return Number(value).toLocaleString('zh-CN')}
  function metric(row,key,covered){
    if(!row||covered===false)return '—';
    if(key==='cache_rate')return row.cache_rate_input_tokens>0?(row.cache_rate_read_tokens/row.cache_rate_input_tokens*100).toFixed(2)+'%':'—';
    var known={input_tokens:'input_known_calls',output_tokens:'output_known_calls',cache_read_tokens:'cache_known_calls'}[key];
    if(known&&row.calls>0&&!row[known])return '—';
    return count(row[key]||0);
  }
  function day(now){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(now||new Date())}
  function formatMonth(ym){return monthPattern.test(ym)?ym.slice(0,4)+'年'+ym.slice(5,7)+'月':String(ym||'')}
  function shiftMonth(ym,delta){
    if(!monthPattern.test(ym)||!Number.isInteger(delta))return '';
    var total=Number(ym.slice(0,4))*12+(Number(ym.slice(5,7))-1)+delta;
    if(total<0)return '';
    var year=Math.floor(total/12),month=(total%12)+1;
    return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0');
  }
  function monthList(minMonth,maxMonth){
    if(!monthPattern.test(maxMonth))return [];
    var floor=monthPattern.test(minMonth)&&minMonth<=maxMonth?minMonth:maxMonth;
    var items=[],cur=maxMonth;
    while(cur&&cur>=floor&&items.length<240){
      items.push(cur);
      if(cur===floor)break;
      cur=shiftMonth(cur,-1);
    }
    return items;
  }
  function clampMonth(value,minMonth,maxMonth){
    if(!monthPattern.test(maxMonth))return '';
    var floor=monthPattern.test(minMonth)&&minMonth<=maxMonth?minMonth:maxMonth;
    if(!monthPattern.test(value)||value>maxMonth)return maxMonth;
    if(value<floor)return floor;
    return value;
  }
  var metrics=['calls','input_tokens','output_tokens','cache_read_tokens','cache_rate'];
  var labels={calls:'调用次数',input_tokens:'输入 token',output_tokens:'输出 token',cache_read_tokens:'缓存命中 token',cache_rate:'缓存率'};
  function metricValue(row,key){
    if(!row||metric(row,key)==='—')return null;
    return key==='cache_rate'?row.cache_rate_read_tokens/row.cache_rate_input_tokens*100:row[key];
  }
  // Adapt the chart helper's 1/2/2.5/5 tick ladder, keeping counts integral.
  function chartScale(max,rate){
    if(!max)return {top:0,steps:0};
    if(rate&&max<=100)return {top:100,steps:4};
    var power=Math.pow(10,Math.floor(Math.log10(max/4)));
    var step=[1,1.25,1.5,2,2.5,3,4,5,6,8,10].map(function(v){return v*power})
      .find(function(v){return v>=max/4&&Number.isInteger(v)})||Math.ceil(max/4);
    return {top:step*(Math.floor(max/step)+1),steps:Math.floor(max/step)+1};
  }
  function trendData(data,sources,key,date){
    var rate=key==='cache_rate',byDay={us:new Map(),cn:new Map()};
    sources.forEach(function(s){
      if(valid(s.data))s.data.daily.forEach(function(item){byDay[s.id].set(item.date,item)});
    });
    var days=data.daily.slice().reverse().map(function(row){
      return {date:row.date,value:metricValue(row,key),label:metric(row,key),
        us:metricValue(byDay.us.get(row.date),key),cn:metricValue(byDay.cn.get(row.date),key)};
    });
    var peak=-1,selected=-1,max=0;
    days.forEach(function(d,i){
      if(d.value>max){max=d.value;peak=i}
      if(d.date===date)selected=i;
    });
    if(selected<0)selected=peak>=0?peak:days.length-1;
    return {days:days,rate:rate,selected:selected,peak:peak,scale:chartScale(max,rate)};
  }
  if(typeof module==='object'&&module.exports){module.exports={fields:fields,empty:empty,add:add,valid:valid,combine:combine,metric:metric,day:day,formatMonth:formatMonth,shiftMonth:shiftMonth,monthList:monthList,clampMonth:clampMonth,trendData:trendData,chartScale:chartScale};return}
  var state={mode:'month',month:day().slice(0,7),sources:[],generation:0,controller:null,timer:0,busy:false,signature:'',updated:0,trackingSince:null,monthOptionsKey:'',key:''};
  var names={us:'Claude 订阅',cn:'API 聊天'};
  var $=function(id){return document.getElementById(id)};
  function node(tag,cls,text){var el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
  function stamp(at){return new Date(at*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}
  function sourceKeepalive(data){var row=data.breakdown.find(function(item){return item.kind==='keepalive'});return row?row.calls:0}
  var chart=null,series='calls',selectedDate='';
  function axisValue(value){
    if(series==='cache_rate')return value+'%';
    if(value>=1e8)return Number((value/1e8).toFixed(2))+'亿';
    if(value>=1e4)return Number((value/1e4).toFixed(2))+'万';
    return count(value);
  }
  function shortDate(date){return Number(date.slice(5,7))+'/'+Number(date.slice(8,10))}
  function showDay(index){
    var plot=$('usage-plot'),output=$('usage-readout');
    var day=chart.days[index];
    plot.querySelectorAll('.is-picked').forEach(function(el){el.classList.remove('is-picked')});
    chart.selected=index;
    document.querySelectorAll('[data-usage-day]').forEach(function(button){
      button.disabled=!chart.days[index+Number(button.dataset.usageDay)];
    });
    if(!day){
      output.textContent=state.busy?'正在读取…':'暂无每日记录';
      return;
    }
    plot.querySelectorAll('.usage-column')[index].classList.add('is-picked');
    var prefix=shortDate(day.date)+(index===chart.peak?' · 峰值':'');
    var unit=day.value===null||chart.rate?'':series==='calls'?' 次':' token';
    output.replaceChildren(node('span','',prefix),node('strong','',day.label+unit));
    if(!chart.rate&&day.us>0&&day.cn>0){
      output.append(node('small','','订阅 '+count(day.us)+' · API '+count(day.cn)));
    }
  }
  function drawTrend(data,good){
    chart=trendData(data,good,series,selectedDate);
    var plot=$('usage-plot'),scale=chart.scale,days=chart.days,grid=node('div','usage-grid');
    var legend=$('usage-legend');
    legend.replaceChildren();
    if(!chart.rate){
      ['us','cn'].forEach(function(id){
        if(days.some(function(d){return d[id]>0}))legend.append(node('span','usage-mark is-'+id,names[id]));
      });
    }
    document.querySelectorAll('[data-usage-series]').forEach(function(b){
      b.setAttribute('aria-pressed',String(b.dataset.usageSeries===series));
    });
    var axis=node('div','usage-axis');
    for(var i=0;i<=scale.steps;i++){
      var tick=node('span','',axisValue(scale.steps?scale.top*i/scale.steps:0));
      tick.style.bottom=(scale.steps?i*100/scale.steps:0)+'%';
      axis.append(tick);
    }
    var bars=node('div','usage-bars');
    days.forEach(function(d,index){
      var column=node('div','usage-column');
      var bar=node('div','usage-stack');
      if(d.value===null)column.classList.add('is-missing');
      if(d.value>0){
        bar.style.height=(d.value*100/scale.top)+'%';
        if(chart.rate)bar.append(node('span','is-us'));
        else ['cn','us'].forEach(function(id){
          if(d[id]>0){
            var segment=node('span','is-'+id);
            segment.style.flexGrow=d[id];
            bar.append(segment);
          }
        });
      }
      column.append(bar);
      bars.append(column);
    });
    grid.append(axis,bars);
    plot.replaceChildren(grid);
    if(!scale.top)grid.append(node('div','usage-no-plot',state.busy&&!good.length?'':days.some(function(d){return d.value!==null})?'本期'+labels[series]+'为 0':'暂无'+labels[series]+'数据'));
    showDay(chart.selected);
    labelDates();
  }
  function labelDates(){
    var bars=$('usage-plot').querySelector('.usage-bars');
    if(!bars||!chart||!chart.days.length)return;
    var n=chart.days.length,cap=Math.max(2,Math.min(8,Math.floor(bars.clientWidth/51)));
    var step=Math.ceil(n/cap);
    bars.querySelectorAll('.usage-date').forEach(function(el){el.remove()});
    for(var i=0;i<n;i+=step){
      var label=node('span','usage-date',shortDate(chart.days[i].date));
      bars.children[i].append(label);
      var left=(i+0.5)*bars.clientWidth/n;
      var offset=Math.min(Math.max(left,18),bars.clientWidth-18)-left;
      label.style.marginLeft=offset+'px';
    }
  }
  function pickDay(i){
    if(!chart||!chart.days[i])return;
    selectedDate=chart.days[i].date;
    if(chart.selected!==i)showDay(i);
  }
  function bindTrend(){
    var plot=$('usage-plot');
    function dayAt(event){
      var bars=plot.querySelector('.usage-bars');
      if(!chart||!bars)return;
      var box=bars.getBoundingClientRect();
      pickDay(Math.floor((event.clientX-box.left)*chart.days.length/box.width));
    }
    plot.addEventListener('click',dayAt);
    plot.addEventListener('pointermove',function(event){
      if(event.pointerType==='mouse'||event.buttons)dayAt(event);
    });
    if(root.ResizeObserver)new ResizeObserver(labelDates).observe(plot);
    else root.addEventListener('resize',labelDates);
    document.querySelectorAll('[data-usage-series]').forEach(function(b){
      b.addEventListener('click',function(){
        if(series===b.dataset.usageSeries)return;
        series=b.dataset.usageSeries;
        drawTrend(combine(state.sources),state.sources.filter(function(s){return valid(s.data)}));
      });
    });
    document.querySelectorAll('[data-usage-day]').forEach(function(b){
      b.addEventListener('click',function(){pickDay(chart.selected+Number(b.dataset.usageDay))});
    });
    document.querySelector('.usage-trend').addEventListener('keydown',function(e){
      if(!chart||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();
      pickDay(e.key==='Home'?0:e.key==='End'?chart.days.length-1:chart.selected+(e.key==='ArrowLeft'?-1:1));
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindTrend);
  else bindTrend();
  function tableRow(label,data,covered,detail){
    var row=node('tr'),heading=node('th','usage-identity');heading.scope='row';heading.append(node('span',label===names.us?'usage-mark is-us':label===names.cn?'usage-mark is-cn':'',label));if(detail)heading.append(node('small','',detail));row.append(heading);
    metrics.forEach(function(key){
      var cell=node('td','usage-num');
      cell.append(node('span','usage-cell-label',labels[key]),node('span','usage-cell-value',metric(data,key,covered)));
      row.append(cell);
    });
    return row;
  }
  function monthBounds(trackingSince){
    var maxMonth=day().slice(0,7);
    var minMonth=trackingSince?day(new Date(trackingSince*1000)).slice(0,7):state.month;
    if(!monthPattern.test(minMonth)||minMonth>maxMonth)minMonth=maxMonth;
    return {min:minMonth,max:maxMonth};
  }
  function syncMonthPicker(bounds){
    var control=$('usage-month-control'),month=$('usage-month'),prev=$('usage-month-prev'),next=$('usage-month-next');
    var hidden=state.mode!=='month';
    if(control)control.hidden=hidden;
    if(!month)return;
    state.month=clampMonth(state.month,bounds.min,bounds.max);
    var options=monthList(bounds.min,bounds.max);
    var key=options.join(','),changed=false;
    if(month.tagName==='SELECT'){
      if(key!==state.monthOptionsKey){
        var frag=document.createDocumentFragment();
        options.forEach(function(ym){var opt=document.createElement('option');opt.value=ym;opt.textContent=formatMonth(ym);frag.append(opt)});
        month.replaceChildren(frag);
        state.monthOptionsKey=key;
        changed=true;
      }
      if(month.value!==state.month){month.value=state.month;changed=true}
    }else{
      if(month.value!==state.month){month.value=state.month;changed=true}
      month.max=bounds.max;month.min=bounds.min;
    }
    if(month.hidden!==hidden){month.hidden=hidden;changed=true}
    if(prev){
      var prevMonth=shiftMonth(state.month,-1);
      prev.disabled=!prevMonth||prevMonth<bounds.min;
    }
    if(next){
      var nextMonth=shiftMonth(state.month,1);
      next.disabled=!nextMonth||nextMonth>bounds.max;
    }
    if(changed&&typeof root.ckSyncSelects==='function')root.ckSyncSelects();
  }
  function render(){
    if(!$('tab-token-usage'))return;
    var data=combine(state.sources),good=state.sources.filter(function(s){return valid(s.data)}),failed=state.sources.filter(function(s){return s.error}),row=data.totals;
    if(data.trackingSince){
      state.trackingSince=state.trackingSince?Math.min(state.trackingSince,data.trackingSince):data.trackingSince;
    }
    var trackingSince=data.trackingSince||state.trackingSince;
    $('usage-refresh').disabled=state.busy;
    $('usage-updated').textContent=state.busy?'正在刷新…':state.updated?stamp(state.updated).slice(-5)+' 更新':'尚未读取';
    $('usage-updated').title=state.updated?'更新于 '+stamp(state.updated)+'（北京时间）':'';
    document.querySelectorAll('[data-usage-mode]').forEach(function(button){var active=button.dataset.usageMode===state.mode;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1});
    syncMonthPicker(monthBounds(trackingSince));
    var period=good.length?good[0].data.period:null;
    $('usage-period').textContent=period?period.start_date+' — '+period.end_date+' · 北京时间':state.mode==='month'?formatMonth(state.month)+' · 北京时间':'含今天的近 '+(state.mode==='30d'?'30':'7')+' 天 · 北京时间';
    metrics.forEach(function(key){$('usage-'+key.replace(/_/g,'-')).textContent=good.length?metric(row,key,data.covered):'—'});
    $('usage-calls-note').textContent=good.length&&data.covered?'含保活 '+count(data.keepalive)+' 次':'含保活、重试与工具续接';
    var rate=data.covered?metricValue(row,'cache_rate'):null;
    $('usage-meter').setAttribute('stroke-dasharray',(rate===null?0:Math.min(rate,100))+' 100');
    drawTrend(data,good);
    var notes=[];
    if(failed.length)notes.push(failed.map(function(s){return names[s.id]+'：'+s.error}).join('；')+(good.length?'。当前合计不完整。':''));
    if(good.length&&data.covered){
      var missing=row.incomplete_calls;
      if(missing)notes.push(count(missing)+' 次用量不完整。');
      if(row.output_partial_calls)notes.push(count(row.output_partial_calls)+' 次输出仅返回部分用量。');
      if(missing||row.output_partial_calls)notes.push('仅计入已返回的 token。');
      if(row.pending_calls||data.pending)notes.push('有调用或后台记录正在完成，统计会自动更新。');
      if(!row.calls&&!state.busy)notes.push('这个时间范围内还没有调用。正常聊天和保活会自动计入。');
    }else if(good.length&&!state.busy)notes.push('该时间范围早于开始统计时间，没有历史用量。');
    if(!good.length&&!failed.length)notes.push('正在读取订阅与 API 的用量记录…');
    var status=$('usage-status');status.textContent=notes.join(' ');status.hidden=!notes.length;status.classList.toggle('has-error',failed.length>0);
    $('usage-summary').setAttribute('aria-busy',String(state.busy&&!good.length));
    $('usage-tracking').textContent=trackingSince?'自 '+stamp(trackingSince)+' 开始自动统计，数据永久保留。':'后台自动统计，数据永久保留。';
    var sourceBody=$('usage-source-rows');sourceBody.replaceChildren();
    ['us','cn'].forEach(function(id){var source=state.sources.find(function(s){return s.id===id}),value=source&&source.data,available=valid(value);sourceBody.append(tableRow(names[id],available?value.totals:null,available&&value.daily.length>0,available?(value.daily.length?'含保活 '+count(sourceKeepalive(value))+' 次':'尚未开始统计'):source&&source.error?'暂不可读':'读取中'))});
    var dailyBody=$('usage-daily-rows');dailyBody.replaceChildren();
    data.daily.forEach(function(item){dailyBody.append(tableRow(item.date,item,true,''))});
    if(!data.daily.length){var tr=node('tr'),td=node('td','usage-empty',good.length?'这个范围暂无统计记录。':'统计记录尚未加载。');td.colSpan=6;tr.append(td);dailyBody.append(tr)}
    $('usage-daily-count').textContent=data.daily.length?data.daily.length+' 天':'';
  }
  function stop(){clearTimeout(state.timer);state.timer=0;if(state.controller)state.controller.abort();state.controller=null;state.generation++;state.busy=false}
  async function refresh(){
    if(root.currentPanelTab!=='token-usage'||document.hidden)return;
    stop();var generation=state.generation,key=typeof storedPanelKey==='function'?storedPanelKey():'',signature=state.mode+'|'+state.month+'|'+key;
    if(key!==state.key){state.trackingSince=null;state.monthOptionsKey='';state.key=key}
    if(signature!==state.signature){selectedDate='';state.sources=[];state.updated=0;state.signature=signature}
    state.busy=true;state.controller=new AbortController();var active=state.controller;
    var timeout=setTimeout(function(){active.abort()},12000);render();
    var query='?mode='+encodeURIComponent(state.mode)+(state.mode==='month'?'&month='+encodeURIComponent(state.month):'');
    try{
      var results=await Promise.all(['us','cn'].map(async function(id){
        try{
          var origin=root.CKBackendRoute&&CKBackendRoute.servers[id];
          if(!origin||!key)throw Error('尚未登录');
          var response=await fetch(origin+'/gateway/ck/token-usage'+query,{cache:'no-store',headers:{'x-api-key':key},signal:active.signal});
          if(!response.ok)throw Error(response.status===401||response.status===403?'身份验证未通过':response.status===404?'统计尚未启用':'暂时无法读取');
          var data=await response.json();if(!valid(data)||data.region!==id||data.period.mode!==state.mode||(state.mode==='month'&&data.period.month!==state.month))throw Error('统计数据不完整');
          return {id:id,data:data};
        }catch(error){return {id:id,error:error.name==='AbortError'?'连接超时':error.message||'连接失败'}}
      }));
      if(generation!==state.generation||key!==(typeof storedPanelKey==='function'?storedPanelKey():''))return;
      state.sources=results;state.updated=results.some(function(s){return valid(s.data)})?Date.now()/1000:0;
    }finally{
      clearTimeout(timeout);
      if(generation===state.generation){state.busy=false;state.controller=null;render();if(root.currentPanelTab==='token-usage'&&!document.hidden)state.timer=setTimeout(refresh,30000)}
    }
  }
  root.ckTokenUsageEnter=function(){render();refresh()};
  root.ckTokenUsageLeave=stop;
  root.ckTokenUsageRefresh=refresh;
  document.addEventListener('click',function(event){
    var modeBtn=event.target.closest('[data-usage-mode]');
    if(modeBtn){state.mode=modeBtn.dataset.usageMode;refresh();return}
    var stepBtn=event.target.closest('[data-usage-month-step]');
    if(stepBtn&&!stepBtn.disabled){
      var step=Number(stepBtn.dataset.usageMonthStep);
      var bounds=monthBounds(state.trackingSince);
      var target=shiftMonth(state.month,step);
      if(target&&target>=bounds.min&&target<=bounds.max&&target!==state.month){
        state.month=target;
        refresh();
      }
    }
  });
  document.addEventListener('change',function(event){
    if(event.target.id!=='usage-month')return;
    var value=event.target.value,bounds=monthBounds(state.trackingSince);
    if(!monthPattern.test(value)||value>bounds.max||value<bounds.min){render();return}
    if(value===state.month)return;
    state.month=value;refresh();
  });
  document.addEventListener('keydown',function(event){
    var button=event.target.closest('[data-usage-mode]');if(!button||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();var modes=['month','30d','7d'],i=modes.indexOf(state.mode);i=event.key==='Home'?0:event.key==='End'?2:(i+(event.key==='ArrowRight'?1:2))%3;state.mode=modes[i];refresh();document.querySelector('[data-usage-mode="'+state.mode+'"]').focus();
  });
  document.addEventListener('visibilitychange',function(){if(root.currentPanelTab==='token-usage'){if(document.hidden)stop();else refresh()}});
  document.addEventListener('DOMContentLoaded',function(){if(root.currentPanelTab==='token-usage')root.ckTokenUsageEnter()});
})(typeof globalThis==='object'?globalThis:this);
