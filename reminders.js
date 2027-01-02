(function(root){
  'use strict';

  var DEFAULT_CONFIRM_PHRASE='已续费';
  var DEFAULT_DONE_PHRASE='已完成';
  var DEFAULT_REMIND_TIME='08:00';
  var MENSTRUAL_DEFAULT_CYCLE=28;
  var MENSTRUAL_DEFAULT_PERIOD=5;
  var MENSTRUAL_DEFAULT_ADVANCE=2;
  var MENSTRUAL_DEFAULT_START_PHRASE='已来';
  var MENSTRUAL_DEFAULT_END_PHRASE='已结束';
  var MENSTRUAL_MAX_RECORDS=24;
  var CACHE_KEY='ckRemindersCacheV1';
  var SCHEDULE_LABELS={
    monthly:'每月固定日',
    interval_days:'每隔固定天数',
    yearly:'每年固定日',
    once:'单次提醒',
    menstrual:'月经周期（智能预测）'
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

  function medianNum(values){
    if(!values.length)return 0;
    var arr=values.slice().sort(function(a,b){return a-b});
    var mid=Math.floor(arr.length/2);
    return arr.length%2===1?arr[mid]:(arr[mid-1]+arr[mid])/2;
  }

  function roundHalfUp(v){return Math.floor(Number(v)+0.5)}

  function clampInt(v,min,max,fallback){
    var n=parseInt(v,10);
    if(!isFinite(n))return fallback;
    return Math.max(min,Math.min(max,n));
  }

  function normalizeMenstrualRecords(rawRecords){
    var byStart={};
    if(Array.isArray(rawRecords)){
      rawRecords.forEach(function(entry){
        if(!entry||typeof entry!=='object')return;
        var s=String(entry.start_date||'').trim();
        if(!parseDateParts(s))return;
        var e=String(entry.end_date||'').trim();
        var dur=0;
        if(e&&parseDateParts(e)&&e>=s){
          dur=diffDaysStr(s,e)+1;
        }else{
          e='';
        }
        var prev=byStart[s];
        if(!prev||(e&&!prev.end_date)){
          byStart[s]={start_date:s,end_date:e,duration_days:dur,cycle_days:0};
        }
      });
    }
    var keys=Object.keys(byStart).sort().slice(-MENSTRUAL_MAX_RECORDS);
    var ordered=keys.map(function(k){return byStart[k]});
    for(var i=0;i<ordered.length;i++){
      if(i===0){ordered[i].cycle_days=0}
      else{
        var delta=diffDaysStr(ordered[i-1].start_date,ordered[i].start_date);
        ordered[i].cycle_days=(delta>0&&delta<=365)?delta:0;
      }
    }
    return ordered;
  }

  function predictMenstrualCycle(records,baseCycleLength,basePeriodLength){
    var ordered=normalizeMenstrualRecords(records);
    var plausible=ordered
      .filter(function(r){return r.cycle_days>=15&&r.cycle_days<=90})
      .map(function(r){return r.cycle_days})
      .slice(-12);

    var priorMean=clampInt(baseCycleLength,15,60,MENSTRUAL_DEFAULT_CYCLE);
    var priorWeight=1.5;
    var recencyDecay=0.82;
    var predictedCycle=priorMean;
    var spreadDays=3;

    if(plausible.length>0){
      var n=plausible.length;
      var med=medianNum(plausible);
      var mad=medianNum(plausible.map(function(x){return Math.abs(x-med)}))*1.4826;
      var robustScale=Math.max(mad,2.5);
      var weights=[];
      var totalW=0;
      var weightedSum=0;
      for(var idx=0;idx<n;idx++){
        var age=(n-1)-idx;
        var w=Math.pow(recencyDecay,age);
        if(n>=4&&Math.abs(plausible[idx]-med)>2.5*robustScale)w*=0.2;
        weights.push(w);
        totalW+=w;
        weightedSum+=plausible[idx]*w;
      }
      var posteriorMean=(priorWeight*priorMean+weightedSum)/(priorWeight+totalW);
      predictedCycle=clampInt(roundHalfUp(posteriorMean),15,60,priorMean);
      if(n>=2){
        var varNum=0;
        for(var j=0;j<n;j++){
          varNum+=weights[j]*Math.pow(plausible[j]-posteriorMean,2);
        }
        var variance=(varNum+priorWeight*2.6*2.6)/(totalW+priorWeight);
        spreadDays=clampInt(roundHalfUp(Math.sqrt(variance)),2,7,3);
      }
    }

    var basePeriod=clampInt(basePeriodLength,1,14,MENSTRUAL_DEFAULT_PERIOD);
    var validDurations=ordered
      .filter(function(r){return r.duration_days>=1&&r.duration_days<=14})
      .map(function(r){return r.duration_days})
      .slice(-6);
    var predictedPeriod=basePeriod;
    if(validDurations.length>0){
      var sumD=validDurations.reduce(function(acc,x){return acc+x},0);
      predictedPeriod=clampInt(roundHalfUp((basePeriod+sumD)/(1+validDurations.length)),1,14,basePeriod);
    }

    return {
      records:ordered,
      predicted_cycle_length:predictedCycle,
      predicted_spread_days:spreadDays,
      predicted_period_length:predictedPeriod,
      valid_cycle_count:plausible.length
    };
  }

  function recomputeMenstrual(cfg,todayStr,clampFutureFromToday){
    var m=Object.assign({},cfg||{});
    m.cycle_length=clampInt(m.cycle_length,15,60,MENSTRUAL_DEFAULT_CYCLE);
    m.period_length=clampInt(m.period_length,1,14,MENSTRUAL_DEFAULT_PERIOD);
    m.advance_days=clampInt(m.advance_days,0,7,MENSTRUAL_DEFAULT_ADVANCE);
    m.track_end=(m.track_end!==false);
    m.end_confirm_phrase=String(m.end_confirm_phrase||MENSTRUAL_DEFAULT_END_PHRASE).trim()||MENSTRUAL_DEFAULT_END_PHRASE;

    var pred=predictMenstrualCycle(m.records||[],m.cycle_length,m.period_length);
    var records=pred.records;
    var lastStart=String(m.last_period_start||'').trim();
    if(!parseDateParts(lastStart)&&records.length)lastStart=records[records.length-1].start_date;
    if(!parseDateParts(lastStart))lastStart=todayStr;
    if(!records.length){
      records=[{start_date:lastStart,end_date:'',duration_days:0,cycle_days:0}];
    }else if(records[records.length-1].start_date!==lastStart){
      lastStart=records[records.length-1].start_date;
    }

    var phase=m.phase==='on_period'?'on_period':'waiting_start';
    var predictedNextStart=addDaysStr(lastStart,pred.predicted_cycle_length);
    var currentStart=String(m.current_period_start||'').trim();
    var predictedEndDate='';
    var nextDueDate='';

    if(phase==='on_period'&&m.track_end){
      if(!parseDateParts(currentStart))currentStart=lastStart;
      predictedEndDate=addDaysStr(currentStart,Math.max(0,pred.predicted_period_length-1));
      nextDueDate=addDaysStr(currentStart,pred.predicted_period_length);
    }else{
      phase='waiting_start';
      currentStart='';
      predictedEndDate='';
      nextDueDate=addDaysStr(predictedNextStart,-m.advance_days);
      if(clampFutureFromToday){
        var minDue=addDaysStr(todayStr,1);
        if(nextDueDate<minDue)nextDueDate=minDue;
      }
    }

    m.phase=phase;
    m.last_period_start=lastStart;
    m.current_period_start=currentStart;
    m.predicted_cycle_length=pred.predicted_cycle_length;
    m.predicted_period_length=pred.predicted_period_length;
    m.predicted_spread_days=pred.predicted_spread_days;
    m.valid_cycle_count=pred.valid_cycle_count;
    m.predicted_next_start=predictedNextStart;
    m.predicted_end_date=predictedEndDate;
    m.records=records;

    return {menstrual:m,next_due_date:nextDueDate};
  }

  function activeConfirmPhrase(item){
    if(item&&item.schedule_type==='menstrual'){
      var m=item.menstrual||{};
      if(m.phase==='on_period'){
        return String(m.end_confirm_phrase||MENSTRUAL_DEFAULT_END_PHRASE).trim()||MENSTRUAL_DEFAULT_END_PHRASE;
      }
      return String(item.confirm_phrase||MENSTRUAL_DEFAULT_START_PHRASE).trim()||MENSTRUAL_DEFAULT_START_PHRASE;
    }
    return String(item&&item.confirm_phrase||DEFAULT_CONFIRM_PHRASE).trim()||DEFAULT_CONFIRM_PHRASE;
  }

  function effectiveSnoozeDate(item){
    if(!item)return '';
    var snooze=String(item.snooze_until_date||'').trim();
    if(!snooze||!parseDateParts(snooze))return '';
    // A carry-over from the previous date must never advance a rescheduled reminder.
    var due=String(item.next_due_date||'').trim();
    if(item.schedule_type!=='menstrual'&&snooze<due&&parseDateParts(due))return '';
    return snooze;
  }

  function effectiveTriggerDate(item){
    return effectiveSnoozeDate(item)||String(item&&item.next_due_date||'').trim();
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

  function applyMenstrualTransitionLocal(item,mode,eventDate,replyText,nowMs){
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    var ts=Math.floor(ms/1000);
    var todayStr=beijingParts(ms).dateStr;
    var evDate=String(eventDate||'').trim()||todayStr;
    if(!parseDateParts(evDate))throw new Error('实际日期格式无效');
    if(evDate>todayStr)throw new Error('实际日期不能晚于今天（'+todayStr+'）');

    var copy=JSON.parse(JSON.stringify(item));
    var m=Object.assign({},copy.menstrual||{});
    var records=normalizeMenstrualRecords(m.records||[]);
    var remindTime=copy.remind_time||DEFAULT_REMIND_TIME;
    var scheduledDate=copy.next_due_date||'';
    var phrase='',message='',nextDue='',phaseTag='';

    if(mode==='start'){
      phrase=String(copy.confirm_phrase||MENSTRUAL_DEFAULT_START_PHRASE).trim()||MENSTRUAL_DEFAULT_START_PHRASE;
      var lastStart=String(m.last_period_start||(records.length?records[records.length-1].start_date:'')).trim();
      if(lastStart&&evDate<=lastStart)throw new Error('本次开始日期需晚于上次开始日期（'+lastStart+'）');
      records.push({start_date:evDate,end_date:'',duration_days:0,cycle_days:0});
      m.records=records;
      m.last_period_start=evDate;
      if(m.track_end!==false){
        m.phase='on_period';
        m.current_period_start=evDate;
        var resOn=recomputeMenstrual(m,todayStr,false);
        m=resOn.menstrual;
        nextDue=resOn.next_due_date;
        message='已记录本次经期开始（'+evDate+'），预计持续 '+m.predicted_period_length+' 天；将于 '+nextDue+' '+remindTime+' 提醒确认「'+m.end_confirm_phrase+'」。预计下次来潮：'+m.predicted_next_start+'（±'+m.predicted_spread_days+' 天）。';
      }else{
        m.phase='waiting_start';
        m.current_period_start='';
        var resWait=recomputeMenstrual(m,todayStr,true);
        m=resWait.menstrual;
        nextDue=resWait.next_due_date;
        message='已记录本次经期开始（'+evDate+'），预计下次来潮：'+m.predicted_next_start+'（周期约 '+m.predicted_cycle_length+' 天，±'+m.predicted_spread_days+' 天）；下次提前提醒：'+nextDue+' '+remindTime+'。';
      }
      phaseTag='start';
    }else if(mode==='end'){
      phrase=String(m.end_confirm_phrase||MENSTRUAL_DEFAULT_END_PHRASE).trim()||MENSTRUAL_DEFAULT_END_PHRASE;
      var curStart=String(m.current_period_start||m.last_period_start||'').trim();
      if(!curStart)throw new Error('未找到进行中的经期开始日期');
      if(evDate<curStart)throw new Error('结束日期不能早于本次开始日期（'+curStart+'）');
      var dur=diffDaysStr(curStart,evDate)+1;
      var found=false;
      for(var i=0;i<records.length;i++){
        if(records[i].start_date===curStart){
          records[i].end_date=evDate;
          records[i].duration_days=dur;
          found=true;
          break;
        }
      }
      if(!found)records.push({start_date:curStart,end_date:evDate,duration_days:dur,cycle_days:0});
      m.records=records;
      m.last_period_start=curStart;
      m.phase='waiting_start';
      m.current_period_start='';
      var resEnd=recomputeMenstrual(m,todayStr,true);
      m=resEnd.menstrual;
      nextDue=resEnd.next_due_date;
      message='已记录本次经期结束（'+evDate+'，共 '+dur+' 天）；预计下次来潮：'+m.predicted_next_start+'（±'+m.predicted_spread_days+' 天），下次提前提醒：'+nextDue+' '+remindTime+'。';
      phaseTag='end';
    }else{
      throw new Error('不支持的经期操作');
    }

    var logged=String(replyText||phrase).trim()||phrase;
    copy.menstrual=m;
    copy.next_due_date=nextDue;
    copy.interval_days=m.predicted_cycle_length;
    copy.snooze_until_date='';
    copy.completed=false;
    copy.last_confirmed_at=ts;
    copy.last_response_at=ts;
    copy.last_response_text=logged;
    copy.last_response_matched=true;
    copy.updated_at=ts;
    if(!Array.isArray(copy.history))copy.history=[];
    copy.history.push({
      at:ts,text:logged,matched:true,scheduled_date:scheduledDate,
      next_trigger_date:nextDue,next_trigger_time:remindTime,
      event_date:evDate,phase:phaseTag
    });
    if(copy.history.length>30)copy.history=copy.history.slice(-30);

    return {
      item:copy,
      outcome:{
        id:copy.id,matched:true,confirm_phrase:phrase,reply_text:logged,
        event_date:evDate,phase:m.phase,completed:false,
        next_trigger_date:nextDue,next_trigger_time:remindTime,
        predicted_next_start:m.predicted_next_start,
        predicted_cycle_length:m.predicted_cycle_length,
        message:message
      }
    };
  }

  function applyResponseLocal(item,text,nowMs,eventDate){
    var clean=String(text||'').trim();
    if(!clean)throw new Error('请先在输入框填写内容后再提交');
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    var ts=Math.floor(ms/1000);
    var todayStr=beijingParts(ms).dateStr;
    var phrase=activeConfirmPhrase(item);
    var matched=(clean===phrase);

    if(item&&item.schedule_type==='menstrual'&&matched){
      var mode=(item.menstrual&&item.menstrual.phase==='on_period')?'end':'start';
      return applyMenstrualTransitionLocal(item,mode,eventDate,clean,ms);
    }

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
      if(copy.schedule_type==='menstrual'&&copy.menstrual&&copy.menstrual.phase==='on_period'){
        message='已记录「'+clean+'」（未输入「'+phrase+'」），经期继续跟进，将于明天 '+nextDate+' '+(copy.remind_time||DEFAULT_REMIND_TIME)+'（及之后打开 CK 时）继续提醒。';
      }else{
        message='已记录「'+clean+'」（未输入「'+phrase+'」），将于明天 '+nextDate+' '+(copy.remind_time||DEFAULT_REMIND_TIME)+'（及之后打开 CK 时）继续提醒。';
      }
    }
    if(!Array.isArray(copy.history))copy.history=[];
    var hEntry={
      at:ts,text:clean,matched:matched,
      scheduled_date:item.next_due_date||'',
      next_trigger_date:nextDate,
      next_trigger_time:nextDate?(copy.remind_time||DEFAULT_REMIND_TIME):''
    };
    if(copy.schedule_type==='menstrual')hEntry.phase=(copy.menstrual&&copy.menstrual.phase)||'waiting_start';
    copy.history.push(hEntry);
    if(copy.history.length>30)copy.history=copy.history.slice(-30);
    return {
      item:copy,
      outcome:{
        id:copy.id,matched:matched,confirm_phrase:phrase,reply_text:clean,
        completed:copy.completed,next_trigger_date:nextDate,
        next_trigger_time:nextDate?(copy.remind_time||DEFAULT_REMIND_TIME):'',
        message:message
      }
    };
  }

  function applyMenstrualLogLocal(item,payload,nowMs){
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    var todayStr=beijingParts(ms).dateStr;
    var mode=String(payload&&payload.mode||'').trim();
    if(mode==='start'||mode==='end'){
      return applyMenstrualTransitionLocal(item,mode,payload.event_date,payload.text,ms);
    }
    var copy=JSON.parse(JSON.stringify(item));
    var m=Object.assign({},copy.menstrual||{});
    var records=normalizeMenstrualRecords(m.records||[]);
    if(mode==='backfill'){
      var s=String(payload.start_date||'').trim();
      if(!parseDateParts(s)||s>todayStr)throw new Error('经期开始日期无效或晚于今天');
      var e=String(payload.end_date||'').trim();
      var dur=0;
      if(e){
        if(!parseDateParts(e)||e<s||e>todayStr)throw new Error('经期结束日期无效');
        dur=diffDaysStr(s,e)+1;
      }
      var idx=records.findIndex(function(r){return r.start_date===s});
      if(idx>=0){records[idx].end_date=e;records[idx].duration_days=dur}
      else records.push({start_date:s,end_date:e,duration_days:dur,cycle_days:0});
      records=normalizeMenstrualRecords(records);
      m.records=records;
      m.last_period_start=records[records.length-1].start_date;
      if(m.phase==='on_period'&&m.current_period_start===s&&e){m.phase='waiting_start';m.current_period_start=''}
      var r1=recomputeMenstrual(m,todayStr,false);
      copy.menstrual=r1.menstrual;
      copy.next_due_date=r1.next_due_date;
      copy.interval_days=r1.menstrual.predicted_cycle_length;
      copy.snooze_until_date='';
      return {item:copy,outcome:{id:copy.id,mode:'backfill',message:'已保存经期记录并更新预测周期。'}};
    }
    if(mode==='delete_record'){
      var target=String(payload.start_date||'').trim();
      if(records.length<=1)throw new Error('至少需保留 1 条最近经期记录');
      var nextRecs=records.filter(function(r){return r.start_date!==target});
      if(nextRecs.length===records.length)throw new Error('未找到该日期的经期记录');
      m.records=nextRecs;
      m.last_period_start=nextRecs[nextRecs.length-1].start_date;
      if(m.phase==='on_period'&&m.current_period_start===target){m.phase='waiting_start';m.current_period_start=''}
      var r2=recomputeMenstrual(m,todayStr,false);
      copy.menstrual=r2.menstrual;
      copy.next_due_date=r2.next_due_date;
      copy.interval_days=r2.menstrual.predicted_cycle_length;
      copy.snooze_until_date='';
      return {item:copy,outcome:{id:copy.id,mode:'delete_record',message:'已删除该条经期记录并重新计算预测周期。'}};
    }
    throw new Error('不支持的经期操作');
  }

  function describeMenstrualInsight(item,nowMs){
    if(!item||item.schedule_type!=='menstrual'||!item.menstrual)return null;
    var ms=(typeof nowMs==='number'&&isFinite(nowMs))?nowMs:Date.now();
    var todayStr=beijingParts(ms).dateStr;
    var m=item.menstrual;
    var lastStart=m.last_period_start||todayStr;
    var predNext=m.predicted_next_start||addDaysStr(lastStart,m.predicted_cycle_length||MENSTRUAL_DEFAULT_CYCLE);
    var predCycle=m.predicted_cycle_length||m.cycle_length||MENSTRUAL_DEFAULT_CYCLE;
    var predPeriod=m.predicted_period_length||m.period_length||MENSTRUAL_DEFAULT_PERIOD;
    var spread=m.predicted_spread_days||3;
    var cycleDay=Math.max(1,diffDaysStr(lastStart,todayStr)+1);
    var daysUntilNext=diffDaysStr(todayStr,predNext);
    var delayDays=daysUntilNext<0?(-daysUntilNext):0;
    var periodDay=m.phase==='on_period'?Math.max(1,diffDaysStr(m.current_period_start||lastStart,todayStr)+1):0;
    var progressPct=Math.max(2,Math.min(100,Math.round((cycleDay/Math.max(1,predCycle))*100)));
    var periodBandPct=Math.max(6,Math.min(45,Math.round((predPeriod/Math.max(1,predCycle))*100)));
    var healthNote='';
    if(m.phase==='on_period'&&periodDay>=9){
      healthNote='本次经期已持续 '+periodDay+' 天（超过常见 3–7 天），建议留意身体状况，必要时咨询医生。';
    }else if(m.phase==='waiting_start'&&delayDays>=7){
      healthNote='已比预计日期推迟 '+delayDays+' 天，受作息/压力等影响常见波动；如持续推迟建议结合自身情况自测或咨询医生。';
    }
    return {
      phase:m.phase||'waiting_start',
      cycleDay:cycleDay,
      periodDay:periodDay,
      daysUntilNext:daysUntilNext,
      delayDays:delayDays,
      predictedNextStart:predNext,
      predictedCycleLength:predCycle,
      predictedPeriodLength:predPeriod,
      spreadDays:spread,
      progressPct:progressPct,
      periodBandPct:periodBandPct,
      healthNote:healthNote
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
      return 1;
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
    if(item.schedule_type==='menstrual'){
      var m=item.menstrual||{};
      var cyc=m.predicted_cycle_length||m.cycle_length||MENSTRUAL_DEFAULT_CYCLE;
      var adv=typeof m.advance_days==='number'?m.advance_days:MENSTRUAL_DEFAULT_ADVANCE;
      return '月经周期约 '+cyc+' 天 · 提前 '+adv+' 天 · '+time;
    }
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
    if(item.schedule_type==='menstrual'&&item.menstrual){
      var info=describeMenstrualInsight(item,ms);
      if(isItemDue(item,ms)){
        if(info.phase==='on_period')return {kind:'due',label:'经期第 '+info.periodDay+' 天 · 待确认结束'};
        if(info.delayDays>0)return {kind:'due',label:'已推迟 '+info.delayDays+' 天 · 待确认'};
        if(info.daysUntilNext===0)return {kind:'due',label:'今日预计来潮 · 待确认'};
        return {kind:'due',label:'预计 '+info.daysUntilNext+' 天后 · 提前提醒'};
      }
      if(item.snooze_until_date){
        var sDays=diffDaysStr(todayStr,item.snooze_until_date);
        var prefix=info.phase==='on_period'?'经期第 '+info.periodDay+' 天':'未到潮';
        if(sDays===1)return {kind:'snoozed',label:prefix+' · 明天继续提醒'};
        if(sDays>1)return {kind:'snoozed',label:prefix+' · '+sDays+' 天后继续提醒'};
        return {kind:'snoozed',label:prefix+' · 今日 '+(item.remind_time||DEFAULT_REMIND_TIME)+' 继续提醒'};
      }
      if(info.phase==='on_period'){
        return {kind:'menstrual-active',label:'经期第 '+info.periodDay+' 天'};
      }
      if(info.delayDays>0)return {kind:'snoozed',label:'已推迟 '+info.delayDays+' 天'};
      if(info.daysUntilNext<=0)return {kind:'upcoming',label:'今日预计来潮'};
      if(info.daysUntilNext===1)return {kind:'upcoming',label:'明天预计来潮'};
      return {kind:'upcoming',label:'距预计 '+info.daysUntilNext+' 天'};
    }
    if(isItemDue(item,ms)){
      var overdue=diffDaysStr(item.next_due_date,todayStr);
      if(overdue>0)return {kind:'due',label:'已逾期 '+overdue+' 天 · 待处理'};
      return {kind:'due',label:'已到点 · 待处理'};
    }
    var snooze=effectiveSnoozeDate(item);
    if(snooze){
      var snoozeDays=diffDaysStr(todayStr,snooze);
      var tag=(item.confirm_phrase||DEFAULT_CONFIRM_PHRASE)==='已续费'?'未续费':'未完成';
      if(snoozeDays===1)return {kind:'snoozed',label:tag+' · 明天继续提醒'};
      if(snoozeDays>1)return {kind:'snoozed',label:tag+' · '+snoozeDays+' 天后继续提醒'};
      return {kind:'snoozed',label:tag+' · 今日 '+(item.remind_time||DEFAULT_REMIND_TIME)+' 继续提醒'};
    }
    var days=diffDaysStr(todayStr,item.next_due_date);
    if(days<=0)return {kind:'upcoming',label:'今日 '+(item.remind_time||DEFAULT_REMIND_TIME)};
    if(days===1)return {kind:'upcoming',label:'明天 '+(item.remind_time||DEFAULT_REMIND_TIME)};
    return {kind:'upcoming',label:days+' 天后'};
  }

  var PRESETS=[
    {
      key:'menstrual',
      label:'月经周期强提醒',
      title:'月经周期强提醒',
      note:'提前备好卫生巾/护垫、暖宝宝与常用止痛药；注意保暖、少喝冰饮、保证休息。',
      schedule_type:'menstrual',
      remind_time:'08:00',
      confirm_phrase:'已来',
      menstrual:{
        cycle_length:28,
        period_length:5,
        advance_days:2,
        track_end:true,
        end_confirm_phrase:'已结束'
      }
    },
    {
      key:'claude_giftcard',
      label:'Claude 订阅礼品卡充值',
      title:'Claude 订阅礼品卡充值',
      note:'提前检查美区 Apple ID 余额并充值礼品卡，避免 Claude 订阅自动扣款失败。',
      schedule_type:'monthly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    },
    {
      key:'us_vps',
      label:'美国 VPS 提前续费',
      title:'美国 VPS 提前续费',
      note:'检查美国固定 IP VPS 到期日并提前续费，防止到期停机影响订阅固定出口。',
      schedule_type:'monthly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    },
    {
      key:'cn_vps',
      label:'国内 VPS 提前续费',
      title:'国内 VPS 提前续费',
      note:'检查国内 VPS 到期日并提前续费，保证网关与任务中心不断线。',
      schedule_type:'monthly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    },
    {
      key:'domain_yearly',
      label:'年付域名 / 服务续费',
      title:'域名提前续费',
      note:'检查域名到期时间并提前续费。',
      schedule_type:'yearly',
      remind_time:'08:00',
      confirm_phrase:'已续费'
    }
  ];

  function normalizePresetMatchText(v){
    return String(v||'').trim().toLowerCase().replace(/\s+/g,'');
  }

  function isPresetMatchedByItem(preset,item){
    if(!preset||!item)return false;
    var itemTitle=normalizePresetMatchText(item.title);
    var presetTitle=normalizePresetMatchText(preset.title);
    var presetLabel=normalizePresetMatchText(preset.label);
    if(itemTitle&&(itemTitle===presetTitle||itemTitle===presetLabel))return true;
    var key=String(preset.key||'');
    if(key==='menstrual'||preset.schedule_type==='menstrual'){
      if(item.schedule_type==='menstrual')return true;
      return /(月经|经期|姨妈)/.test(itemTitle);
    }
    if(key==='claude_giftcard'){
      return itemTitle.indexOf('claude')>=0||itemTitle.indexOf('礼品卡')>=0||itemTitle.indexOf('appleid')>=0;
    }
    if(key==='us_vps'){
      return itemTitle.indexOf('美国')>=0&&(itemTitle.indexOf('vps')>=0||itemTitle.indexOf('服务器')>=0);
    }
    if(key==='cn_vps'){
      return itemTitle.indexOf('国内')>=0&&(itemTitle.indexOf('vps')>=0||itemTitle.indexOf('服务器')>=0);
    }
    if(key==='domain_yearly'){
      return itemTitle.indexOf('域名')>=0;
    }
    return false;
  }

  function isPresetAlreadyAdded(preset,items){
    var list=Array.isArray(items)?items:[];
    for(var i=0;i<list.length;i++){
      if(isPresetMatchedByItem(preset,list[i]))return true;
    }
    return false;
  }

  function getAvailablePresets(items){
    var list=Array.isArray(items)?items:[];
    return PRESETS.filter(function(preset){return !isPresetAlreadyAdded(preset,list)});
  }

  var exported={
    DEFAULT_CONFIRM_PHRASE:DEFAULT_CONFIRM_PHRASE,
    DEFAULT_REMIND_TIME:DEFAULT_REMIND_TIME,
    MENSTRUAL_DEFAULT_CYCLE:MENSTRUAL_DEFAULT_CYCLE,
    MENSTRUAL_DEFAULT_PERIOD:MENSTRUAL_DEFAULT_PERIOD,
    MENSTRUAL_DEFAULT_ADVANCE:MENSTRUAL_DEFAULT_ADVANCE,
    MENSTRUAL_DEFAULT_START_PHRASE:MENSTRUAL_DEFAULT_START_PHRASE,
    MENSTRUAL_DEFAULT_END_PHRASE:MENSTRUAL_DEFAULT_END_PHRASE,
    SCHEDULE_LABELS:SCHEDULE_LABELS,
    beijingParts:beijingParts,
    parseDateParts:parseDateParts,
    parseTimeParts:parseTimeParts,
    addDaysStr:addDaysStr,
    diffDaysStr:diffDaysStr,
    beijingEpochMs:beijingEpochMs,
    normalizeMenstrualRecords:normalizeMenstrualRecords,
    predictMenstrualCycle:predictMenstrualCycle,
    recomputeMenstrual:recomputeMenstrual,
    activeConfirmPhrase:activeConfirmPhrase,
    describeMenstrualInsight:describeMenstrualInsight,
    effectiveTriggerDate:effectiveTriggerDate,
    effectiveTriggerMs:effectiveTriggerMs,
    isItemDue:isItemDue,
    computeNextDueDate:computeNextDueDate,
    applyResponseLocal:applyResponseLocal,
    applyMenstrualLogLocal:applyMenstrualLogLocal,
    getDueItems:getDueItems,
    sortItemsForDisplay:sortItemsForDisplay,
    describeSchedule:describeSchedule,
    describeStatus:describeStatus,
    PRESETS:PRESETS,
    isPresetAlreadyAdded:isPresetAlreadyAdded,
    getAvailablePresets:getAvailablePresets
  };

  if(typeof module==='object'&&module.exports){
    module.exports=exported;
    return;
  }

  root.CKRemindersCore=exported;

  var state={
    booted:false,
    filter:'all',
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
    editorPhraseTouched:false,
    forceItemId:null,
    forcePreviewItem:null,
    forceQueueTotal:0,
    mLogItemId:null,
    mLogMode:'start',
    timerId:0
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
        timeZone:'Asia/Shanghai',hour12:false,
        year:'numeric',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit'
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
    if(!key&&typeof root.panelAuthKey==='string')key=root.panelAuthKey.trim();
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
    }catch(e){return null}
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
      var next=nextReminder(active);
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

  // The sun doubles as the dial. All instances share the same landscape,
  // including the live time preview on the editor.
  function icon(paths){
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
  }
  var REM_ICONS={
    add:icon('<path d="M5 12h14M12 5v14"/>'),
    sync:icon('<path d="M20 4v6h-6M4 20v-6h6M19.8 10a8 8 0 0 0-14-3M4.2 14a8 8 0 0 0 14 3"/>'),
    calendar:icon('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M8 15h3"/>'),
    clock:icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>'),
    edit:icon('<path d="m15 5 4 4M4 20l4-1L21 6l-4-4L4 15zM13 20h7"/>'),
    preview:icon('<path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
    close:icon('<path d="m6 6 12 12M6 18 18 6"/>'),
    moonPetal:icon('<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11ZM17 3v6m-3-3h6"/>'),
    heart:icon('<path d="M12 20C-7 8 7 0 12 7c5-7 19 1 0 13Z"/>'),
    bell:icon('<path d="M4 17c2-3 2-4 2-8a6 6 0 1 1 12 0c0 4 0 5 2 8zM10 20q2 2 4 0"/>')
  };

  function landscape(id){
    var ticks='';
    for(var i=0;i<60;i++){
      ticks+='<path transform="rotate('+i*6+')" d="M0 -48v'+(i%5?2:5)+'" opacity="'+(i%5?0.36:0.85)+'"/>';
    }
    return '<svg class="rem-scene" viewBox="0 0 300 204" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" focusable="false">'+
      '<defs>'+
        '<linearGradient id="rem-sun-'+id+'" x2="0" y2="1"><stop stop-color="#ffeac0"/><stop offset="1" stop-color="#ffab67"/></linearGradient>'+
        '<linearGradient id="rem-fade-'+id+'"><stop stop-color="white" stop-opacity="0"/><stop offset=".44" stop-color="white"/></linearGradient>'+
        '<mask id="rem-edge-'+id+'"><rect width="300" height="204" fill="url(#rem-fade-'+id+')"/></mask>'+
      '</defs>'+
      '<g transform="translate(202 88)">'+
        '<circle r="73" fill="none" stroke="var(--rm-halo)" stroke-width=".9" stroke-dasharray="2 4"/>'+
        '<circle r="61" fill="var(--rm-halo)" opacity=".33"/>'+
        '<circle r="53" fill="url(#rem-sun-'+id+')"/>'+
        '<g class="rem-dial" stroke="#633e38" fill="none" stroke-linecap="round">'+ticks+
          '<path class="rem-hour" stroke-width="3.6" d="M0 4V-24"/>'+
          '<path class="rem-minute" stroke-width="2.4" d="M0 5V-36"/>'+
          '<circle r="3.8" fill="#633e38" stroke="none"/>'+
        '</g>'+
      '</g>'+
      '<g fill="none" stroke="var(--rm-birds)" stroke-width="1.6" stroke-linecap="round">'+
        '<path d="M102 55q5-1 9 3q2-5 8-7M88 69q4-1 7 2q2-4 6-5M123 77q3-1 6 2q1-3 5-5"/>'+
      '</g>'+
      '<g mask="url(#rem-edge-'+id+')">'+
        '<path fill="var(--rm-far)" d="M0 161 Q65 145 91 119L105 116 131 102 146 112 153 111 197 135 232 122 250 121 278 106 300 108V204H0Z"/>'+
        '<path fill="var(--rm-ridge)" d="M0 189L85 151 120 145 164 131 194 141 211 137Q245 125 264 111L276 111 300 93V204H0Z"/>'+
        '<path fill="var(--rm-water)" d="M0 159H300V204H0Z"/>'+
        '<path fill="var(--rm-glint)" d="M154 161h87l-38 2 17 2h-55l24-2zM172 169h44l-18 2h-30zM188 174h36l-22 2zM130 167h28l-16 1zM169 180h49l-32 2z"/>'+
        '<path fill="var(--rm-mid)" d="M0 185L67 126 103 130 125 141 140 144 185 159H95L82 204H0ZM300 116L274 129 257 143 241 146 214 159H300Z"/>'+
        '<path fill="var(--rm-near)" d="M0 165 Q79 149 132 167L166 176 113 177 120 180 60 185 0 194ZM300 131L274 146 261 158 238 162 225 169 266 171 254 175 300 178Z"/>'+
        '<path fill="var(--rm-ink-hill)" d="M47 204L93 198 163 194 187 190 247 183 300 159V204Z"/>'+
        '<g class="rem-trees" fill="var(--rm-ink-hill)">'+
          '<path d="M277 177v-11h-12l8-13h-5l7-12h-4l7-15 7 15h-4l7 12h-5l8 13h-11v11zM253 184v-8h-8l6-10h-3l6-15 6 15h-3l6 10h-8v8zM290 169v-9h-7l6-11h-4l6-13 6 13h-4l6 11h-7v9z"/>'+
        '</g>'+
      '</g></svg>';
  }

  function setDial(container,time){
    var p=parseTimeParts(time);
    container.querySelector('.rem-dial').style.display=time?'':'none';
    container.querySelector('.rem-hour').setAttribute('transform','rotate('+((p.hour%12)*30+p.minute/2)+')');
    container.querySelector('.rem-minute').setAttribute('transform','rotate('+(p.minute*6)+')');
  }

  function showReminderDialog(modal,focusTarget){
    if(!modal.classList.contains('open'))modal._trigger=document.activeElement;
    modal.classList.add('open');
    syncReminderViewport();
    modal.firstElementChild.scrollTop=0;
    var touch=root.matchMedia('(pointer: coarse)').matches;
    var target=touch?modal.firstElementChild:focusTarget;
    modal.firstElementChild.tabIndex=-1;
    if(target)target.focus({preventScroll:true});
  }

  function hideReminderDialog(modal){
    if(!modal)return;
    modal.classList.remove('open');
    var target=modal._trigger;
    modal._trigger=null;
    if(target&&target.isConnected&&!document.querySelector('.rem-force-backdrop.open')){
      target.focus({preventScroll:true});
    }
  }


  function bindReminderDialogs(){
    document.addEventListener('keydown',function(e){
      if(e.isComposing||e.defaultPrevented||document.querySelector('#ckActionModal.show'))return;
      var modal=document.querySelector('.rem-force-backdrop.open')||document.querySelector('.rem-dialog-backdrop.open');
      if(!modal)return;
      if(e.key==='Escape'){
        e.preventDefault();
        e.stopImmediatePropagation();
        if(modal.id==='ck-rem-mlog-modal')closeMenstrualLogModal();
        else if(modal.id==='ck-reminder-editor-modal')closeEditorModal();
        else if(state.forcePreviewItem)closeForceModal();
        else shakeForceCard('请先回复这条提醒。');
        return;
      }
      if(e.key!=='Tab')return;
      var controls=Array.from(modal.querySelectorAll('button,input,textarea,summary')).filter(function(el){
        return !el.disabled&&el.tabIndex>=0&&el.getClientRects().length;
      });
      var first=controls[0],last=controls[controls.length-1];
      if(!controls.includes(document.activeElement)||document.activeElement===(e.shiftKey?first:last)){
        e.preventDefault();
        ((e.shiftKey?last:first)||modal.firstElementChild).focus();
      }
    },true);

    if(root.visualViewport){
      root.visualViewport.addEventListener('resize',syncReminderViewport);
      root.visualViewport.addEventListener('scroll',syncReminderViewport);
    }
  }

  function syncReminderViewport(){
    var vv=root.visualViewport;
    if(!vv)return;
    document.querySelectorAll('.rem-force-backdrop.open,.rem-dialog-backdrop.open').forEach(function(modal){
      modal.style.setProperty('--rm-view-top',(vv.scale===1?vv.offsetTop:0)+'px');
      modal.style.setProperty('--rm-view-height',(vv.scale===1?vv.height:root.innerHeight)+'px');
    });
  }

  function updateReplyAction(){
    var item=state.forcePreviewItem||state.items.find(function(it){return it.id===state.forceItemId});
    if(!item)return;
    var reply=$('ck-rem-force-input').value.trim();
    var matched=reply===activeConfirmPhrase(item);
    var verb=!reply?'提交回复':!matched?'明天 '+(item.remind_time||DEFAULT_REMIND_TIME)+' 再提醒':
      item.schedule_type==='menstrual'?(item.menstrual.phase==='on_period'?'记录结束日期':'记录开始日期'):'确认完成';
    var btn=$('ck-rem-force-submit');
    btn.textContent=(state.forcePreviewItem?'演练 · ':'')+verb;
    btn.classList.toggle('is-defer',!!reply&&!matched);
  }

  async function confirmRemoval(message,title){
    if(typeof root.ckConfirmDialog!=='function')return root.confirm(message);
    var modal=$('ckActionModal');
    modal.classList.add('rem-delete-dialog');
    try{
      return await root.ckConfirmDialog(message,{title:title,confirmText:'删除',danger:true});
    }finally{
      modal.classList.remove('rem-delete-dialog');
    }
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
          '<span>演练不会更改提醒</span>'+
          '<button type="button" class="rem-btn rem-btn-text" id="ck-rem-force-preview-close">退出预览</button>'+
        '</div>'+
        '<div class="rem-landscape rem-force-sky">'+landscape('force')+
          '<div class="rem-sky-copy">'+
            '<span class="rem-next-kicker">'+REM_ICONS.bell+'<span id="ck-rem-force-kind"></span></span>'+
            '<strong id="ck-rem-force-time"></strong>'+
            '<div id="ck-rem-force-day"></div>'+
          '</div>'+
        '</div>'+
        '<div class="rem-force-body">'+
          '<div class="rem-force-top">'+
            '<span class="rem-force-pill" id="ck-rem-force-pill"></span>'+
            '<span class="rem-force-counter" id="ck-rem-force-counter"></span>'+
          '</div>'+
          '<h3 class="rem-force-title" id="ck-rem-force-title"></h3>'+
          '<div class="rem-force-meta" id="ck-rem-force-meta"></div>'+


          '<div class="rem-force-menstrual-info" id="ck-rem-force-menstrual-info" hidden></div>'+
          '<div class="rem-force-note" id="ck-rem-force-note" hidden></div>'+
          '<div class="rem-force-prev" id="ck-rem-force-prev" hidden></div>'+
          '<div class="rem-force-rule" id="ck-rem-force-rule"></div>'+
          '<form class="rem-force-form" id="ck-rem-force-form" novalidate>'+
            '<div class="rem-force-date-wrap" id="ck-rem-force-date-wrap" hidden>'+
              '<label for="ck-rem-force-event-date" id="ck-rem-force-date-label">实际日期</label>'+
              '<input type="date" id="ck-rem-force-event-date" />'+
            '</div>'+
            '<input type="text" class="rem-force-input" aria-label="提醒回复" aria-describedby="ck-rem-force-rule" id="ck-rem-force-input" autocomplete="off" spellcheck="false" enterkeyhint="done" />'+
            '<div class="rem-force-feedback" id="ck-rem-force-feedback" aria-live="polite"></div>'+
            '<button type="submit" class="rem-btn rem-btn-primary rem-force-submit" id="ck-rem-force-submit">提交确认</button>'+
          '</form>'+
        '</div>'+
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener('click',function(e){
      if(e.target===wrap){
        if(state.forcePreviewItem){closeForceModal();return}
        shakeForceCard('请先在输入框填写内容后再提交，无法跳过。');
      }
    });
    $('ck-rem-force-preview-close').addEventListener('click',closeForceModal);
    $('ck-rem-force-form').addEventListener('submit',function(e){
      e.preventDefault();
      handleForceSubmit();
    });
    $('ck-rem-force-input').addEventListener('input',updateReplyAction);
    bindReminderDialogs();
  }

  function buildMenstrualLogModalOnce(){
    if($('ck-rem-mlog-modal'))return;
    var wrap=document.createElement('div');
    wrap.id='ck-rem-mlog-modal';
    wrap.className='rem-dialog-backdrop';
    wrap.setAttribute('role','dialog');
    wrap.setAttribute('aria-modal','true');
    wrap.setAttribute('aria-labelledby','ck-rem-mlog-title');
    wrap.innerHTML=
      '<div class="rem-dialog-card rem-mlog-card">'+
        '<div class="rem-dialog-head">'+
          '<div class="rem-dialog-head-title"><span class="rem-dialog-head-icon">'+REM_ICONS.moonPetal+'</span><h3 id="ck-rem-mlog-title">记录经期</h3></div>'+
          '<button type="button" class="rem-dialog-close" id="ck-rem-mlog-close" aria-label="关闭">'+REM_ICONS.close+'</button>'+
        '</div>'+
        '<p class="rem-mlog-desc" id="ck-rem-mlog-desc"></p>'+
        '<form id="ck-rem-mlog-form" novalidate>'+
          '<div class="rem-form-grid">'+
            '<div class="rem-field wide">'+
              '<label for="ck-rem-mlog-date" id="ck-rem-mlog-date-label">开始日期</label>'+
              '<input type="date" id="ck-rem-mlog-date" required />'+
            '</div>'+
            '<div class="rem-field wide" id="ck-rem-mlog-end-wrap" hidden>'+
              '<label for="ck-rem-mlog-end">结束日期（可选）</label>'+
              '<input type="date" id="ck-rem-mlog-end" />'+
              '<small>记不清可以留空。</small>'+
            '</div>'+
          '</div>'+
          '<div class="rem-form-error" role="alert" id="ck-rem-mlog-error"></div>'+
          '<div class="rem-dialog-foot">'+
            '<button type="button" class="rem-btn" id="ck-rem-mlog-cancel">取消</button>'+
            '<button type="submit" class="rem-btn rem-btn-primary" id="ck-rem-mlog-save">保存记录</button>'+
          '</div>'+
        '</form>'+
      '</div>';
    document.body.appendChild(wrap);
    $('ck-rem-mlog-close').addEventListener('click',closeMenstrualLogModal);
    $('ck-rem-mlog-cancel').addEventListener('click',closeMenstrualLogModal);
    wrap.addEventListener('click',function(e){if(e.target===wrap)closeMenstrualLogModal()});
    $('ck-rem-mlog-form').addEventListener('submit',function(e){
      e.preventDefault();
      submitMenstrualLogForm();
    });
  }

  function openMenstrualLogModal(item,mode){
    buildMenstrualLogModalOnce();
    state.mLogItemId=item.id;
    state.mLogMode=mode;
    var today=beijingParts(nowMs()).dateStr;
    var m=item.menstrual||{};
    $('ck-rem-mlog-error').textContent='';
    $('ck-rem-mlog-date').max=today;
    $('ck-rem-mlog-end').max=today;
    $('ck-rem-mlog-end').value='';
    if(mode==='start'){
      $('ck-rem-mlog-title').textContent='记录本次经期已来';
      $('ck-rem-mlog-desc').textContent='若比预计提前来了或今天刚来，选择实际第一天提交，系统将自动更新周期预测。';
      $('ck-rem-mlog-date-label').textContent='实际来潮第一天';
      $('ck-rem-mlog-date').value=today;
      $('ck-rem-mlog-end-wrap').hidden=true;
    }else if(mode==='end'){
      $('ck-rem-mlog-title').textContent='记录本次经期已结束';
      $('ck-rem-mlog-desc').textContent='本次经期自 '+(m.current_period_start||m.last_period_start||'')+' 开始，请选择实际彻底结束的日期。';
      $('ck-rem-mlog-date-label').textContent='实际结束日期';
      $('ck-rem-mlog-date').value=today;
      $('ck-rem-mlog-end-wrap').hidden=true;
    }else{
      $('ck-rem-mlog-title').textContent='补录往期经期记录';
      $('ck-rem-mlog-desc').textContent='选择一次往期经期的开始日期，用于校准预测。';
      $('ck-rem-mlog-date-label').textContent='往期开始日期';
      $('ck-rem-mlog-date').value=addDaysStr(m.last_period_start||today,-(m.cycle_length||MENSTRUAL_DEFAULT_CYCLE));
      $('ck-rem-mlog-end-wrap').hidden=false;
    }
    showReminderDialog($('ck-rem-mlog-modal'),$('ck-rem-mlog-date'));
  }

  function closeMenstrualLogModal(){
    var modal=$('ck-rem-mlog-modal');
    hideReminderDialog(modal);
    state.mLogItemId=null;
  }

  async function submitMenstrualLogForm(){
    var errEl=$('ck-rem-mlog-error');
    var saveBtn=$('ck-rem-mlog-save');
    errEl.textContent='';
    var dateVal=String($('ck-rem-mlog-date').value||'').trim();
    var endVal=String($('ck-rem-mlog-end').value||'').trim();
    if(!parseDateParts(dateVal)){errEl.textContent='请选择有效日期';return}
    var payload={action:'log_menstrual',id:state.mLogItemId,mode:state.mLogMode,revision:state.revision};
    if(state.mLogMode==='backfill'){
      payload.start_date=dateVal;
      if(endVal)payload.end_date=endVal;
    }else{
      payload.event_date=dateVal;
    }
    saveBtn.disabled=true;
    saveBtn.textContent='保存中…';
    try{
      var res=await apiRequest('POST',payload);
      var msg=(res&&res.outcome&&res.outcome.message)||'经期记录已保存。';
      closeMenstrualLogModal();
      showNotice(msg);
      state.banner=msg;
      state.bannerKind='';
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      errEl.textContent='保存失败：'+(err&&err.message||'请稍后重试');
    }finally{
      saveBtn.disabled=false;
      saveBtn.textContent='保存记录';
    }
  }

  async function deleteMenstrualRecord(item,startDate){
    var ok=await confirmRemoval('将移除 '+startDate+' 的记录，并重新计算周期。','删除这次记录？');
    if(!ok)return;
    try{
      var res=await apiRequest('POST',{
        action:'log_menstrual',id:item.id,mode:'delete_record',
        start_date:startDate,revision:state.revision
      });
      var msg=(res&&res.outcome&&res.outcome.message)||'已删除该条经期记录。';
      showNotice(msg);
      state.banner=msg;
      state.bannerKind='';
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      setBanner('删除记录失败：'+(err&&err.message||'网络异常'),'is-error');
    }
  }

  function renderEditorPresets(){
    var presetsBox=$('ck-rem-editor-presets');
    if(!presetsBox)return;
    var isEdit=!!state.editingId;
    var isMenstrualMode=($('ck-rem-f-schedule')&&$('ck-rem-f-schedule').value==='menstrual');
    if(isEdit||isMenstrualMode){
      presetsBox.hidden=true;
      presetsBox.replaceChildren();
      return;
    }
    var available=getAvailablePresets(state.items);
    presetsBox.replaceChildren();
    if(!available.length){
      presetsBox.hidden=true;
      return;
    }
    presetsBox.hidden=false;
    var pLabel=document.createElement('span');
    pLabel.className='rem-presets-label';
    pLabel.textContent='常用模板';
    presetsBox.appendChild(pLabel);
    available.forEach(function(preset){
      var btn=document.createElement('button');
      btn.type='button';
      btn.className='rem-preset-chip'+(preset.schedule_type==='menstrual'?' is-menstrual':'');
      btn.dataset.presetKey=preset.key||'';
      btn.innerHTML=(preset.schedule_type==='menstrual'?REM_ICONS.moonPetal:REM_ICONS.add);
      var sp=document.createElement('span');
      sp.textContent=preset.label;
      btn.appendChild(sp);
      btn.addEventListener('click',function(){applyPresetToEditor(preset)});
      presetsBox.appendChild(btn);
    });
  }

  function setEditorScheduleType(type,opts){
    opts=opts||{};
    var sel=$('ck-rem-f-schedule');
    if(!sel)return;
    var valid=(['once','monthly','interval_days','yearly','menstrual'].indexOf(type)>=0)?type:'once';
    sel.value=valid;

    var phraseInput=$('ck-rem-f-phrase');
    if(phraseInput&&!opts.keepPhrase){
      var cur=String(phraseInput.value||'').trim();
      var isAutoPhrase=!state.editorPhraseTouched||!cur||cur===DEFAULT_DONE_PHRASE||cur===DEFAULT_CONFIRM_PHRASE||cur===MENSTRUAL_DEFAULT_START_PHRASE;
      if(valid==='menstrual'){
        if(isAutoPhrase)phraseInput.value=MENSTRUAL_DEFAULT_START_PHRASE;
      }else if(isAutoPhrase&&cur===MENSTRUAL_DEFAULT_START_PHRASE){
        phraseInput.value=DEFAULT_DONE_PHRASE;
      }else if(!cur){
        phraseInput.value=DEFAULT_DONE_PHRASE;
      }
    }

    var titleInput=$('ck-rem-f-title');
    if(titleInput&&!opts.keepTitle){
      var curTitle=String(titleInput.value||'').trim();
      if(valid==='menstrual'&&!curTitle){
        titleInput.value='月经周期强提醒';
      }else if(valid!=='menstrual'&&curTitle==='月经周期强提醒'&&!state.editingId){
        titleInput.value='';
      }
    }

    syncEditorFieldVisibility();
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
      '<div class="rem-dialog-card" id="ck-rem-editor-card">'+
        '<div class="rem-dialog-head rem-landscape">'+landscape('editor')+
          '<div class="rem-dialog-head-title"><h3 id="ck-rem-editor-title">新建提醒</h3></div>'+
          '<button type="button" class="rem-dialog-close" id="ck-rem-editor-close" aria-label="关闭">'+REM_ICONS.close+'</button>'+
        '</div>'+
        '<div class="rem-editor-mode-back" id="ck-rem-editor-mode-back" hidden>'+
          '<button type="button" class="rem-link-btn" id="ck-rem-back-regular-btn">← 改建普通提醒</button>'+
        '</div>'+
        '<div class="rem-presets rem-editor-presets" id="ck-rem-editor-presets" hidden></div>'+
        '<form id="ck-rem-editor-form" novalidate>'+
          '<select id="ck-rem-f-schedule" data-ck-native="true" hidden>'+
            '<option value="once">单次提醒</option>'+
            '<option value="monthly">每月固定日</option>'+
            '<option value="interval_days">每隔固定天数</option>'+
            '<option value="yearly">每年固定日</option>'+
            '<option value="menstrual">月经周期（智能预测）</option>'+
          '</select>'+
          '<div class="rem-schedule-seg-wrap" id="ck-rem-schedule-seg-wrap">'+
            '<div class="rem-schedule-seg" id="ck-rem-schedule-seg" role="radiogroup" aria-label="提醒频率">'+
              '<button type="button" class="rem-seg-btn" role="radio" aria-checked="true" data-schedule="once">单次</button>'+
              '<button type="button" class="rem-seg-btn" role="radio" aria-checked="false" data-schedule="monthly">每月</button>'+
              '<button type="button" class="rem-seg-btn" role="radio" aria-checked="false" data-schedule="interval_days">每隔几天</button>'+
              '<button type="button" class="rem-seg-btn" role="radio" aria-checked="false" data-schedule="yearly">每年</button>'+
            '</div>'+
          '</div>'+
          '<div class="rem-menstrual-auto-banner" id="ck-rem-menstrual-auto-banner" hidden>'+
            '<span class="rem-menstrual-auto-icon">'+REM_ICONS.moonPetal+'</span>'+
            '<p>记录实际日期后，预测会自动校准。</p>'+
          '</div>'+
          '<div class="rem-form-grid">'+
            '<div class="rem-field wide">'+
              '<label for="ck-rem-f-title">提醒名称</label>'+
              '<input id="ck-rem-f-title" type="text" maxlength="80" placeholder="例如：明天下午拿快递 / 周三去复查" required />'+
            '</div>'+
            '<div class="rem-form-pair wide">'+
              '<div class="rem-field" id="ck-rem-f-date-wrap">'+
                '<label for="ck-rem-f-date" id="ck-rem-f-date-label">提醒日期</label>'+
                '<input id="ck-rem-f-date" type="date" required />'+
              '</div>'+
              '<div class="rem-field" id="ck-rem-f-m-last-wrap" hidden>'+
                '<label for="ck-rem-f-m-last">上次月经第一天</label>'+
                '<input id="ck-rem-f-m-last" type="date" />'+
                '<small id="ck-rem-f-m-last-hint">大概日期也可，后续记录会自动校准</small>'+
              '</div>'+
              '<div class="rem-field" id="ck-rem-f-time-wrap">'+
                '<label for="ck-rem-f-time">时间（北京）</label>'+
                '<input id="ck-rem-f-time" type="time" value="08:00" required />'+
              '</div>'+
            '</div>'+
            '<div class="rem-field wide" id="ck-rem-f-day-wrap" hidden>'+
              '<label for="ck-rem-f-day">每月几号重复（1-31）</label>'+
              '<input id="ck-rem-f-day" type="number" min="1" max="31" value="1" />'+
              '<small>要改本期，请修改上方的「下次提醒日期」。这里仅设置以后每月的日期，当月没有这一天时取月末。</small>'+
            '</div>'+
            '<div class="rem-field wide" id="ck-rem-f-interval-wrap" hidden>'+
              '<label for="ck-rem-f-interval">每隔几天重复</label>'+
              '<input id="ck-rem-f-interval" type="number" min="1" max="3650" value="30" />'+
              '<small>确认本次完成后，将按此间隔自动推算下一次提醒日期</small>'+
            '</div>'+
            '<div class="rem-field wide" id="ck-rem-f-note-wrap">'+
              '<label for="ck-rem-f-note">备注（可选）</label>'+
              '<textarea id="ck-rem-f-note" rows="2" maxlength="500" placeholder="可写注意事项或准备清单（勿存密码）"></textarea>'+
            '</div>'+
          '</div>'+
          '<details class="rem-advanced-box" id="ck-rem-f-advanced">'+
            '<summary class="rem-advanced-summary" id="ck-rem-f-advanced-summary">高级设置</summary>'+
            '<div class="rem-advanced-body">'+
              '<div class="rem-form-grid">'+
                '<div class="rem-field wide" id="ck-rem-f-phrase-wrap">'+
                  '<label for="ck-rem-f-phrase" id="ck-rem-f-phrase-label">完成确认口令</label>'+
                  '<input id="ck-rem-f-phrase" type="text" maxlength="30" value="已完成" placeholder="已完成" />'+
                  '<small id="ck-rem-f-phrase-hint">到点弹窗只有输入这个词才会关闭；输入其他内容则次日同时间继续提醒。</small>'+
                '</div>'+
                '<div class="rem-field" id="ck-rem-f-m-cycle-wrap" hidden>'+
                  '<label for="ck-rem-f-m-cycle">初始周期天数（15-60）</label>'+
                  '<input id="ck-rem-f-m-cycle" type="number" min="15" max="60" value="28" />'+
                  '<small>默认 28 天，记录多次后自动学习</small>'+
                '</div>'+
                '<div class="rem-field" id="ck-rem-f-m-period-wrap" hidden>'+
                  '<label for="ck-rem-f-m-period">初始持续天数（1-14）</label>'+
                  '<input id="ck-rem-f-m-period" type="number" min="1" max="14" value="5" />'+
                  '<small>默认 5 天，记录结束日后自动校准</small>'+
                '</div>'+
                '<div class="rem-field" id="ck-rem-f-m-advance-wrap" hidden>'+
                  '<label for="ck-rem-f-m-advance">提前几天提醒（0-7）</label>'+
                  '<input id="ck-rem-f-m-advance" type="number" min="0" max="7" value="2" />'+
                  '<small>默认提前 2 天开始提醒准备</small>'+
                '</div>'+
                '<div class="rem-field" id="ck-rem-f-m-track-wrap" hidden>'+
                  '<label class="rem-check-label" for="ck-rem-f-m-track-end">'+
                    '<input id="ck-rem-f-m-track-end" type="checkbox" checked />'+
                    '<span>预计结束时提醒记录「已结束」</span>'+
                  '</label>'+
                '</div>'+
                '<div class="rem-field wide" id="ck-rem-f-m-end-phrase-wrap" hidden>'+
                  '<label for="ck-rem-f-m-end-phrase">经期结束确认口令</label>'+
                  '<input id="ck-rem-f-m-end-phrase" type="text" maxlength="30" value="已结束" placeholder="已结束" />'+
                '</div>'+
              '</div>'+
            '</div>'+
          '</details>'+
          '<div class="rem-form-preview" aria-live="polite" id="ck-rem-f-preview"></div>'+
          '<div class="rem-form-error" role="alert" id="ck-rem-f-error"></div>'+
          '<div class="rem-dialog-foot">'+
            '<button type="button" class="rem-btn" id="ck-rem-editor-cancel">取消</button>'+
            '<button type="submit" class="rem-btn rem-btn-primary" id="ck-rem-editor-save">保存提醒</button>'+
          '</div>'+
        '</form>'+
      '</div>';
    document.body.appendChild(wrap);

    $('ck-rem-editor-close').addEventListener('click',closeEditorModal);
    $('ck-rem-editor-cancel').addEventListener('click',closeEditorModal);
    wrap.addEventListener('click',function(e){if(e.target===wrap)closeEditorModal()});

    $('ck-rem-back-regular-btn').addEventListener('click',function(){
      setEditorScheduleType('once');
      renderEditorPresets();
    });

    Array.from(wrap.querySelectorAll('#ck-rem-schedule-seg .rem-seg-btn')).forEach(function(btn){
      btn.addEventListener('click',function(){
        setEditorScheduleType(btn.dataset.schedule||'once');
      });
    });

    $('ck-rem-schedule-seg').addEventListener('keydown',function(e){
      if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();
      var radios=Array.from(this.querySelectorAll('button'));
      var direction=e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1;
      var next=radios[(radios.indexOf(e.target)+direction+radios.length)%radios.length];
      next.click();
      next.focus();
    });
    $('ck-rem-f-schedule').addEventListener('change',function(){
      setEditorScheduleType($('ck-rem-f-schedule').value);
    });

    $('ck-rem-f-phrase').addEventListener('input',function(){
      state.editorPhraseTouched=true;
      updateEditorPreview();
    });

    $('ck-rem-f-m-track-end').addEventListener('change',syncEditorFieldVisibility);
    [
      'ck-rem-f-date','ck-rem-f-time','ck-rem-f-day','ck-rem-f-interval',
      'ck-rem-f-m-last','ck-rem-f-m-cycle','ck-rem-f-m-period','ck-rem-f-m-advance','ck-rem-f-m-end-phrase'
    ].forEach(function(id){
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
    var card=$('ck-rem-force-card');
    var preview=!!opts.preview;
    state.forcePreviewItem=preview?item:null;
    state.forceItemId=preview?null:item.id;
    state.forceQueueTotal=preview?1:(opts.total||1);

    var isM=item.schedule_type==='menstrual'&&item.menstrual;
    var phrase=activeConfirmPhrase(item);
    var timeStr=item.remind_time||DEFAULT_REMIND_TIME;
    var todayStr=beijingParts(nowMs()).dateStr;
    var overdue=diffDaysStr(item.next_due_date,todayStr);
    var mInfo=isM?describeMenstrualInsight(item,nowMs()):null;

    card.classList.toggle('is-menstrual',!!isM);
    $('ck-rem-force-preview-bar').hidden=!preview;

    var phaseEnd=isM&&mInfo.phase==='on_period';
    var trigger=effectiveTriggerDate(item);
    setDial(card,timeStr);
    $('ck-rem-force-kind').textContent=preview?'提醒预览':'强制提醒';
    $('ck-rem-force-time').textContent=timeStr;
    $('ck-rem-force-day').textContent=dayLabel(trigger,todayStr);
    $('ck-rem-force-pill').textContent=isM?(phaseEnd?'经期结束确认':'月经周期提醒'):
      preview?SCHEDULE_LABELS[item.schedule_type]:(overdue>0?'已逾期 '+overdue+' 天':'已到提醒时间');
    $('ck-rem-force-counter').textContent=preview?'仅演练':
      (state.forceQueueTotal>1?'待处理 1 / '+state.forceQueueTotal+' 条':'待处理 1 条');
    $('ck-rem-force-title').textContent=item.title||'未命名提醒';

    var meta=[];
    if(isM){
      meta.push(phaseEnd?'本次开始 '+(item.menstrual.current_period_start||item.menstrual.last_period_start):'上次开始 '+item.menstrual.last_period_start);
      meta.push(phaseEnd?'预计持续 '+mInfo.predictedPeriodLength+' 天':'预计 '+mInfo.predictedNextStart+' 来潮 (±'+mInfo.spreadDays+' 天)');
    }else if(item.schedule_type!=='once'){
      meta.push(describeSchedule(item).split(' · ')[0]);
    }
    if(effectiveSnoozeDate(item))meta.push('原定 '+item.next_due_date);
    $('ck-rem-force-meta').textContent=meta.join(' · ');
    var mInfoEl=$('ck-rem-force-menstrual-info');
    mInfoEl.hidden=!isM;
    if(isM){
      var stage=phaseEnd?'经期第 '+mInfo.periodDay+' 天':'周期第 '+mInfo.cycleDay+' 天';
      var left=mInfo.daysUntilNext;
      var delta=left<0?'已推迟 '+(-left)+' 天':left===0?'今天预计来潮':'距预计来潮还有 '+left+' 天';
      mInfoEl.textContent=stage+' · '+(phaseEnd?'预计周期 '+mInfo.predictedCycleLength+' 天':delta)+(mInfo.healthNote?'。'+mInfo.healthNote:'');
    }


    var noteEl=$('ck-rem-force-note');
    if(item.note){noteEl.hidden=false;noteEl.textContent=item.note}
    else{noteEl.hidden=true;noteEl.textContent=''}

    var prevEl=$('ck-rem-force-prev');
    if(item.last_response_at&&item.last_response_matched===false&&item.last_response_text){
      prevEl.hidden=false;
      prevEl.textContent='上次（'+formatStamp(item.last_response_at)+'）你回复了「'+item.last_response_text+'」，尚未确认。';
    }else{
      prevEl.hidden=true;
      prevEl.textContent='';
    }

    var dateWrap=$('ck-rem-force-date-wrap');
    var dateInput=$('ck-rem-force-event-date');
    if(isM&&mInfo){
      dateWrap.hidden=false;
      $('ck-rem-force-date-label').textContent=phaseEnd?'实际结束日期':'实际来潮日期';
      dateInput.max=todayStr;
      dateInput.value=todayStr;
    }else{
      dateWrap.hidden=true;
      dateInput.value='';
    }

    var ruleEl=$('ck-rem-force-rule');
    ruleEl.innerHTML='';
    var lead=isM?(phaseEnd?'经期已结束，输入 ':'已经来潮，输入 '):'完成后输入 ';
    var rule=createNode('label','',lead);
    rule.htmlFor='ck-rem-force-input';
    rule.appendChild(createNode('strong','',phrase));
    var tip=(isM?'口令匹配才记录日期。':'')+'其他回复将顺延到明天 '+timeStr+'。';
    ruleEl.append(rule,createNode('p','',tip));
    var input=$('ck-rem-force-input');
    input.value='';
    input.placeholder=isM?(phaseEnd?'输入口令，或回复还没结束':'输入口令，或回复还没来'):'输入口令或未完成说明';
    input.disabled=false;

    var fb=$('ck-rem-force-feedback');
    fb.className='rem-force-feedback';
    fb.textContent='';

    var submitBtn=$('ck-rem-force-submit');
    submitBtn.disabled=false;


    updateReplyAction();
    card.classList.remove('is-shake');
    showReminderDialog(modal,input);
    document.body.classList.add('ck-rem-force-open');
  }

  function closeForceModal(){
    var modal=$('ck-reminder-force-modal');
    hideReminderDialog(modal);
    document.body.classList.remove('ck-rem-force-open');
    state.forceItemId=null;
    state.forcePreviewItem=null;
    state.forceQueueTotal=0;
  }

  function checkDueAndEnforce(){
    updateNavBadge();
    if(!isAuthenticated()||state.busy||!state.loaded)return;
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
        if(!retried&&body&&typeof body==='object'&&body.action!=='upsert'){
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
    if(!currentItem){closeForceModal();return}
    var phrase=activeConfirmPhrase(currentItem);
    var isM=currentItem.schedule_type==='menstrual';
    var eventDate=isM?String(($('ck-rem-force-event-date')&&$('ck-rem-force-event-date').value)||'').trim():'';
    if(!text){
      shakeForceCard('请先输入「'+phrase+'」或其他说明后再提交。');
      return;
    }

    if(state.forcePreviewItem){
      try{
        var sim=applyResponseLocal(state.forcePreviewItem,text,nowMs(),eventDate);
        fb.className='rem-force-feedback '+(sim.outcome.matched?'is-ok':'');
        fb.textContent='【演练结果】'+sim.outcome.message;
        input.value='';
        updateReplyAction();
      }catch(e){
        fb.className='rem-force-feedback';
        fb.textContent='【演练校验】'+(e&&e.message||'输入无效');
      }
      return;
    }

    state.submitting=true;
    submitBtn.disabled=true;
    submitBtn.textContent='正在保存…';
    input.disabled=true;
    fb.className='rem-force-feedback';
    fb.textContent='';

    try{
      var reqBody={action:'respond',id:currentItem.id,text:text,revision:state.revision};
      if(isM&&eventDate)reqBody.event_date=eventDate;
      var res=await apiRequest('POST',reqBody);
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
    var type=preset.schedule_type||'once';
    $('ck-rem-f-title').value=preset.title||'';
    $('ck-rem-f-schedule').value=type;
    $('ck-rem-f-time').value=preset.remind_time||DEFAULT_REMIND_TIME;
    $('ck-rem-f-date').value=today;
    $('ck-rem-f-phrase').value=preset.confirm_phrase||(type==='menstrual'?MENSTRUAL_DEFAULT_START_PHRASE:DEFAULT_DONE_PHRASE);
    state.editorPhraseTouched=false;
    $('ck-rem-f-note').value=preset.note||'';
    if(type==='menstrual'){
      var pm=preset.menstrual||{};
      $('ck-rem-f-m-last').max=today;
      $('ck-rem-f-m-last').value=addDaysStr(today,-(pm.cycle_length||MENSTRUAL_DEFAULT_CYCLE)+3);
      $('ck-rem-f-m-cycle').value=String(pm.cycle_length||MENSTRUAL_DEFAULT_CYCLE);
      $('ck-rem-f-m-period').value=String(pm.period_length||MENSTRUAL_DEFAULT_PERIOD);
      $('ck-rem-f-m-advance').value=String(typeof pm.advance_days==='number'?pm.advance_days:MENSTRUAL_DEFAULT_ADVANCE);
      $('ck-rem-f-m-track-end').checked=(pm.track_end!==false);
      $('ck-rem-f-m-end-phrase').value=pm.end_confirm_phrase||MENSTRUAL_DEFAULT_END_PHRASE;
    }
    if($('ck-rem-f-advanced'))$('ck-rem-f-advanced').open=false;
    syncDayMonthFromDate();
    syncEditorFieldVisibility();
    renderEditorPresets();
    updateEditorPreview();
  }

  function syncDayMonthFromDate(){
    var parts=parseDateParts($('ck-rem-f-date').value);
    if(!parts)return;
    $('ck-rem-f-day').value=String(parts.day);
  }

  function syncEditorFieldVisibility(){
    var type=$('ck-rem-f-schedule').value||'once';
    var isM=(type==='menstrual');
    var isEdit=!!state.editingId;
    var card=$('ck-rem-editor-card');
    if(card)card.classList.toggle('is-menstrual',isM);


    $('ck-rem-editor-title').textContent=isM
      ?(isEdit?'编辑月经周期提醒':'开启月经周期智能提醒')
      :(isEdit?'编辑提醒':'新建提醒');

    $('ck-rem-editor-mode-back').hidden=!(isM&&!isEdit);
    $('ck-rem-schedule-seg-wrap').hidden=isM;
    $('ck-rem-menstrual-auto-banner').hidden=!isM;

    Array.from(document.querySelectorAll('#ck-rem-schedule-seg .rem-seg-btn')).forEach(function(btn){
      var active=(btn.dataset.schedule===type);
      btn.classList.toggle('is-active',active);
      btn.setAttribute('aria-checked',active?'true':'false');
      btn.tabIndex=active?0:-1;
    });

    $('ck-rem-f-date-wrap').hidden=isM;
    $('ck-rem-f-date-label').textContent=(type==='once')?'提醒日期':'下次提醒日期';
    $('ck-rem-f-day-wrap').hidden=(type!=='monthly');
    $('ck-rem-f-interval-wrap').hidden=(type!=='interval_days');
    $('ck-rem-f-m-last-wrap').hidden=!isM;

    var editingItem=state.editingId?state.items.find(function(it){return it.id===state.editingId}):null;
    var recCount=(editingItem&&editingItem.menstrual&&Array.isArray(editingItem.menstrual.records))?editingItem.menstrual.records.length:0;
    $('ck-rem-f-m-last-hint').textContent=(isEdit&&recCount>1)
      ?('已记录 '+recCount+' 次，系统正自动校准周期；增补往期请在卡片点「补录往期」')
      :'大概日期也可，后续记录会自动校准';

    $('ck-rem-f-m-cycle-wrap').hidden=!isM;
    $('ck-rem-f-m-period-wrap').hidden=!isM;
    $('ck-rem-f-m-advance-wrap').hidden=!isM;
    $('ck-rem-f-m-track-wrap').hidden=!isM;
    $('ck-rem-f-m-end-phrase-wrap').hidden=!(isM&&$('ck-rem-f-m-track-end').checked);

    var titlePlaceholders={
      once:'例如：明天下午拿快递 / 周三去复查',
      monthly:'例如：Claude 订阅礼品卡充值 / 交房租',
      interval_days:'例如：更换滤芯 / 补缴流量费',
      yearly:'例如：域名提前续费 / 保险到期',
      menstrual:'例如：月经周期强提醒'
    };
    $('ck-rem-f-title').placeholder=titlePlaceholders[type]||titlePlaceholders.once;

    $('ck-rem-f-phrase-label').textContent=isM
      ?'经期来潮确认口令'
      :(type==='once'?'完成确认口令':'结束本期确认口令');
    $('ck-rem-f-phrase').placeholder=isM?MENSTRUAL_DEFAULT_START_PHRASE:DEFAULT_DONE_PHRASE;
    $('ck-rem-f-phrase-hint').textContent=isM
      ?'输入这个词才会记录本次经期开始并推算下个周期；输入其他任意文字（如「还没来」）则次日同时间继续提醒。'
      :(type==='once'
        ?'到点弹窗只有输入这个词才会结束提醒；输入其他内容则次日同时间继续提醒。'
        :'只有精确输入这个词才会结束本期；输入其他内容则次日同时间继续提醒。');

    renderEditorPresets();
    updateEditorPreview();
  }

  function updateEditorPreview(){
    var box=$('ck-rem-f-preview');
    var advSum=$('ck-rem-f-advanced-summary');
    if(!box)return;
    var today=beijingParts(nowMs()).dateStr;
    var timeVal=$('ck-rem-f-time').value||DEFAULT_REMIND_TIME;
    setDial($('ck-rem-editor-card'),timeVal);
    var type=$('ck-rem-f-schedule').value||'once';
    if(type==='menstrual'){
      var lastStart=$('ck-rem-f-m-last').value||today;
      var cycle=clampInt($('ck-rem-f-m-cycle').value,15,60,MENSTRUAL_DEFAULT_CYCLE);
      var period=clampInt($('ck-rem-f-m-period').value,1,14,MENSTRUAL_DEFAULT_PERIOD);
      var adv=clampInt($('ck-rem-f-m-advance').value,0,7,MENSTRUAL_DEFAULT_ADVANCE);
      var trackEnd=!!$('ck-rem-f-m-track-end').checked;
      var phrase=String($('ck-rem-f-phrase').value||'').trim()||MENSTRUAL_DEFAULT_START_PHRASE;
      var endPhrase=String($('ck-rem-f-m-end-phrase').value||'').trim()||MENSTRUAL_DEFAULT_END_PHRASE;
      var editingItem=state.editingId?state.items.find(function(it){return it.id===state.editingId}):null;
      var baseRecords=(editingItem&&editingItem.schedule_type==='menstrual'&&editingItem.menstrual&&Array.isArray(editingItem.menstrual.records))
        ?editingItem.menstrual.records.slice()
        :[];
      var previewCalc=recomputeMenstrual({
        phase:(editingItem&&editingItem.menstrual&&editingItem.menstrual.phase)||'waiting_start',
        last_period_start:lastStart,
        current_period_start:(editingItem&&editingItem.menstrual&&editingItem.menstrual.current_period_start)||'',
        cycle_length:cycle,
        period_length:period,
        advance_days:adv,
        track_end:trackEnd,
        end_confirm_phrase:endPhrase,
        records:baseRecords.length>1?baseRecords:[{start_date:lastStart,end_date:'',duration_days:0,cycle_days:0}]
      },today,false);
      var pm=previewCalc.menstrual;
      if(advSum){
        advSum.textContent='自动参数设置 · 周期 '+cycle+' 天 · 经期 '+period+' 天 · 提前 '+adv+' 天 · 口令「'+phrase+(trackEnd?('/'+endPhrase):'')+'」';
      }
      var txt='自动预测：预计下次来潮 '+pm.predicted_next_start+'（周期约 '+pm.predicted_cycle_length+' 天），将从 '+previewCalc.next_due_date+' '+timeVal+' 起提前 '+adv+' 天提醒，记录实际日期后自动校准。';
      box.textContent=txt;
      return;
    }

    var dateVal=$('ck-rem-f-date').value||today;
    var parts=parseDateParts(dateVal);
    var current=state.editingId&&state.items.find(function(it){return it.id===state.editingId});
    var nextDate=current&&dateVal===current.next_due_date&&type===current.schedule_type&&timeVal===current.remind_time
      ?effectiveTriggerDate(current):dateVal;
    var nextLabel=(nextDate!==dateVal?'本期已顺延至 ':'下次 ')+nextDate+' '+timeVal;
    var rPhrase=String($('ck-rem-f-phrase').value||'').trim()||DEFAULT_DONE_PHRASE;
    if(advSum){
      advSum.textContent='高级设置 · 确认口令「'+rPhrase+'」';
    }
    if(type==='once'){
      box.textContent=nextLabel+' 提醒，输入「'+rPhrase+'」后结束，不再重复。';
    }else if(type==='monthly'){
      var dom=clampInt($('ck-rem-f-day').value,1,31,parts?parts.day:1);
      box.textContent=nextLabel+' 提醒。输入「'+rPhrase+'」结束本期后，每月 '+dom+' 号重复。';
    }else if(type==='interval_days'){
      var iv=clampInt($('ck-rem-f-interval').value,1,3650,30);
      box.textContent=nextLabel+' 提醒，之后每隔 '+iv+' 天重复。输入「'+rPhrase+'」结束本期。';
    }else if(type==='yearly'){
      var mo=parts?parts.month:1;
      var dy=parts?parts.day:1;
      box.textContent=nextLabel+' 提醒，之后每年 '+mo+' 月 '+dy+' 日重复。输入「'+rPhrase+'」结束本期。';
    }
  }

  function openEditorModal(item,preset){
    buildEditorModalOnce();
    var isEdit=!!item;
    state.editingId=isEdit?item.id:null;
    $('ck-rem-f-error').textContent='';
    if($('ck-rem-f-advanced'))$('ck-rem-f-advanced').open=false;
    var today=beijingParts(nowMs()).dateStr;
    $('ck-rem-f-m-last').max=today;
    if(isEdit){
      state.editorPhraseTouched=true;
      $('ck-rem-f-title').value=item.title||'';
      $('ck-rem-f-schedule').value=item.schedule_type||'once';
      $('ck-rem-f-time').value=item.remind_time||DEFAULT_REMIND_TIME;
      $('ck-rem-f-date').value=item.next_due_date||today;
      $('ck-rem-f-day').value=String(item.day_of_month||1);
      $('ck-rem-f-interval').value=String(item.interval_days||30);
      $('ck-rem-f-phrase').value=item.confirm_phrase||(item.schedule_type==='menstrual'?MENSTRUAL_DEFAULT_START_PHRASE:DEFAULT_DONE_PHRASE);
      $('ck-rem-f-note').value=item.note||'';
      var m=item.menstrual||{};
      $('ck-rem-f-m-last').value=m.last_period_start||today;
      $('ck-rem-f-m-cycle').value=String(m.cycle_length||MENSTRUAL_DEFAULT_CYCLE);
      $('ck-rem-f-m-period').value=String(m.period_length||MENSTRUAL_DEFAULT_PERIOD);
      $('ck-rem-f-m-advance').value=String(typeof m.advance_days==='number'?m.advance_days:MENSTRUAL_DEFAULT_ADVANCE);
      $('ck-rem-f-m-track-end').checked=(m.track_end!==false);
      $('ck-rem-f-m-end-phrase').value=m.end_confirm_phrase||MENSTRUAL_DEFAULT_END_PHRASE;
    }else if(preset){
      applyPresetToEditor(preset);
    }else{
      state.editorPhraseTouched=false;
      $('ck-rem-f-title').value='';
      $('ck-rem-f-schedule').value='once';
      $('ck-rem-f-time').value=DEFAULT_REMIND_TIME;
      $('ck-rem-f-date').value=today;
      $('ck-rem-f-interval').value='30';
      $('ck-rem-f-phrase').value=DEFAULT_DONE_PHRASE;
      $('ck-rem-f-note').value='';
      $('ck-rem-f-m-last').value=addDaysStr(today,-25);
      $('ck-rem-f-m-cycle').value=String(MENSTRUAL_DEFAULT_CYCLE);
      $('ck-rem-f-m-period').value=String(MENSTRUAL_DEFAULT_PERIOD);
      $('ck-rem-f-m-advance').value=String(MENSTRUAL_DEFAULT_ADVANCE);
      $('ck-rem-f-m-track-end').checked=true;
      $('ck-rem-f-m-end-phrase').value=MENSTRUAL_DEFAULT_END_PHRASE;
      syncDayMonthFromDate();
    }
    syncEditorFieldVisibility();
    showReminderDialog($('ck-reminder-editor-modal'),$('ck-rem-f-schedule').value==='menstrual'&&!isEdit?$('ck-rem-f-m-last'):$('ck-rem-f-title'));
  }

  function closeEditorModal(){
    var modal=$('ck-reminder-editor-modal');
    hideReminderDialog(modal);
    state.editingId=null;
    state.editorPhraseTouched=false;
  }

  async function submitEditorForm(){
    var errEl=$('ck-rem-f-error');
    var saveBtn=$('ck-rem-editor-save');
    errEl.textContent='';
    var today=beijingParts(nowMs()).dateStr;
    var title=String($('ck-rem-f-title').value||'').trim();
    var scheduleType=$('ck-rem-f-schedule').value||'once';
    var remindTime=$('ck-rem-f-time').value||DEFAULT_REMIND_TIME;
    var defaultPhrase=scheduleType==='menstrual'?MENSTRUAL_DEFAULT_START_PHRASE:DEFAULT_DONE_PHRASE;
    var phrase=String($('ck-rem-f-phrase').value||'').trim()||defaultPhrase;
    var note=String($('ck-rem-f-note').value||'').trim();

    if(!title){errEl.textContent='请填写提醒名称';return}

    var itemPayload={
      title:title,note:note,schedule_type:scheduleType,
      remind_time:remindTime,confirm_phrase:phrase
    };

    if(scheduleType==='menstrual'){
      var lastStart=String($('ck-rem-f-m-last').value||'').trim();
      if(!parseDateParts(lastStart)){errEl.textContent='请选择有效的「上次月经第一天」';return}
      if(lastStart>today){errEl.textContent='上次月经第一天不能晚于今天（'+today+'）';return}
      var cyc=Number($('ck-rem-f-m-cycle').value);
      var per=Number($('ck-rem-f-m-period').value);
      var adv=Number($('ck-rem-f-m-advance').value);
      if(!isFinite(cyc)||cyc<15||cyc>60){errEl.textContent='初始周期天数需在 15 到 60 天之间';return}
      if(!isFinite(per)||per<1||per>14){errEl.textContent='初始持续天数需在 1 到 14 天之间';return}
      if(!isFinite(adv)||adv<0||adv>7){errEl.textContent='提前提醒天数需在 0 到 7 天之间';return}
      var endPhrase=String($('ck-rem-f-m-end-phrase').value||'').trim()||MENSTRUAL_DEFAULT_END_PHRASE;
      itemPayload.menstrual={
        last_period_start:lastStart,
        cycle_length:Math.round(cyc),
        period_length:Math.round(per),
        advance_days:Math.round(adv),
        track_end:!!$('ck-rem-f-m-track-end').checked,
        end_confirm_phrase:endPhrase
      };
    }else{
      var nextDueDate=$('ck-rem-f-date').value;
      var dueParts=parseDateParts(nextDueDate);
      if(!dueParts){errEl.textContent='请选择有效的提醒日期';return}
      itemPayload.next_due_date=nextDueDate;
      if(scheduleType==='monthly'){
        var dom=Number($('ck-rem-f-day').value);
        if(!isFinite(dom)||dom<1||dom>31){errEl.textContent='每月日期需在 1 到 31 号之间';return}
        itemPayload.day_of_month=Math.round(dom);
        itemPayload.month_of_year=dueParts.month;
        itemPayload.interval_days=30;
      }else if(scheduleType==='interval_days'){
        var iv=Number($('ck-rem-f-interval').value);
        if(!isFinite(iv)||iv<1||iv>3650){errEl.textContent='间隔天数需在 1 到 3650 天之间';return}
        itemPayload.day_of_month=dueParts.day;
        itemPayload.month_of_year=dueParts.month;
        itemPayload.interval_days=Math.round(iv);
      }else if(scheduleType==='yearly'){
        itemPayload.day_of_month=dueParts.day;
        itemPayload.month_of_year=dueParts.month;
        itemPayload.interval_days=365;
      }else{
        itemPayload.day_of_month=dueParts.day;
        itemPayload.month_of_year=dueParts.month;
        itemPayload.interval_days=30;
      }
    }

    if(state.editingId)itemPayload.id=state.editingId;
    var previous=itemPayload.id&&state.items.find(function(it){return it.id===itemPayload.id});
    var dateChanged=previous&&itemPayload.next_due_date&&itemPayload.next_due_date!==previous.next_due_date;
    var scheduleChanged=previous&&scheduleType!=='menstrual'&&(
      dateChanged||scheduleType!==previous.schedule_type||remindTime!==previous.remind_time
    );
    if(scheduleChanged)itemPayload.snooze_until_date='';

    saveBtn.disabled=true;
    saveBtn.textContent='保存中…';
    try{
      var result=await apiRequest('POST',{action:'upsert',item:itemPayload,revision:state.revision});
      if(scheduleChanged){
        var saved=result&&Array.isArray(result.items)&&result.items.find(function(it){return it.id===itemPayload.id});
        if(!saved||result.stale||result.writable===false||saved.next_due_date!==itemPayload.next_due_date||saved.remind_time!==remindTime||saved.schedule_type!==scheduleType||saved.snooze_until_date||effectiveTriggerDate(saved)!==itemPayload.next_due_date){
          errEl.textContent='未能确认改期到 '+itemPayload.next_due_date+' '+remindTime+'，请刷新提醒列表核对。';
          renderPage();
          return;
        }
      }
      var wasEdit=!!state.editingId;
      if(!wasEdit)state.filter='all';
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
      await apiRequest('POST',{action:'toggle',id:item.id,enabled:item.enabled===false,revision:state.revision});
      showNotice(item.enabled===false?'已启用提醒':'已暂停提醒');
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      setBanner('切换状态失败：'+(err&&err.message||'网络异常'),'is-error');
    }
  }

  async function deleteReminder(item){
    var ok=await confirmRemoval('「'+item.title+'」及其记录将被永久删除。','删除这条提醒？');
    if(!ok)return;
    try{
      await apiRequest('POST',{action:'delete',id:item.id,revision:state.revision});
      showNotice('已删除提醒');
      renderPage();
      checkDueAndEnforce();
    }catch(err){
      setBanner('删除失败：'+(err&&err.message||'网络异常'),'is-error');
    }
  }

  function dayLabel(date,today){
    var p=parseDateParts(date);
    if(!p)return '日期待定';
    var delta=diffDaysStr(today,date);
    var relative=delta===0?'今天':delta===1?'明天':delta===2?'后天':'周'+'日一二三四五六'[new Date(date+'T00:00:00Z').getUTCDay()];
    return (date.slice(0,4)===today.slice(0,4)?'':p.year+' 年 ')+p.month+' 月 '+p.day+' 日 · '+relative;
  }

  function itemGroup(item){
    return item.completed?'completed':item.enabled===false?'paused':'active';
  }

  function nextReminder(items){
    return items.reduce(function(next,item){
      if(itemGroup(item)!=='active')return next;
      return !next||effectiveTriggerMs(item)<effectiveTriggerMs(next)?item:next;
    },null);
  }

  function renderOutlook(sorted,now,dueCount){
    var next=nextReminder(sorted);
    var time=next?(next.remind_time||DEFAULT_REMIND_TIME):'';
    var loading=!state.loaded&&state.busy&&!sorted.length;
    var title=$('rem-next-name');
    var scene=$('rem-outlook');
    scene.classList.toggle('is-idle',!next);
    $('rem-next-label').textContent=dueCount?dueCount+' 条待处理':next?'下一次提醒':loading?'正在同步':'强制提醒';
    $('rem-stat-next').textContent=time||(loading?'…':sorted.length?'暂无待办':'从这里开始');
    $('rem-next-day').textContent=next?dayLabel(effectiveTriggerDate(next),beijingParts(now).dateStr):'';
    title.textContent=next?next.title:loading?'正在读取提醒清单':sorted.length?'当前没有启用的提醒':'新建提醒，或从模板开始';
    title.title=next?next.title:'';
    setDial(scene,time);
  }

  function renderFilters(sorted){
    var counts={all:sorted.length,active:0,paused:0,completed:0};
    sorted.forEach(function(item){counts[itemGroup(item)]++});
    var filters=$('rem-filters');
    filters.hidden=!sorted.length;
    if(!sorted.length)state.filter='all';
    filters.querySelectorAll('button').forEach(function(btn){
      var key=btn.dataset.filter;
      btn.querySelector('span').textContent=counts[key];
      btn.setAttribute('aria-pressed',key===state.filter?'true':'false');
    });
  }

  function createNode(tag,cls,text){
    var node=document.createElement(tag);
    node.className=cls;
    if(text!=null)node.textContent=text;
    return node;
  }

  function action(label,handler,cls,svg){
    var btn=createNode('button','rem-btn '+(cls||''));
    btn.type='button';
    if(svg){
      btn.innerHTML=svg;
      btn.title=label;
      btn.setAttribute('aria-label',label);
    }else btn.textContent=label;
    btn.addEventListener('click',handler);
    return btn;
  }

  function renderMenstrualPanel(item,now){
    var m=item.menstrual;
    var info=describeMenstrualInsight(item,now);
    var panel=createNode('div','rem-menstrual-panel');
    var active=info.phase==='on_period';
    var phase=active?'经期第 '+info.periodDay+' 天':'周期第 '+info.cycleDay+' 天';
    var estimate=active
      ?(m.predicted_end_date?'预计 '+m.predicted_end_date.slice(5)+' 结束':'预计持续 '+info.predictedPeriodLength+' 天')
      :'预计 '+info.predictedNextStart.slice(5)+' 来潮 (±'+info.spreadDays+' 天)';
    var line=createNode('div','rem-cycle-line');
    line.append(createNode('strong','',phase),createNode('span','',estimate));
    var band=createNode('div','rem-cycle-days');
    band.setAttribute('aria-hidden','true');
    for(var d=1;d<=info.predictedCycleLength;d++){
      band.appendChild(createNode('span',(d<=info.predictedPeriodLength?'is-period ':'')+
        (d===Math.min(info.cycleDay,info.predictedCycleLength)?'is-today':'')));
    }
    var sub='智能周期约 '+info.predictedCycleLength+' 天 · 上次开始 '+m.last_period_start;
    panel.append(line,band,createNode('p','rem-cycle-sub',sub));
    if(info.healthNote)panel.appendChild(createNode('p','rem-menstrual-tip',info.healthNote));
    var actions=createNode('div','rem-cycle-actions');
    actions.append(
      action(active?'记录已结束':'记录已来',function(){openMenstrualLogModal(item,active?'end':'start')},'rem-btn-cycle'),
      action('补录往期',function(){openMenstrualLogModal(item,'backfill')},'rem-btn-text')
    );
    panel.appendChild(actions);
    return panel;
  }

  function renderPage(){
    updateNavBadge();
    if(!$('ck-reminders-app'))return;
    var now=nowMs();
    var today=beijingParts(now).dateStr;
    var due=getDueItems(state.items,now);
    var sorted=sortItemsForDisplay(state.items,now);
    renderOutlook(sorted,now,due.length);
    renderFilters(sorted);
    var refresh=$('rem-refresh-btn');
    refresh.disabled=state.busy;
    refresh.setAttribute('aria-label',state.busy?'同步中':'刷新同步');
    var banner=$('rem-banner');
    banner.hidden=!state.banner&&!state.stale;
    banner.className='rem-banner '+(state.banner?state.bannerKind:'is-warn');
    banner.textContent=state.banner||(state.stale?'暂时无法同步，正在显示本地记录。':'');
    renderPagePresets(sorted);

    var listEl=$('rem-list');
    var opened=new Set(Array.from(listEl.querySelectorAll('details[open]'),function(el){
      return el.closest('.rem-card').dataset.remId+'/'+el.className;
    }));
    listEl.replaceChildren();
    if(!sorted.length){
      if(!state.loaded&&state.busy)return;
      var empty=createNode('div','rem-empty');
      empty.append(
        createNode('h3','','还没有提醒'),
        createNode('p','','到点后打开 CK，输入确认口令就能结束本期。回复其他内容，明天同一时间会再提醒你。'),
        action('新建第一条提醒',function(){openEditorModal(null,null)},'rem-btn-primary')
      );
      listEl.appendChild(empty);
      return;
    }


    sorted.forEach(function(item){
      if(state.filter!=='all'&&state.filter!==itemGroup(item))return;
      var isM=item.schedule_type==='menstrual'&&item.menstrual;
      var status=describeStatus(item,now);
      var card=createNode('article','rem-card is-'+status.kind+(isM?' is-menstrual-card':''));
      card.dataset.remId=item.id;
      var date=effectiveTriggerDate(item);
      var rail=createNode('div','rem-date');
      if(date.slice(0,4)!==today.slice(0,4))rail.appendChild(createNode('small','',date.slice(0,4)));
      rail.append(createNode('strong','',date.slice(5).replace('-','/')),createNode('span','',item.remind_time||DEFAULT_REMIND_TIME));
      var body=createNode('div','rem-card-main');
      card.append(rail,body);
      var heading=createNode('div','rem-row-top');
      heading.append(createNode('h3','rem-card-title',item.title),
        action('编辑',function(){openEditorModal(item)},'rem-icon-btn',REM_ICONS.edit));
      var rule=item.schedule_type==='once'?'单次':isM?(describeSchedule(item).split(' · ')[1]+'提醒'):describeSchedule(item).split(' · ')[0];
      var line=createNode('div','rem-row-line');
      if(status.kind!=='menstrual-active')line.appendChild(createNode('span','rem-status',status.label));
      line.appendChild(createNode('span','rem-frequency',rule));
      body.append(heading,line);
      if(item.note)body.appendChild(createNode('p','rem-card-note',item.note));
      if(isM)body.appendChild(renderMenstrualPanel(item,now));

      var foot=createNode('div','rem-row-foot');
      if(status.kind==='due'){
        foot.appendChild(action('立即处理',function(){openForceModalFor(item,{preview:false,total:due.length})},'rem-btn-primary'));
      }
      var preview=action('演练弹窗',function(){openForceModalFor(item,{preview:true})},'rem-btn-text');
      preview.insertAdjacentHTML('afterbegin',REM_ICONS.preview);
      foot.appendChild(preview);
      var detail=createNode('details','rem-detail');
      var show=createNode('summary','','详情与管理');
      detail.appendChild(show);
      var meta=createNode('dl','rem-meta');
      function field(key,val){
        meta.append(createNode('dt','',key),createNode('dd','',val));
      }
      field('提醒规则',describeSchedule(item));
      field(item.completed?'本期日期':item.enabled===false?'暂停中':'下次提醒',date+' '+(item.remind_time||DEFAULT_REMIND_TIME));
      if(effectiveSnoozeDate(item))field('本期原定',item.next_due_date);
      field('确认口令',activeConfirmPhrase(item));
      if(isM){
        var info=describeMenstrualInsight(item,now);
        field('预计经期',info.predictedPeriodLength+' 天 · 已学习 '+(item.menstrual.valid_cycle_count||0)+' 次');
        field('下次预计',info.predictedNextStart+' (±'+info.spreadDays+' 天)');
      }
      if(item.last_response_at&&item.last_response_text){
        field('上次回复',formatStamp(item.last_response_at)+' · '+item.last_response_text+(item.last_response_matched?'（已确认）':'（已顺延）'));
      }
      detail.appendChild(meta);
      body.append(foot,detail);


      if(isM&&Array.isArray(item.menstrual.records)&&item.menstrual.records.length){
        var recs=item.menstrual.records;
        var mDet=document.createElement('details');
        mDet.className='rem-history-box rem-period-history';
        var mSum=document.createElement('summary');
        mSum.textContent='经期记录（'+recs.length+' 次）与预测说明';
        var ulM=document.createElement('ul');
        ulM.className='rem-history-list';
        recs.slice().reverse().forEach(function(r){
          var li=document.createElement('li');
          li.className='rem-m-rec-row';
          var span=document.createElement('span');
          var parts=['开始 '+r.start_date];
          if(r.end_date)parts.push('结束 '+r.end_date+'（'+r.duration_days+' 天）');
          else parts.push(item.menstrual.current_period_start===r.start_date?'进行中':'未记结束日');
          if(r.cycle_days>0)parts.push('距上次 '+r.cycle_days+' 天');
          span.textContent=parts.join(' · ');
          li.appendChild(span);
          if(recs.length>1){
            var rmBtn=document.createElement('button');
            rmBtn.type='button';
            rmBtn.className='rem-m-rec-del';
            rmBtn.textContent='删除';
            rmBtn.addEventListener('click',function(){deleteMenstrualRecord(item,r.start_date)});
            li.appendChild(rmBtn);
          }
          ulM.appendChild(li);
        });
        var guide=document.createElement('p');
        guide.className='rem-m-guide';
        guide.textContent='预测逻辑：以两次来潮第一天的间隔作为周期（默认 28 天），记录多次后自动按近期权重加权预测，并自动降权偶发异常大推迟；数据仅存于你的私有库，预测仅供参考，不作为避孕或医疗依据。';
        mDet.append(mSum,ulM,guide);
        detail.appendChild(mDet);
      }

      if(Array.isArray(item.history)&&item.history.length){
        var details=document.createElement('details');
        details.className='rem-history-box';
        var summary=document.createElement('summary');
        summary.textContent='回复记录（'+item.history.length+' 条）';
        var ul=document.createElement('ul');
        ul.className='rem-history-list';
        item.history.slice().reverse().forEach(function(h){
          var li=document.createElement('li');
          var tag=document.createElement('span');
          tag.className='rem-history-tag '+(h.matched?'is-ok':'is-defer');
          tag.textContent=h.matched?'已确认':'顺延次日';
          var evTxt=h.event_date?('（实际日期 '+h.event_date+'）'):'';
          var txt=formatStamp(h.at)+' · 回复「'+h.text+'」'+evTxt+(h.next_trigger_date?(' → 下次 '+h.next_trigger_date+' '+(h.next_trigger_time||'')):' → 已结束');
          li.append(tag,document.createTextNode(txt));
          ul.appendChild(li);
        });
        details.append(summary,ul);
        detail.appendChild(details);
      }

      var manage=createNode('div','rem-manage');
      if(!item.completed){
        manage.appendChild(action(item.enabled===false?'恢复启用':'暂停',function(){toggleReminder(item)}));
      }
      manage.appendChild(action('删除',function(){deleteReminder(item)},'rem-btn-danger'));
      detail.appendChild(manage);
      card.querySelectorAll('details').forEach(function(el){el.open=opened.has(item.id+'/'+el.className)});
      listEl.appendChild(card);
    });
    if(!listEl.childElementCount){
      var labels={active:'暂无启用中的提醒',paused:'暂无已暂停的提醒',completed:'暂无已完成的提醒'};
      listEl.appendChild(createNode('p','rem-empty',labels[state.filter]));
    }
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

  function renderPagePresets(sorted){
    var presetsBar=$('rem-page-presets');
    if(!presetsBar)return;
    var hasItems=Array.isArray(sorted)&&sorted.length>0;
    if(!state.loaded&&!hasItems){
      presetsBar.hidden=true;
      presetsBar.replaceChildren();
      return;
    }
    var available=getAvailablePresets(state.items);
    presetsBar.replaceChildren();
    if(!available.length){
      presetsBar.hidden=true;
      return;
    }
    presetsBar.hidden=false;
    var label=document.createElement('span');
    label.className='rem-presets-label';
    label.textContent='快速添加';
    presetsBar.appendChild(label);
    available.forEach(function(preset){
      var btn=document.createElement('button');
      btn.type='button';
      btn.className='rem-preset-chip'+(preset.schedule_type==='menstrual'?' is-menstrual':'');
      btn.dataset.presetKey=preset.key||'';
      btn.innerHTML=(preset.schedule_type==='menstrual'?REM_ICONS.moonPetal:REM_ICONS.add);
      var txt=document.createElement('span');
      txt.textContent=preset.label;
      btn.appendChild(txt);
      btn.addEventListener('click',function(){openEditorModal(null,preset)});
      presetsBar.appendChild(btn);
    });
  }

  function ensurePageScaffold(){
    var section=$('tab-reminders');
    if(!section||$('ck-reminders-app'))return;
    section.innerHTML=
      '<div class="rem-page" id="ck-reminders-app">'+
        '<header class="rem-head">'+
          '<h2 id="reminders-title">强制提醒</h2>'+
          '<button type="button" class="rem-btn rem-icon-btn" id="rem-refresh-btn" aria-label="刷新同步" title="刷新同步">'+REM_ICONS.sync+'</button>'+
          '<button type="button" class="rem-btn rem-btn-primary" id="rem-add-btn">'+REM_ICONS.add+'新建提醒</button>'+
        '</header>'+
        '<div class="rem-banner" id="rem-banner" role="status" hidden></div>'+
        '<div class="rem-layout">'+
          '<div class="rem-landscape" id="rem-outlook">'+landscape('next')+
            '<div class="rem-sky-copy">'+
              '<div class="rem-next-kicker">'+REM_ICONS.bell+'<span id="rem-next-label"></span><small>北京时间</small></div>'+
              '<strong id="rem-stat-next"></strong>'+
              '<div id="rem-next-day"></div>'+
              '<div id="rem-next-name"></div>'+
            '</div>'+
          '</div>'+
          '<div class="rem-agenda">'+
            '<div class="rem-filters" id="rem-filters" role="group" aria-label="筛选提醒" hidden>'+
              '<button type="button" data-filter="all">全部 <span></span></button>'+
              '<button type="button" data-filter="active">启用中 <span></span></button>'+
              '<button type="button" data-filter="paused">已暂停 <span></span></button>'+
              '<button type="button" data-filter="completed">已完成 <span></span></button>'+
            '</div>'+
            '<div class="rem-list" id="rem-list"></div>'+
          '</div>'+
          '<div class="rem-presets" id="rem-page-presets" hidden></div>'+
        '</div>'+
      '</div>';
    $('rem-filters').addEventListener('click',function(e){
      var btn=e.target.closest('button[data-filter]');
      if(btn){state.filter=btn.dataset.filter;renderPage()}
    });
    $('rem-refresh-btn').addEventListener('click',function(){refreshFromServer({silent:false})});
    $('rem-add-btn').addEventListener('click',function(){openEditorModal(null,null)});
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
    }

    refreshFromServer({silent:true});

    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState==='visible'){
        if(nowMs()-state.lastFetchAt>20000)refreshFromServer({silent:true});
        else checkDueAndEnforce();
      }
    });
    root.addEventListener('focus',function(){
      if(nowMs()-state.lastFetchAt>20000)refreshFromServer({silent:true});
      else checkDueAndEnforce();
    });
    root.addEventListener('online',function(){
      refreshFromServer({silent:true});
    });

    clearInterval(state.timerId);
    state.timerId=setInterval(function(){
      if(document.visibilityState==='hidden')return;
      if(nowMs()-state.lastFetchAt>180000)refreshFromServer({silent:true,render:false});
      else checkDueAndEnforce();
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
