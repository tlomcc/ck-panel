(function () {
  'use strict';
  var root, config, windows = [], selected = '', cursor = 0, items = new Map(), tab = 'tasks';
  var timer = 0, loading = false, generation = 0, previousFocus, formDirty = false, busy = false, messageTimer = 0, questionIndex = -1;
  var refreshController = null, windowCache = new Map(), statusTimer = 0, statusController = null, statusPending = null, confirmedAt = new Map(), windowListSignature = '', viewportFrame = 0, pageScroll = 0;
  var engine = localStorage.getItem('ck_task_engine')==='claude'?'claude':'codex', engineCache=new Map(), pendingWrites=0;
  var providerPanel = null, providerSignature = '';
  function engineName(){return engine==='claude'?'Claude Code':'Codex';}
  function engineKey(name){return 'ck_'+engine+'_'+name;}
  function endpointFor(name){return localStorage.getItem('ck_'+name+'_endpoint')||(name==='claude'?'https://123.57.175.84:18443/claude-tasks':'https://tlomcc.cc.cd:18443/codex');}
  var endpoint = endpointFor(engine);
  var access = '', accessReady;
  var draftOwner = '', schedules = [], diaryCursor = '';
  var userJump = null, pendingReopenBottom = false, pendingScrollRestore = null, feedPinnedBottom = false;
  var windowOrderCache = new Map(), noticeDragging = false, noticeClickAfter = 0, raisedMessageId = '';
  var draftAttachments = [], originalImageMode = false, imagePathOnly = false, dragDepth = 0;
  var attBlobCache = new Map(), attBlobPending = new Map();
  var ATT_IMG_MAX_DIM = 2048, ATT_IMG_COMPRESS_BYTES = 1572864, ATT_IMG_JPEG_QUALITY = 0.86;
  function loadAccess(){if(!accessReady)accessReady=CKCodexStorage.load().then(function(value){access=value;}).catch(function(){message('无法读取加密连接密钥，请重新填写。',true);});return accessReady;}
  var labels = {idle:'等待任务',opening:'正在创建',queued:'排队中',starting:'正在启动',running:'正常运行',waiting:'等待你回复',completed:'已完成',interrupted:'已停止',failed:'运行异常',closed:'已关闭'};
  var $ = function (id) { return document.getElementById('cx-'+id); };
  function node(tag, cls, text) { var n=document.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n; }
  function button(text, fn, cls) { var b=node('button','btn btn-sm '+(cls||'btn-outline'),text); b.type='button'; b.onclick=fn; return b; }
  function uid() { return crypto.randomUUID ? crypto.randomUUID() : 'cx-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2); }
  function current() { return windows.find(function(w){return w.id===selected;}); }
  function opened() { return root && !root.hidden; }
  function message(text, bad, source) { clearTimeout(messageTimer);$('message').textContent=text||''; $('message').dataset.source=source||'';$('message').classList.toggle('cx-error',!!bad);if(text&&!bad)messageTimer=setTimeout(function(){$('message').textContent='';},4000); }
  function stamp(ts) { return new Date(ts*1000).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); }
  function draftKey(id) { return engineKey('draft_')+id; }
  function draftAttsKey(id) { return draftKey(id)+'_atts'; }
  function pendingKey(id){return engineKey('pending_')+id;}
  function attachmentConfig(){return config&&config.attachments&&config.attachments.enabled?config.attachments:null;}
  function supportsVisualMode(){var c=attachmentConfig();return engine==='codex'&&!!(c&&c.supports_visual_mode);}
  function formatBytes(n){n=Number(n)||0;if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(n<10240?1:0)+' KB';return (n/1048576).toFixed(1)+' MB';}
  function fileBadgeLabel(name,mime){
    var ext=(String(name||'').match(/\.([A-Za-z0-9]{1,8})$/)||[])[1];ext=ext?ext.toLowerCase():'';
    if(ext==='pdf'||mime==='application/pdf')return 'PDF';
    if(['zip','tar','gz','tgz','7z','rar','bz2','xz'].includes(ext))return 'ZIP';
    if(ext==='log')return 'LOG';
    if(['txt','md','markdown'].includes(ext))return 'TXT';
    if(['json','yaml','yml','toml','xml','ini'].includes(ext))return ext.toUpperCase().slice(0,4);
    if(['js','cjs','mjs','ts','tsx','jsx','py','go','rs','sh','bash','css','html','htm','c','h','cpp','java','sql','rb','php'].includes(ext))return 'CODE';
    if(['doc','docx','rtf','odt'].includes(ext))return 'DOC';
    if(['csv','xls','xlsx'].includes(ext))return ext==='csv'?'CSV':'XLS';
    if(['ppt','pptx'].includes(ext))return 'PPT';
    if(['png','jpg','jpeg','gif','webp','bmp','heic','heif','avif'].includes(ext)||/^image\//.test(String(mime||'')))return 'IMG';
    return ext?ext.toUpperCase().slice(0,4):'FILE';
  }
  function serializeAttMeta(a){return {id:a.id,name:a.name||'',kind:a.kind||'file',mime:a.mime||'',size:Number(a.size)||0,width:Number(a.width)||0,height:Number(a.height)||0,sha256:a.sha256||'',created:Number(a.created)||0};}
  function revokeDraftPreviews(list){(list||[]).forEach(function(a){if(a&&a.localPreview&&a.previewUrl){try{URL.revokeObjectURL(a.previewUrl);}catch(_){}a.previewUrl='';a.localPreview=false;}});}
  function detectImageMime(file){
    return new Promise(function(resolve){
      function parse(buf){
        var b=new Uint8Array(buf||new ArrayBuffer(0)),s=String.fromCharCode.apply(null,b);
        if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return resolve('image/jpeg');
        if(s.slice(0,8)==='\x89PNG\r\n\x1a\n')return resolve('image/png');
        if(/^GIF8[79]a/.test(s))return resolve('image/gif');
        if(s.slice(0,4)==='RIFF'&&s.slice(8,12)==='WEBP')return resolve('image/webp');
        if(s.slice(0,2)==='BM')return resolve('image/bmp');
        if(s.slice(0,4)==='II*\x00'||s.slice(0,4)==='MM\x00*')return resolve('image/tiff');
        if(s.slice(4,8)==='ftyp'){
          if(/avif|avis/.test(s.slice(8)))return resolve('image/avif');
          if(/heic|heix|hevc|hevx|heim|heis|mif1|msf1/.test(s.slice(8)))return resolve('image/heic');
        }
        if(/\.hei[cf]$/i.test(String(file.name||'')))return resolve('image/heic');
        resolve('');
      }
      try{
        var slice=file.slice(0,64);
        if(typeof slice.arrayBuffer==='function'){slice.arrayBuffer().then(parse,function(){resolve('');});return;}
        var reader=new FileReader();reader.onload=function(){parse(reader.result);};reader.onerror=function(){resolve('');};reader.readAsArrayBuffer(slice);
      }catch(_){resolve('');}
    });
  }
  function loadImageFromUrl(url){
    return new Promise(function(resolve,reject){
      var img=new Image();
      img.onload=function(){if(img.naturalWidth&&img.naturalHeight)resolve(img);else reject(Error('empty'));};
      img.onerror=function(){reject(Error('decode'));};
      img.src=url;
    });
  }
  async function decodeImageFile(file,mime){
    var blob=mime&&mime!==file.type?new Blob([file],{type:mime}):file,url='';
    if(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function'){
      try{url=URL.createObjectURL(blob);return await loadImageFromUrl(url);}catch(_){}finally{if(url)URL.revokeObjectURL(url);}
    }
    if(typeof createImageBitmap==='function'){
      try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}catch(_){}
    }
    return null;
  }
  function canvasHasTransparency(ctx,w,h){
    try{
      var data=ctx.getImageData(0,0,w,h).data;
      for(var i=3;i<data.length;i+=4)if(data[i]<255)return true;
    }catch(_){}
    return false;
  }
  function canvasToBlob(canvas,type,quality){
    return new Promise(function(resolve){
      if(typeof canvas.toBlob==='function'){canvas.toBlob(function(b){resolve(b);},type,quality);return;}
      try{
        var dataUrl=canvas.toDataURL(type,quality),parts=dataUrl.split(','),bin=atob(parts[1]||''),arr=new Uint8Array(bin.length);
        for(var i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);resolve(new Blob([arr],{type:type}));
      }catch(_){resolve(null);}
    });
  }
  async function prepareUploadFile(file,keepOriginal){
    var mime=await detectImageMime(file);
    if(!mime)return {file:file,isImage:false,mime:file.type||'application/octet-stream',previewUrl:'',width:0,height:0};
    var rawPreview='';
    try{rawPreview=URL.createObjectURL(file);}catch(_){}
    if(mime==='image/gif'||keepOriginal){
      return {file:file,isImage:true,mime:mime,previewUrl:mime==='image/heic'?'':rawPreview,width:0,height:0};
    }
    var img=await decodeImageFile(file,mime);
    if(!img){
      if(rawPreview){try{URL.revokeObjectURL(rawPreview);}catch(_){}}
      return {file:file,isImage:true,mime:mime,previewUrl:'',width:0,height:0};
    }
    try{
      var w=Math.max(1,Number(img.naturalWidth||img.width||0)||1),h=Math.max(1,Number(img.naturalHeight||img.height||0)||1);
      var needsResize=Math.max(w,h)>ATT_IMG_MAX_DIM,needsShrink=Number(file.size||0)>ATT_IMG_COMPRESS_BYTES;
      if(!needsResize&&!needsShrink){
        return {file:file,isImage:true,mime:mime,previewUrl:rawPreview,width:w,height:h};
      }
      var scale=Math.min(1,ATT_IMG_MAX_DIM/Math.max(w,h)),tw=Math.max(1,Math.round(w*scale)),th=Math.max(1,Math.round(h*scale));
      var canvas=document.createElement('canvas');canvas.width=tw;canvas.height=th;
      var ctx=canvas.getContext('2d');
      if(!ctx)return {file:file,isImage:true,mime:mime,previewUrl:rawPreview,width:w,height:h};
      var outBlob=null,outMime='image/jpeg';
      if(mime==='image/png'){
        ctx.clearRect(0,0,tw,th);ctx.drawImage(img,0,0,tw,th);
        if(canvasHasTransparency(ctx,tw,th)){
          var pngBlob=await canvasToBlob(canvas,'image/png');
          if(pngBlob&&pngBlob.size<=ATT_IMG_COMPRESS_BYTES&&(!needsShrink||pngBlob.size<file.size)){outBlob=pngBlob;outMime='image/png';}
        }
      }
      if(!outBlob){
        ctx.fillStyle='#ffffff';ctx.fillRect(0,0,tw,th);ctx.drawImage(img,0,0,tw,th);
        outBlob=await canvasToBlob(canvas,'image/jpeg',ATT_IMG_JPEG_QUALITY);outMime='image/jpeg';
      }
      if(outBlob&&(needsResize||outBlob.size<file.size)){
        var baseName=String(file.name||'image').replace(/\.[^.]+$/,'');
        var outName=outMime==='image/png'?baseName+'.png':baseName+'.jpg';
        var outFile=new File([outBlob],outName,{type:outMime,lastModified:file.lastModified||Date.now()});
        if(rawPreview){try{URL.revokeObjectURL(rawPreview);}catch(_){}}
        var nextPreview='';try{nextPreview=URL.createObjectURL(outBlob);}catch(_){}
        return {file:outFile,isImage:true,mime:outMime,previewUrl:nextPreview,width:tw,height:th};
      }
      return {file:file,isImage:true,mime:mime,previewUrl:rawPreview,width:w,height:h};
    }finally{
      if(typeof img.close==='function')img.close();else img.src='';
    }
  }
  async function fetchAttachmentBlob(wid,attId,reqEndpoint){
    var ep=reqEndpoint||endpoint;
    var res=await fetch(ep+'/threads/'+encodeURIComponent(wid)+'/attachments/'+encodeURIComponent(attId),{method:'GET',headers:{'Authorization':'Bearer '+access},cache:'no-store'});
    if(!res.ok)throw Error('附件读取失败（HTTP '+res.status+'）');
    return await res.blob();
  }
  function getAttachmentBlobUrl(wid,attId){
    var ep=endpoint,key=ep+'|'+wid+'|'+attId;
    if(attBlobCache.has(key))return Promise.resolve(attBlobCache.get(key));
    if(attBlobPending.has(key))return attBlobPending.get(key);
    var p=fetchAttachmentBlob(wid,attId,ep).then(function(blob){
      var url=URL.createObjectURL(blob);
      attBlobCache.set(key,url);
      while(attBlobCache.size>60){var oldest=attBlobCache.keys().next().value;var oldUrl=attBlobCache.get(oldest);attBlobCache.delete(oldest);try{URL.revokeObjectURL(oldUrl);}catch(_){}}
      return url;
    }).finally(function(){attBlobPending.delete(key);});
    attBlobPending.set(key,p);return p;
  }
  async function downloadAttachment(wid,att,btn){
    if(btn)feedback(btn,'下载中…','busy');
    try{
      var url=await getAttachmentBlobUrl(wid,att.id);
      var a=document.createElement('a');a.href=url;a.download=att.name||('attachment-'+att.id);a.rel='noopener';document.body.append(a);a.click();a.remove();
      if(btn)feedback(btn,'已下载','ok');
    }catch(e){if(btn)feedback(btn,'下载失败','error');message(e.message||'附件下载失败',true);}
  }
  function openImageLightbox(wid,att){
    var dlg=node('dialog','cx-dialog cx-lightbox');dlg.setAttribute('aria-label',att.name||'图片预览');
    var head=node('header','cx-lightbox-head'),info=node('div','cx-lightbox-info'),title=node('strong','',att.name||'图片');
    var metaText=[att.width&&att.height?att.width+'×'+att.height:'',att.size?formatBytes(att.size):''].filter(Boolean).join(' · ');
    info.append(title);if(metaText)info.append(node('small','cx-muted',metaText));
    var actions=node('div','cx-lightbox-actions');
    var dlBtn=button('下载原图',function(){downloadAttachment(wid,att,dlBtn);});
    var closeBtn=button('关闭',function(){dlg.close();});closeBtn.setAttribute('aria-label','关闭图片预览');
    actions.append(dlBtn,closeBtn);head.append(info,actions);
    var stage=node('div','cx-lightbox-stage'),statusEl=node('p','cx-muted','正在加载原图…'),img=node('img','cx-lightbox-img');
    img.alt=att.name||'图片预览';img.hidden=true;stage.append(statusEl,img);
    dlg.append(head,stage);root.append(dlg);
    dlg.addEventListener('close',function(){dlg.remove();},{once:true});
    dismissDialog(dlg);dlg.showModal();closeBtn.focus();
    getAttachmentBlobUrl(wid,att.id).then(function(url){
      if(!dlg.isConnected)return;
      img.onload=function(){statusEl.hidden=true;img.hidden=false;};
      img.onerror=function(){statusEl.textContent='当前浏览器无法直接预览此图片，请点击「下载原图」。';statusEl.hidden=false;img.hidden=true;};
      img.src=url;
    }).catch(function(e){if(dlg.isConnected)statusEl.textContent=e.message||'图片加载失败';});
  }
  function setAttachMenuOpen(open){
    var menu=$('attach-menu'),btn=$('attach-btn');if(!menu||!btn)return;
    if(open&&btn.disabled)open=false;
    menu.hidden=!open;btn.setAttribute('aria-expanded',String(!!open));
    if(open&&$('att-original-menu'))$('att-original-menu').checked=originalImageMode;
  }
  function syncOriginalMode(checked){
    originalImageMode=!!checked;
    if($('att-original'))$('att-original').checked=originalImageMode;
    if($('att-original-menu'))$('att-original-menu').checked=originalImageMode;
    renderDraftAttachments();
  }
  function renderDraftAttachments(){
    var bar=$('attachments'),opts=$('attach-opts');if(!bar||!opts)return;
    var attCfg=attachmentConfig();
    bar.hidden=!draftAttachments.length;
    var hasImage=draftAttachments.some(function(a){return a.kind==='image';});
    var showPathOnly=supportsVisualMode()&&hasImage;
    opts.hidden=!attCfg||(!draftAttachments.length&&!originalImageMode);
    if($('att-original'))$('att-original').checked=originalImageMode;
    if($('att-original-menu'))$('att-original-menu').checked=originalImageMode;
    if($('att-path-only-wrap'))$('att-path-only-wrap').hidden=!showPathOnly;
    if(!showPathOnly){imagePathOnly=false;if($('att-path-only'))$('att-path-only').checked=false;}
    else if($('att-path-only'))$('att-path-only').checked=imagePathOnly;
    bar.replaceChildren();
    draftAttachments.forEach(function(item){
      var chip=node('div','cx-att-chip cx-att-chip-'+item.kind);chip.dataset.localId=item.localId;chip.dataset.status=item.status;
      if(item.kind==='image'){
        var thumb=node('div','cx-att-thumb');
        if(item.previewUrl){
          var img=node('img');img.src=item.previewUrl;img.alt=item.name||'图片';
          img.onerror=function(){thumb.replaceChildren(node('span','cx-att-badge',fileBadgeLabel(item.name,item.mime)));};
          thumb.append(img);
        }else thumb.append(node('span','cx-att-badge',fileBadgeLabel(item.name,item.mime)));
        chip.append(thumb);
      }else{
        chip.append(node('span','cx-att-badge',fileBadgeLabel(item.name,item.mime)));
      }
      var meta=node('div','cx-att-meta');
      var nm=node('span','cx-att-name',item.name||'未命名文件');nm.title=item.name||'';
      var stateText=item.status==='uploading'?'上传中…':item.status==='error'?(item.error||'上传失败'):formatBytes(item.size)+(item.width&&item.height?' · '+item.width+'×'+item.height:'');
      var sub=node('small','cx-att-sub',stateText);sub.title=stateText;
      meta.append(nm,sub);chip.append(meta);
      if(item.status==='uploading'){var spin=node('span','cx-att-spinner');spin.setAttribute('aria-label','上传中');chip.append(spin);}
      if(item.status==='error'&&item.rawFile){var retry=button('重试',function(){retryDraftAttachment(item.localId);},'cx-att-retry');chip.append(retry);}
      var del=node('button','cx-att-remove','×');del.type='button';del.setAttribute('aria-label','移除附件：'+(item.name||''));del.onclick=function(){removeDraftAttachment(item.localId);};
      chip.append(del);bar.append(chip);
    });
  }
  async function uploadDraftItem(wid,reqEngine,reqEndpoint,item){
    var controller=new AbortController();item.abortController=controller;
    var timeout=setTimeout(function(){controller.abort();},90000);
    pendingWrites++;if($('engine'))$('engine').disabled=true;
    try{
      var prep=await prepareUploadFile(item.rawFile,item.keepOriginal);
      if(controller.signal.aborted)return;
      var attCfg=attachmentConfig(),maxBytes=Number(attCfg&&attCfg.max_file_bytes)||26214400;
      if(prep.file.size>maxBytes)throw Error('文件超过上限（'+formatBytes(maxBytes)+'）');
      item.kind=prep.isImage?'image':'file';item.mime=prep.mime;item.size=prep.file.size;item.name=prep.file.name||item.name;
      if(prep.width)item.width=prep.width;if(prep.height)item.height=prep.height;
      if(prep.previewUrl){if(item.localPreview&&item.previewUrl){try{URL.revokeObjectURL(item.previewUrl);}catch(_){}}item.previewUrl=prep.previewUrl;item.localPreview=true;}
      if(selected===wid&&engine===reqEngine&&draftOwner===wid)renderDraftAttachments();
      var fd=new FormData();fd.append('file',prep.file,prep.file.name||'attachment');
      var response=await fetch(reqEndpoint+'/threads/'+encodeURIComponent(wid)+'/attachments',{method:'POST',headers:{'Authorization':'Bearer '+access},body:fd,cache:'no-store',signal:controller.signal});
      var value;try{value=await response.json();}catch(_){throw Error('附件上传响应不完整');}
      if(!response.ok)throw Error((value&&value.error)||'附件上传失败（HTTP '+response.status+'）');
      if(!value||!responseObject(value.attachment)||!value.attachment.id)throw Error('服务器未返回有效附件信息');
      var att=value.attachment;
      item.id=att.id;item.name=att.name||item.name;item.kind=att.kind||item.kind;item.mime=att.mime||item.mime;
      item.size=Number(att.size)||item.size;item.width=Number(att.width)||item.width||0;item.height=Number(att.height)||item.height||0;
      item.sha256=att.sha256||'';item.created=Number(att.created)||0;item.status='ready';item.error='';item.rawFile=null;item.abortController=null;
      if(selected===wid&&engine===reqEngine&&draftOwner===wid){saveDraft();renderDraftAttachments();renderToolbar();}
      else{
        var targetKey='ck_'+reqEngine+'_draft_'+wid+'_atts',saved=[];
        try{saved=JSON.parse(localStorage.getItem(targetKey)||'[]');}catch(_){saved=[];}
        if(!Array.isArray(saved))saved=[];
        if(!saved.some(function(x){return x&&x.id===item.id;}))saved.push(serializeAttMeta(item));
        try{localStorage.setItem(targetKey,JSON.stringify(saved));}catch(_){}
        if(item.localPreview&&item.previewUrl){try{URL.revokeObjectURL(item.previewUrl);}catch(_){}}
      }
    }catch(e){
      item.abortController=null;
      if(controller.signal.aborted)return;
      item.status='error';item.error=(e&&e.message)||'上传失败';
      if(selected===wid&&engine===reqEngine&&draftOwner===wid){renderDraftAttachments();renderToolbar();message('附件「'+item.name+'」上传失败：'+item.error,true);}
    }finally{
      clearTimeout(timeout);pendingWrites--;if($('engine'))$('engine').disabled=!!pendingWrites||busy;
    }
  }
  function retryDraftAttachment(localId){
    var item=draftAttachments.find(function(a){return a.localId===localId;});if(!item||!item.rawFile||!selected)return;
    item.status='uploading';item.error='';renderDraftAttachments();renderToolbar();
    uploadDraftItem(selected,engine,endpoint,item);
  }
  async function removeDraftAttachment(localId){
    var idx=draftAttachments.findIndex(function(a){return a.localId===localId;});if(idx<0)return;
    var item=draftAttachments[idx],wid=selected;
    if(item.abortController)item.abortController.abort();
    draftAttachments.splice(idx,1);
    if(item.localPreview&&item.previewUrl){try{URL.revokeObjectURL(item.previewUrl);}catch(_){}}
    saveDraft();renderDraftAttachments();renderToolbar();
    if(item.status==='ready'&&item.id&&wid){
      try{await request('/threads/'+encodeURIComponent(wid)+'/attachments/'+encodeURIComponent(item.id)+'/delete',{});}
      catch(e){if(e&&e.status!==404)message(e.message,true);}
    }
  }
  async function handleSelectedFiles(fileList){
    var files=Array.from(fileList||[]).filter(Boolean);if(!files.length)return;
    var attCfg=attachmentConfig();
    if(!attCfg){message('当前服务暂未开启附件功能');return;}
    var w=current();
    if(!w){message('请先选择或新建任务窗口',true);return;}
    if(w.status==='closed'){message('窗口已关闭，重新打开后可添加附件',true);return;}
    var maxFiles=Number(attCfg.max_files_per_message)||10,maxBytes=Number(attCfg.max_file_bytes)||26214400;
    var remaining=maxFiles-draftAttachments.length;
    if(remaining<=0){message('单条消息最多添加 '+maxFiles+' 个附件',true);return;}
    if(files.length>remaining){message('单条消息最多添加 '+maxFiles+' 个附件，已跳过超出部分');files=files.slice(0,remaining);}
    var wid=w.id,reqEngine=engine,reqEndpoint=endpoint,keepOrig=originalImageMode;
    files.forEach(function(file){
      if(!Number(file.size||0)){message('不能上传空文件：'+(file.name||'未命名'),true);return;}
      var maybeImg=/^image\//.test(String(file.type||''))||/\.(png|jpe?g|webp|bmp|gif|hei[cf]|avif)$/i.test(String(file.name||''));
      if((!maybeImg||keepOrig)&&file.size>maxBytes){message('「'+(file.name||'文件')+'」超过单文件上限（'+formatBytes(maxBytes)+'）',true);return;}
      var item={localId:uid(),id:'',name:file.name||'未命名文件',kind:maybeImg?'image':'file',mime:file.type||'',size:file.size,width:0,height:0,sha256:'',created:0,status:'uploading',error:'',previewUrl:'',localPreview:false,rawFile:file,keepOriginal:keepOrig,abortController:null};
      draftAttachments.push(item);
      uploadDraftItem(wid,reqEngine,reqEndpoint,item);
    });
    renderDraftAttachments();renderToolbar();
  }
  function loadDraftAttachmentThumbnails(wid){
    draftAttachments.forEach(function(item){
      if(item.kind!=='image'||item.status!=='ready'||!item.id||item.previewUrl)return;
      getAttachmentBlobUrl(wid,item.id).then(function(url){
        if(selected!==wid||draftOwner!==wid)return;
        item.previewUrl=url;item.localPreview=false;
        var chip=$('attachments')&&$('attachments').querySelector('[data-local-id="'+item.localId+'"] .cx-att-thumb');
        if(chip){var img=node('img');img.src=url;img.alt=item.name||'图片';img.onerror=function(){chip.replaceChildren(node('span','cx-att-badge',fileBadgeLabel(item.name,item.mime)));};chip.replaceChildren(img);}
      }).catch(function(){});
    });
  }
  async function switchEngine(name,nextTab){
    if(name===engine){if(nextTab)showTab(nextTab);return;}
    if(busy||pendingWrites||noticeDragging){message('当前操作完成后即可切换引擎。');return;}
    if(providerPanel&&formDirty&&!providerPanel.isLocked()&&!await taskDialog('放弃未保存的供应商修改？','切换引擎后，当前供应商表单会清空。',undefined,'放弃并切换'))return;
    stopProviderPanel();
    saveDraft();rememberWindow();cancelRefresh();cancelStatus();
    localStorage.setItem(engineKey('selected'),selected);
    engineCache.set(engine,{config:config,windows:windows,selected:selected,windowCache:windowCache,confirmedAt:confirmedAt,formDirty:formDirty,profiles:Array.from($('profiles').childNodes)});
    engine=name;endpoint=endpointFor(name);localStorage.setItem('ck_task_engine',name);
    var cached=engineCache.get(name);config=cached?cached.config:null;windows=cached?cached.windows:[];
    windowCache=cached?cached.windowCache:new Map();confirmedAt=cached?cached.confirmedAt:new Map();
    formDirty=!!(cached&&cached.formDirty);windowListSignature='';
    $('profiles').replaceChildren.apply($('profiles'),cached?cached.profiles:[]);
    restoreWindow(cached?cached.selected:localStorage.getItem(engineKey('selected'))||'');
    $('endpoint').value=endpoint;message('');renderWindows();showTab(nextTab||tab);
    if(opened())await refresh(true);
  }
  async function chooseEngine(){
    if(busy||pendingWrites)return;
    var name=await chooseDialog('执行引擎',[
      {value:'codex',label:'Codex · 美国 VPS',active:engine==='codex'},
      {value:'claude',label:'Claude Code · 国内 VPS',active:engine==='claude'}
    ]);
    if(name)await switchEngine(name);
  }
  function saveDraft(){
    if(!selected||draftOwner!==selected)return;
    try{
      localStorage.setItem(draftKey(selected),$('input').value);
      localStorage.setItem(draftKey(selected)+'_time',$('schedule-time').value);
      var readyAtts=draftAttachments.filter(function(a){return a.status==='ready'&&a.id;}).map(serializeAttMeta);
      if(readyAtts.length)localStorage.setItem(draftAttsKey(selected),JSON.stringify(readyAtts));
      else localStorage.removeItem(draftAttsKey(selected));
      $('draft-status').textContent=$('input').value||$('schedule-time').value||readyAtts.length?'草稿已自动保存':'';
    }catch(_){$('draft-status').textContent='草稿保存失败，请保留此页面并复制内容。';}
  }
  function restoreDraft(id){
    setAttachMenuOpen(false);
    revokeDraftPreviews(draftAttachments);draftAttachments=[];imagePathOnly=false;
    draftOwner=id;
    $('input').value=id?localStorage.getItem(draftKey(id))||'':'';
    $('schedule-time').value=id?localStorage.getItem(draftKey(id)+'_time')||'':'';
    if(id){
      var rawAtts=[];try{rawAtts=JSON.parse(localStorage.getItem(draftAttsKey(id))||'[]');}catch(_){rawAtts=[];}
      if(Array.isArray(rawAtts)){
        draftAttachments=rawAtts.filter(function(a){return a&&typeof a.id==='string'&&a.id;}).map(function(a){
          return Object.assign(serializeAttMeta(a),{localId:uid(),status:'ready',error:'',previewUrl:'',localPreview:false,rawFile:null,keepOriginal:false,abortController:null});
        });
      }
    }
    $('draft-status').textContent=$('input').value||$('schedule-time').value||draftAttachments.length?'已恢复草稿':'';
    renderDraftAttachments();
    if(id&&access&&draftAttachments.length)loadDraftAttachmentThumbnails(id);
    resizeInput();
  }
  function removeDraft(id){
    localStorage.removeItem(draftKey(id));localStorage.removeItem(draftKey(id)+'_time');localStorage.removeItem(draftAttsKey(id));
    localStorage.removeItem(pendingKey(id));sessionStorage.removeItem(pendingKey(id));
    if(id===selected){revokeDraftPreviews(draftAttachments);draftAttachments=[];imagePathOnly=false;renderDraftAttachments();}
  }
  function scheduleStamp(ts){return new Date(ts*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});}
  async function cancelSchedule(s){
    if(!selected||busy)return;
    var id=selected;busy=true;renderToolbar();
    try{
      try{await request('/threads/'+id+'/cancel-schedule',{request_id:s.request_id});}
      catch(e){
        // A lost response can still mean the server cancelled it. Only restore after confirmation.
        if(e.status)throw e;
        var snapshot=await request('/threads/'+id);
        if(!(snapshot.schedules||[]).some(function(row){return row.request_id===s.request_id&&row.state==='cancelled';}))throw e;
      }
      cancelRefresh();
      var active=selected===id&&draftOwner===id;
      var draft=active?$('input').value:localStorage.getItem(draftKey(id))||'';
      var sText=s.text||'';
      var restored=draft&&sText&&draft.trim()!==sText?draft+'\n\n'+sText:draft||sText;
      var sAtts=Array.isArray(s.attachments)?s.attachments.filter(function(a){return a&&typeof a.id==='string'&&a.id;}):[];
      // Do not reuse a cancelled schedule's id when its original submit response was lost.
      [localStorage,sessionStorage].forEach(function(storage){
        var key=pendingKey(id),pending;try{pending=JSON.parse(storage.getItem(key)||'null');}catch(_){}
        if(pending&&pending.request_id===s.request_id)storage.removeItem(key);
      });
      if(active){
        $('input').value=restored;
        if(sAtts.length){
          sAtts.forEach(function(a){
            if(!draftAttachments.some(function(x){return x.id===a.id;})){
              draftAttachments.push(Object.assign(serializeAttMeta(a),{localId:uid(),status:'ready',error:'',previewUrl:'',localPreview:false,rawFile:null,keepOriginal:false,abortController:null}));
            }
          });
          renderDraftAttachments();
          if(access)loadDraftAttachmentThumbnails(id);
        }
        saveDraft();resizeInput();
        schedules=schedules.filter(function(row){return row.request_id!==s.request_id;});renderSchedules();
        if(opened()&&tab==='tasks')$('input').focus();
      }else{
        localStorage.setItem(draftKey(id),restored);
        if(sAtts.length){
          var curAtts=[];try{curAtts=JSON.parse(localStorage.getItem(draftAttsKey(id))||'[]');}catch(_){curAtts=[];}
          if(!Array.isArray(curAtts))curAtts=[];
          sAtts.forEach(function(a){if(!curAtts.some(function(x){return x&&x.id===a.id;}))curAtts.push(serializeAttMeta(a));});
          try{localStorage.setItem(draftAttsKey(id),JSON.stringify(curAtts));}catch(_){}
        }
      }
      var cached=windowCache.get(id);if(cached)cached.schedules=cached.schedules.filter(function(row){return row.request_id!==s.request_id;});
      message(draft?'定时任务已取消，内容已追加到原窗口草稿':'定时任务已取消，内容已放回输入框');
      refreshStatus(true);await refresh(false);
    }catch(e){message(e.message,true);}finally{busy=false;renderToolbar();}
  }
  function renderSchedules(){
    var visible=schedules.filter(function(s){return s.state==='scheduled';});
    var list=$('schedules');list.hidden=!visible.length;
    if(!visible.length){list.replaceChildren();delete list.dataset.signature;delete list.dataset.open;return;}
    var now=Date.now()/1000,open=list.dataset.open==='true';
    // Redraw only when a row changes, so the summary key and any opened row stay put between polls.
    var signature=JSON.stringify(visible.map(function(s){var provider=config.profiles.find(function(p){return p.id===s.profile;});return [s,s.scheduled_for<=now,provider?provider.name:''];}));
    if(list.dataset.signature===signature)return;
    list.dataset.signature=signature;
    // One line by default: the list of scheduled tasks opens on demand instead of taking room above the input.
    var heading=node('h4'),toggle=node('button','cx-schedules-summary',visible.length+' 个定时任务 · 北京时间'),rows=node('div','cx-schedules-list');
    toggle.type='button';toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-controls','cx-schedules-list');rows.id='cx-schedules-list';rows.hidden=!open;
    toggle.onclick=function(){
      var next=list.dataset.open!=='true';
      if(next)list.dataset.open='true';else delete list.dataset.open;
      toggle.setAttribute('aria-expanded',String(next));rows.hidden=!next;
    };
    heading.append(toggle);list.replaceChildren(heading,rows);
    visible.forEach(function(s){
      var row=node('details','cx-scheduled'),summary=node('summary');
      var status=s.scheduled_for<=now?'到点，等待窗口空闲':'待执行';
      summary.append(node('span','',scheduleStamp(s.scheduled_for)),node('strong','',status));row.append(summary);
      if(s.text)row.append(node('p','cx-text',s.text));
      if(Array.isArray(s.attachments)&&s.attachments.length){
        var attNames=s.attachments.slice(0,3).map(function(a){return a.name||a.id;}).join('、')+(s.attachments.length>3?' 等':'');
        row.append(node('small','cx-muted cx-scheduled-atts','含 '+s.attachments.length+' 个附件：'+attNames));
      }
      var provider=config.profiles.find(function(p){return p.id===s.profile;});if(provider)row.append(node('small','cx-muted','供应商：'+provider.name+' · 执行时使用该供应商的最新配置'));
      row.append(button('取消定时任务',function(){cancelSchedule(s);}));
      rows.append(row);
    });
  }
  function status(w){return w.status==='failed'?'failed':w.error?'error':w.status;}
  function statusLabel(w){return status(w)==='error'?(w.status==='interrupted'?'执行中断':w.status==='queued'?'出错待重试':'运行出错'):(labels[w.status]||w.status);}
  function seenKey(id){return 'ck_codex_seen_'+encodeURIComponent(endpoint)+'_'+id;}
  function completionVersion(w){return String(w.seq||w.updated||0);}
  function completionSeen(w){try{return localStorage.getItem(seenKey(w.id))===completionVersion(w);}catch(_){return false;}}
  function completedArchive(w){return w.status==='completed'&&!w.error&&!w.scheduled_count&&completionSeen(w);}
  function unnamedWindow(w){var title=String(w.title||'').trim();return !title||/^任务\s*\d+$/.test(title);}
  function bulkCompletedArchive(w){return completedArchive(w)&&(engine!=='codex'||unnamedWindow(w));}
  function archivedWindow(w){return w.status==='closed'||completedArchive(w);}
  function markCurrentWindow(b,w){
    var active=opened()&&tab==='tasks'&&w.id===selected;
    b.classList.toggle('active',active);
    if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    var badge=b.querySelector('.cx-current-window');
    if(active&&!badge){badge=node('b','cx-current-window','当前');b.querySelector('strong').after(badge);}
    if(!active&&badge)badge.remove();
  }
  function markCompletionSeen(snapshot){
    var w=current();
    // A list poll, cached feed, failed read, or background settings page is not a view.
    if(!opened()||document.hidden||tab!=='tasks'||!w||w.id!==snapshot.id||w.status!=='completed'||w.error||snapshot.status!=='completed'||completionVersion(w)!==completionVersion(snapshot))return;
    try{localStorage.setItem(seenKey(w.id),completionVersion(snapshot));}catch(_){}
  }
  async function openTaskNotice(id){
    if(noticeDragging||Date.now()<noticeClickAfter)return;
    if(!opened()){
      // Choose before opening: never acknowledge the previously selected window incidentally.
      restoreWindow(id);localStorage.setItem(engineKey('selected'),id);
      await window.ckOpenCodex('tasks');
    }else await select(id);
  }
  function windowOrderKey(){return engineKey('window_order_')+endpoint;}
  function savedWindowOrder(){
    var key=windowOrderKey();
    if(!windowOrderCache.has(key)){
      var value=[];try{value=JSON.parse(localStorage.getItem(key)||'[]');}catch(_){}
      windowOrderCache.set(key,Array.isArray(value)?Array.from(new Set(value.filter(function(id){return typeof id==='string';}))).slice(0,100):[]);
    }
    return windowOrderCache.get(key);
  }
  function orderedWindows(list){
    var positions=new Map(savedWindowOrder().map(function(id,index){return [id,index];}));
    return list.sort(function(a,b){
      var left=positions.has(a.id)?positions.get(a.id):Number.MAX_SAFE_INTEGER,right=positions.has(b.id)?positions.get(b.id):Number.MAX_SAFE_INTEGER;
      return left-right||(a.created||0)-(b.created||0)||a.id.localeCompare(b.id);
    });
  }
  function saveWindowOrder(){
    var ids=Array.from(new Set(Array.from($('notice-list').children).map(function(row){return row.dataset.windowId;}).filter(Boolean)));
    var known=new Set(windows.map(function(w){return w.id;}));
    var next=ids.concat(savedWindowOrder().filter(function(id){return known.has(id)&&!ids.includes(id);}));
    windowOrderCache.set(windowOrderKey(),next);
    try{localStorage.setItem(windowOrderKey(),JSON.stringify(next));$('sort-status').textContent='窗口顺序已保存';if($('message').dataset.source==='window-order')message('');}
    catch(_){message('本页顺序已调整，浏览器未能保存；刷新后可能恢复原顺序。',true,'window-order');}
  }
  function installWindowSort(){
    var list=$('notice-list');
    list.addEventListener('keydown',function(e){
      if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
      var row=e.target.closest('.cx-task-notice');if(!row||noticeDragging)return;
      e.preventDefault();e.stopPropagation();
      var sibling=e.key==='ArrowUp'?row.previousElementSibling:row.nextElementSibling;
      if(!sibling)return;
      if(e.key==='ArrowUp')list.insertBefore(row,sibling);else list.insertBefore(sibling,row);
      saveWindowOrder();delete list.dataset.signature;renderTaskNotices();row.focus({preventScroll:true});
    });
    if(!window.Sortable)return;
    window.Sortable.create(list,{
      draggable:'.cx-task-notice',dataIdAttr:'data-window-id',
      animation:window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:120,
      delay:180,delayOnTouchOnly:true,touchStartThreshold:4,fallbackTolerance:5,
      ghostClass:'cx-sort-ghost',chosenClass:'cx-sort-chosen',
      onStart:function(){noticeDragging=true;list.classList.add('cx-sorting');},
      onEnd:function(event){
        noticeDragging=false;noticeClickAfter=Date.now()+250;list.classList.remove('cx-sorting');
        if(event.oldIndex!==event.newIndex)saveWindowOrder();
        delete list.dataset.signature;renderTaskNotices();
      }
    });
  }
  function renderTaskNotices(){
    var rail=$('task-notices');if(!rail||noticeDragging)return;
    var inside=opened();
    $('notice-tools').hidden=!inside||!config;$('tab-tasks').hidden=tab==='tasks';
    var active=orderedWindows(windows.filter(function(w){return !archivedWindow(w);}));
    rail.hidden=!inside||!access||!active.length;
    var list=$('notice-list'),signature=JSON.stringify([inside,tab,selected,active.map(function(w){return [w.id,w.title,windowState(w),w.error,w.scheduled_count,completionSeen(w)];})]);
    if(list.dataset.signature===signature)return;
    list.dataset.signature=signature;
    var prior=new Map();
    Array.from(list.children).forEach(function(b){
      // Remove stale copies left by overlapping create/list responses.
      if(prior.has(b.dataset.windowId))b.remove();else prior.set(b.dataset.windowId,b);
    });
    active.forEach(function(w,index){
      var b=prior.get(w.id);prior.delete(w.id);
      if(!b){b=button('',function(){openTaskNotice(w.id);},'cx-task-notice');b.dataset.windowId=w.id;b.append(node('strong'),node('span'));}
      var stale=windowState(w)==='状态待同步',bad=stale||['failed','error'].includes(status(w));
      var label=stale?'连接异常 · 待同步':w.status==='completed'&&!completionSeen(w)?'已完成 · 未查看':statusLabel(w);
      if(w.scheduled_count)label+=' · '+w.scheduled_count+' 个定时任务';
      b.dataset.status=stale?'unknown':status(w);b.dataset.tone=bad?'error':'ok';
      // A two-or-three character word fits the narrow bar; the full label stays in the span for screen readers and tests.
      b.dataset.short=stale?'待同步':{running:'运行',queued:'启动',starting:'启动',opening:'启动',waiting:'待回复',failed:'异常',error:'异常',interrupted:'停止',completed:'完成',idle:'空闲'}[status(w)]||statusLabel(w);
      if(w.scheduled_count)b.dataset.timed='true';else delete b.dataset.timed;
      markCurrentWindow(b,w);
      b.querySelector('strong').textContent=w.title;b.querySelector('span').textContent=label;
      b.title=w.title+' · '+label+(w.error?'：'+w.error:'');b.setAttribute('aria-label',b.title+(b.classList.contains('active')?'，当前窗口':'')+'，点击查看');
      b.setAttribute('aria-description','可拖动排序，也可按 Alt 加上下方向键移动');b.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');
      if(list.children[index]!==b)list.insertBefore(b,list.children[index]||null);
    });
    prior.forEach(function(b){
      if(inside&&document.activeElement===b){$('window-title').tabIndex=-1;$('window-title').focus({preventScroll:true});}
      b.remove();
    });
  }
  function sidebarClose(){closeSidebar();}
  function dismiss(target){
    root.querySelectorAll('details[open]').forEach(function(el){if(!target||!el.contains(target))el.open=false;});
    var live=$('live-progress');if(live&&live.dataset.open==='true'&&(!target||!live.contains(target)))toggleLiveProgress(false);
    if(!target||($('attach-wrap')&&!$('attach-wrap').contains(target)))setAttachMenuOpen(false);
    if(!target||(!$('window-sidebar').contains(target)&&!$('window-toggle').contains(target)))sidebarClose();
  }
  function dismissDialog(dlg){
    var downOutside=false;
    function outside(e){var r=dlg.getBoundingClientRect();return e.target===dlg&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);}
    dlg.addEventListener('pointerdown',function(e){downOutside=outside(e);});
    dlg.addEventListener('pointerup',function(e){if(downOutside&&outside(e))dlg.close();downOutside=false;});
  }
  function feedback(b,text,state){
    if(!b)return;
    var saved=b.feedbackState||(b.feedbackState={button:b,label:b.textContent});b=saved.button;
    clearTimeout(saved.timer);if(!b.dataset.label)b.dataset.label=saved.label;
    b.textContent=text;b.dataset.feedback=state;b.setAttribute('aria-busy',String(state==='busy'));b.disabled=state==='busy';
    if(state!=='busy')saved.timer=setTimeout(function(){var live=saved.button;live.textContent=saved.label;delete live.dataset.feedback;live.removeAttribute('aria-busy');},2200);
  }
  function copyButton(text,label){var b=button('复制',function(){copy(text,b);},'cx-copy');if(label)b.setAttribute('aria-label',label);return b;}
  function chooseDialog(title, choices, opts){
    return new Promise(function(resolve){
      var dlg=node('dialog','cx-dialog cx-picker'),heading=node('h3','',title),list=node('div','cx-picker-list'),answer=null;
      heading.id='cx-picker-title';dlg.setAttribute('aria-labelledby',heading.id);dlg.append(heading);
      if(opts&&opts.message)dlg.append(node('p','',opts.message));
      if(opts&&opts.searchable){
        var search=node('input');search.type='search';search.placeholder='搜索模型或选项';search.setAttribute('aria-label','搜索选项');dlg.append(search);
        search.oninput=function(){var q=search.value.trim().toLowerCase();Array.from(list.children).forEach(function(b){b.hidden=!b.textContent.toLowerCase().includes(q);});};
      }
      choices.forEach(function(c){
        var row=node('div','cx-choice-row'),b=button(c.label,function(){answer=c.value;dlg.close();},'cx-picker-option');b.disabled=!!c.disabled;b.classList.toggle('active',!!c.active);
        if(c.hint)b.append(node('small','',c.hint));row.append(b,copyButton([c.label,c.hint].filter(Boolean).join('\n'),'复制选项：'+c.label));list.append(row);
      });
      if(!choices.length)list.append(node('p','cx-muted','没有可选择的模型，可以直接填写模型名称。'));
      dlg.append(list,button('取消',function(){dlg.close();}));root.append(dlg);
      dlg.addEventListener('close',function(){dlg.remove();resolve(answer);},{once:true});
      dismissDialog(dlg);dlg.showModal();var first=list.querySelector('button.active:not(:disabled)')||list.querySelector('button:not(:disabled)');if(first)first.focus();
    });
  }
  window.ckCodexChooseDialog=chooseDialog;
  function taskDialog(title,text,value,confirmLabel){
    return new Promise(function(resolve){
      var dlg=node('dialog','cx-dialog'),form=node('form'),heading=node('h3','',title),p=node('p','',text),actions=node('div','cx-dialog-actions');
      heading.id='cx-dialog-title';dlg.setAttribute('aria-labelledby',heading.id);form.append(heading,p);
      var input;if(value!==undefined){input=node('input');input.value=value;input.required=true;input.maxLength=100;input.setAttribute('aria-label',title);form.append(input);}
      var cancel=button('取消',function(){dlg.close();}),confirm=node('button','btn btn-blue btn-sm',confirmLabel||(input?'保存':'删除窗口'));confirm.type='submit';
      actions.append(cancel,confirm);form.append(actions);dlg.append(form);root.append(dlg);
      form.onsubmit=function(e){e.preventDefault();if(input&&!input.value.trim())return;dlg.returnValue='confirmed';dlg.close();};
      dlg.addEventListener('close',function(){var answer=dlg.returnValue==='confirmed'?(input?input.value.trim():true):null;dlg.remove();resolve(answer);},{once:true});
      dismissDialog(dlg);dlg.showModal();if(input){input.focus();input.select();}else cancel.focus();
    });
  }
  function validSequence(value){return Number.isSafeInteger(value)&&value>=0;}
  function responseObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value);}
  function validWindow(value){return responseObject(value)&&typeof value.id==='string'&&!!value.id&&validSequence(value.seq);}
  function validResponse(path,body,value){
    if(!responseObject(value))return false;
    var route=path.split('?')[0];
    if(route==='/config'||route.indexOf('/profiles/')===0)return Array.isArray(value.profiles)&&value.profiles.every(function(p){return responseObject(p)&&typeof p.id==='string'&&!!p.id;});
    if(body)return true;
    if(route==='/threads')return Array.isArray(value.windows)&&value.windows.every(validWindow);
    if(/^\/threads\/[^/]+$/.test(route))return validWindow(value.window)&&value.window.id===route.slice('/threads/'.length)&&validSequence(value.cursor)&&value.cursor===value.window.seq&&Array.isArray(value.items)&&value.items.every(function(item){return responseObject(item)&&typeof item.id==='string'&&typeof item.kind==='string'&&responseObject(item.data);})&&(value.schedules===undefined||(Array.isArray(value.schedules)&&value.schedules.every(function(s){return responseObject(s)&&typeof s.request_id==='string';})));
    return true;
  }
  async function request(path, body, signal) {
    var requestEndpoint=endpoint,requestEngine=engine;
    if(body){pendingWrites++;if($('engine'))$('engine').disabled=true;}
    var controller=new AbortController(), timeout=setTimeout(function(){controller.abort();},body?55000:15000);
    function cancel(){controller.abort();}
    if(signal){if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});}
    try {
      var response=await fetch(requestEndpoint+path,{method:body?'POST':'GET',headers:{'Authorization':'Bearer '+access,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:controller.signal});
      var value;
      try{value=await response.json();}
      catch(e){
        // A successful HTTP status does not mean the body arrived. Never commit
        // an empty object after an abort/truncation: it poisons config and cursor.
        if(e.name==='AbortError'||e instanceof TypeError)throw e;
        var invalid=Error(body?'服务器响应不完整。操作可能已执行，请刷新核对；发送编号和草稿已保留。':'服务器响应不完整，已保留现有记录，稍后自动补收。');
        if(!response.ok)invalid.status=response.status;throw invalid;
      }
      if(!response.ok){var error=Error(value&&value.error||'无法连接 Codex 服务');error.status=response.status;throw error;}
      if(!validResponse(path,body,value))throw Error(body?'服务器返回的数据不完整。请刷新核对操作结果，现有记录已保留。':'服务器返回的数据不完整，已保留现有记录，稍后自动补收。');
      return value;
    } catch(e) {
      if(signal&&signal.aborted)throw e;
      if(e.name==='AbortError'&&!body)throw Error('读取暂时超时，已显示的记录会保留，稍后自动补收。');
      if(e.name==='AbortError')throw Error('连接超时。任务可能已在服务器执行，请刷新核对；再次发送会沿用原请求编号。');
      if(e instanceof TypeError)throw Error('暂时无法连接'+(requestEngine==='claude'?'国内':'美国')+' VPS；恢复网络后点击刷新，服务器任务继续运行。');
      throw e;
    } finally { clearTimeout(timeout);if(signal)signal.removeEventListener('abort',cancel);if(body){pendingWrites--;if($('engine'))$('engine').disabled=!!pendingWrites||busy;} }
  }
  function make() {
    if(root)return;
    root=node('div','cx-overlay');root.id='cx-root';root.hidden=true;
    root.innerHTML='<section class="cx-shell" role="dialog" aria-modal="true" aria-labelledby="cx-title">'+
      '<header class="cx-head"><button type="button" id="cx-window-toggle" class="btn btn-outline btn-sm cx-window-toggle" aria-expanded="false" aria-controls="cx-window-sidebar">菜单</button><div id="cx-page-heading" class="cx-brand"><h2 id="cx-title">Codex</h2></div><div id="cx-window-toolbar" class="cx-window-toolbar"><div class="cx-window-heading"><h3 id="cx-window-title">选择或新建任务窗口</h3><p id="cx-window-meta"></p></div></div><details class="cx-window-menu"><summary aria-label="窗口操作">···</summary><div class="cx-window-actions"><button id="cx-refresh" type="button" class="btn btn-outline btn-sm" aria-label="刷新当前页面">刷新</button><button type="button" id="cx-rename" class="btn btn-outline btn-sm">改名</button><button type="button" id="cx-close-window" class="btn btn-outline btn-sm">关闭窗口</button><button type="button" id="cx-delete-window" class="btn btn-outline btn-sm">删除</button><span id="cx-usage" hidden></span></div></details><span id="cx-connection" class="cx-badge">尚未连接</span><button id="cx-exit" type="button" class="btn btn-outline btn-sm">返回<span class="cx-wide"> CK</span></button></header>'+
      '<p id="cx-message" class="cx-message" role="status" aria-live="polite"></p><div id="cx-body" class="cx-body"><button id="cx-sidebar-backdrop" class="cx-sidebar-backdrop" type="button" aria-label="收起 Codex 菜单" tabindex="-1"></button>'+
      '<aside id="cx-window-sidebar" class="cx-sidebar"><div class="cx-sidebar-brand"><span aria-hidden="true">&gt;_</span> Codex<small id="cx-status-sync" class="cx-status-sync" role="status">同步中</small></div><nav class="cx-navigation cx-navigation-top" aria-label="Codex 设置"><button id="cx-tab-api" type="button">API 配置</button><button id="cx-tab-info" type="button">工作资料</button></nav><div id="cx-task-list" class="cx-task-list"><div class="cx-sidebar-head"><h3>已关闭</h3></div><input id="cx-search" class="cx-search" type="search" placeholder="查找窗口" aria-label="查找任务窗口"><div id="cx-windows" class="cx-window-list"></div></div></aside>'+
      '<form id="cx-login" class="cx-login" hidden><h3>连接你的 Codex</h3><p>使用「VPS 管理 → Codex 任务中心 → 查看访问密钥」里的专用密钥。只需在这台设备填写一次。</p><label>服务地址<input id="cx-endpoint" type="url" required autocomplete="off"></label><label>任务中心访问密钥<input id="cx-access" type="password" required autocomplete="off"></label><button class="btn btn-blue" type="submit">连接</button><small>这是任务中心的访问密钥。模型 API 密钥在连接后单独配置。</small></form>'+
      '<div id="cx-tasks" class="cx-workspace" hidden><main class="cx-main">'+
      '<div id="cx-feed-area" class="cx-feed-area"><div id="cx-feed" class="cx-feed" aria-label="Codex 任务记录"><div class="cx-empty"><span aria-hidden="true">&gt;_</span><h3>从一个任务开始</h3><p>新窗口会创建独立会话。执行进展、命令输出和修改结果都会留在这里。</p></div></div><nav id="cx-user-nav" class="cx-user-nav" aria-label="任务记录导航" hidden><button id="cx-feed-top" class="cx-feed-edge" type="button" aria-label="回顶" title="回到任务记录顶部" aria-controls="cx-feed">回顶</button><button id="cx-user-prev" type="button" aria-label="上一条用户消息" title="上一条用户消息" aria-controls="cx-feed">↑</button><span id="cx-user-position" role="status" aria-live="polite">用户</span><button id="cx-user-next" type="button" aria-label="下一条用户消息" title="下一条用户消息" aria-controls="cx-feed">↓</button><button id="cx-feed-bottom" class="cx-feed-edge" type="button" aria-label="回底" title="回到任务记录底部" aria-controls="cx-feed">回底</button></nav></div>'+
      '<section id="cx-schedules" class="cx-schedules" aria-label="定时任务" hidden></section><div id="cx-pending" class="cx-pending" role="region" aria-label="需要你回复的问题" aria-live="polite"></div><section id="cx-live-progress" class="cx-live-progress" role="status" aria-live="polite" aria-atomic="true" hidden></section><form id="cx-compose" class="cx-compose"><div id="cx-attachments" class="cx-attachments" aria-label="待发送附件" hidden></div><div id="cx-attach-opts" class="cx-attach-opts" hidden><label class="cx-attach-toggle" id="cx-att-original-wrap" title="关闭后自动压缩大图；开启后新选图片按原图无损上传"><input type="checkbox" id="cx-att-original"><span>原图</span></label><label class="cx-attach-toggle" id="cx-att-path-only-wrap" title="遇到纯文本中转模型报错时可开启" hidden><input type="checkbox" id="cx-att-path-only"><span>仅传路径</span><small class="cx-att-opt-hint">遇到纯文本中转模型报错时可开启</small></label></div><div class="cx-input-row"><div id="cx-attach-wrap" class="cx-attach-wrap" hidden><button type="button" id="cx-attach-btn" class="cx-attach-btn" aria-label="添加图片或文件" aria-haspopup="menu" aria-expanded="false" aria-controls="cx-attach-menu" title="添加图片或文件">＋</button><div id="cx-attach-menu" class="cx-attach-menu" role="menu" hidden><button type="button" id="cx-attach-pick-image" class="cx-attach-menu-item" role="menuitem">相册选图</button><button type="button" id="cx-attach-camera" class="cx-attach-menu-item" role="menuitem">拍照</button><button type="button" id="cx-attach-pick-file" class="cx-attach-menu-item" role="menuitem">选择文件</button><label class="cx-attach-menu-toggle" title="开启后新选图片跳过压缩，原样上传"><input type="checkbox" id="cx-att-original-menu"><span>原图（跳过压缩）</span></label></div><input type="file" id="cx-file-image" accept="image/*" multiple hidden><input type="file" id="cx-file-camera" accept="image/*" capture="environment" hidden><input type="file" id="cx-file-any" multiple hidden></div><label class="cx-visually-hidden" for="cx-input">任务或补充指令</label><textarea id="cx-input" rows="1" aria-describedby="cx-compose-hint" placeholder="输入任务，或在执行中补充指令…"></textarea></div><div class="cx-compose-bar"><div class="cx-compose-settings"><label><span class="cx-visually-hidden">供应商</span><select id="cx-profile" aria-label="供应商与模型"></select></label><span id="cx-effort" class="cx-effort"></span></div><div class="cx-compose-meta"><details id="cx-schedule-options" class="cx-schedule-options"><summary id="cx-schedule-summary" title="安排一次性定时任务">定时</summary><div class="cx-schedule-bar"><label for="cx-schedule-time">执行时间（北京时间）</label><input id="cx-schedule-time" type="datetime-local" step="60" aria-label="执行时间（北京时间，可不选）"><button id="cx-schedule-clear" type="button" class="btn btn-outline btn-sm" hidden>清除时间</button><small id="cx-draft-status" role="status"></small></div></details></div><div class="cx-compose-actions"><span class="cx-stop-slot"><button type="button" id="cx-stop" class="btn btn-outline btn-sm" hidden>停止任务</button></span><button type="submit" id="cx-send" class="btn btn-blue btn-sm">开始执行</button></div></div><small id="cx-compose-hint">关闭页面不影响执行。不同窗口可以同时执行任务。</small></form></main></div>'+
      '<section id="cx-api" class="cx-api" hidden><div class="cx-section-heading"><div><h3>Codex API 配置</h3><p>每个供应商单独保存，下次任务生效。密钥加密保存，无需设置密码。</p></div><button id="cx-add-profile" type="button" class="btn btn-outline btn-sm">添加供应商</button></div><div id="cx-profiles"></div><p id="cx-api-state" class="cx-muted" role="status"></p></section>'+
      '<section id="cx-info" class="cx-info" hidden><h3>工作资料与维护</h3><div id="cx-info-content"></div><button id="cx-reconnect" type="button" class="btn btn-outline btn-sm">任务中心连接设置</button></section>'+
      '</div></section>';
    document.body.append(root);
    var engineButton=button('',chooseEngine,'cx-engine');engineButton.id='cx-engine';
    root.querySelector('.cx-head').insertBefore(engineButton,$('page-heading'));
    var rail=node('section','cx-task-notices');rail.id='cx-task-notices';rail.setAttribute('aria-label','Codex 任务窗口');
    rail.innerHTML='<div id="cx-notice-tools" class="cx-notice-tools"><button id="cx-tab-tasks" type="button" class="btn btn-sm btn-outline">任务</button><button id="cx-new" type="button" class="btn btn-sm btn-outline" aria-label="新窗口" title="新窗口">＋</button></div><div id="cx-notice-list" class="cx-notice-list"></div><span id="cx-sort-status" class="cx-visually-hidden" role="status"></span>';
    $('body').prepend(rail);
    root.querySelector('.cx-head').insertBefore($('notice-tools'),$('page-heading'));
    $('exit').onclick=close;
    $('message').onclick=function(){message('');}; // A notice that stays, such as a failure, goes away on a tap.
    ['tasks','api','info'].forEach(function(name){$('tab-'+name).onclick=function(){showTab(name);closeSidebar();};});
    $('refresh').onclick=async function(){var b=$('refresh');feedback(b,'刷新中…','busy');var ok=await refresh(true);feedback(b,ok===undefined?'刷新':ok?'已刷新':'刷新失败',ok===false?'error':'ok');if(ok===true)message('已刷新');};
    $('new').onclick=createWindow;
    $('window-toggle').onclick=function(){var open=$('body').classList.toggle('cx-sidebar-open');$('window-toggle').setAttribute('aria-expanded',String(open));};
    $('sidebar-backdrop').onclick=closeSidebar;
    $('search').oninput=renderWindows;
    var deleteAll=button('删除已完成的未命名窗口',function(){deleteArchivedWindows(windows.filter(bulkCompletedArchive),engine==='codex');},'cx-delete-completed');deleteAll.id='cx-delete-completed';$('search').before(deleteAll);
    root.querySelector('.cx-sidebar-head h3').textContent='已收纳窗口';
    $('rename').onclick=function(){renameWindow();};
    $('close-window').onclick=function(){var w=current();if(w)act(w.status==='closed'?'reopen':'close');};
    $('delete-window').onclick=deleteWindow;
    $('stop').onclick=function(){act('stop');};
    $('compose').onsubmit=function(e){e.preventDefault();send();};
    $('input').oninput=function(){saveDraft();resizeInput();};
    $('schedule-time').oninput=function(){saveDraft();renderToolbar();};
    $('schedule-clear').onclick=function(){$('schedule-time').value='';saveDraft();renderToolbar();};
    $('input').onkeydown=function(e){if(!e.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();send();}};
    $('attach-btn').onclick=function(){setAttachMenuOpen($('attach-menu').hidden);};
    $('attach-pick-image').onclick=function(){setAttachMenuOpen(false);$('file-image').click();};
    $('attach-camera').onclick=function(){setAttachMenuOpen(false);$('file-camera').click();};
    $('attach-pick-file').onclick=function(){setAttachMenuOpen(false);$('file-any').click();};
    ['file-image','file-camera','file-any'].forEach(function(id){
      $(id).onchange=function(e){var files=e.target.files;if(files&&files.length)handleSelectedFiles(files);e.target.value='';};
    });
    $('att-original').onchange=function(e){syncOriginalMode(e.target.checked);};
    $('att-original-menu').onchange=function(e){syncOriginalMode(e.target.checked);};
    $('att-path-only').onchange=function(e){imagePathOnly=!!e.target.checked;};
    $('input').addEventListener('paste',function(e){
      var dt=e.clipboardData;if(!dt)return;
      var files=[];
      if(dt.items&&dt.items.length){Array.from(dt.items).forEach(function(it){if(it.kind==='file'){var f=it.getAsFile();if(f)files.push(f);}});}
      else if(dt.files&&dt.files.length){files=Array.from(dt.files);}
      if(!files.length)return;
      var plain='';try{plain=dt.getData('text/plain')||'';}catch(_){}
      if(!plain)e.preventDefault();
      handleSelectedFiles(files);
    });
    $('compose').addEventListener('dragenter',function(e){
      if(!e.dataTransfer||!Array.from(e.dataTransfer.types||[]).includes('Files'))return;
      e.preventDefault();dragDepth++;$('compose').classList.add('cx-dragover');
    });
    $('compose').addEventListener('dragover',function(e){
      if(!e.dataTransfer||!Array.from(e.dataTransfer.types||[]).includes('Files'))return;
      e.preventDefault();e.dataTransfer.dropEffect='copy';$('compose').classList.add('cx-dragover');
    });
    $('compose').addEventListener('dragleave',function(){
      if(dragDepth>0)dragDepth--;
      if(dragDepth<=0){dragDepth=0;$('compose').classList.remove('cx-dragover');}
    });
    $('compose').addEventListener('drop',function(e){
      dragDepth=0;$('compose').classList.remove('cx-dragover');
      if(!e.dataTransfer||!e.dataTransfer.files||!e.dataTransfer.files.length)return;
      e.preventDefault();handleSelectedFiles(e.dataTransfer.files);
    });
    $('profile').onchange=function(){act('profile',{profile:$('profile').value});};
    $('login').onsubmit=async function(e){
      e.preventDefault();var url=$('endpoint').value.trim().replace(/\/+$/,'');
      try{var parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash)throw Error();}catch(_){message('请填写不含密码和查询参数的 HTTPS 服务地址',true);return;}
      endpoint=url;access=$('access').value.trim();
      localStorage.setItem(engineKey('endpoint'),endpoint);
      try{config=await request('/config');await CKCodexStorage.save(access);$('access').value='';showTab(tab);await refresh(true);}catch(error){message(error.message,true);}
    };
    $('reconnect').onclick=function(){$('login').hidden=false;$('info').hidden=true;$('endpoint').value=endpoint;$('access').focus();};
    $('add-profile').onclick=async function(){if(config.shared_providers)await switchEngine('codex','api');if(engine!=='codex'||!config||config.shared_providers)return;if(!providerPanel)renderApi();if(providerPanel)providerPanel.openNew();};
    var notice=button('',jumpToWaiting,'cx-question-notice');notice.id='cx-question-notice';notice.hidden=true;$('message').after(notice);
    var jump=node('div','cx-question-nav');jump.id='cx-question-nav';jump.hidden=true;
    jump.append(node('span'),button('上一处',function(){jumpQuestion(-1);}),button('回到提问',function(){jumpQuestion(0);}),button('下一处',function(){jumpQuestion(1);}));$('feed-area').after(jump);
    $('user-prev').onclick=function(){jumpUserMessage(-1);};
    $('user-next').onclick=function(){jumpUserMessage(1);};
    $('feed-top').onclick=function(){jumpFeedEdge(-1);};
    $('feed-bottom').onclick=function(){jumpFeedEdge(1);};
    $('feed').addEventListener('scroll',function(){if(feedVisible())feedPinnedBottom=!activeUserMessage()&&$('feed').scrollHeight-$('feed').scrollTop-$('feed').clientHeight<=24;renderUserNavigation();},{passive:true});
    ['wheel','touchstart','pointerdown'].forEach(function(evt){$('feed').addEventListener(evt,function(){pendingReopenBottom=false;},{passive:true});});
    if(typeof ResizeObserver==='function')new ResizeObserver(function(){if(feedVisible()&&!activeUserMessage()&&(pendingReopenBottom||feedPinnedBottom))$('feed').scrollTop=$('feed').scrollHeight;renderUserNavigation();}).observe($('feed'));
    installWindowSort();
    $('feed').addEventListener('dblclick',function(e){
      if(e.target.closest('button,a,input,textarea,select,summary,label,[contenteditable]'))return;
      var card=e.target.closest('.cx-item');if(card)toggleMessageLayer(card);
    });
    $('feed').addEventListener('keydown',function(e){
      if(e.altKey&&e.key==='Enter'&&e.target.matches('.cx-item')){e.preventDefault();toggleMessageLayer(e.target);}
    });
    root.addEventListener('pointerdown',function(e){if(!e.target.closest('dialog'))dismiss(e.target);});
    root.addEventListener('click',function(e){if(e.target.closest('.cx-window-actions button'))root.querySelector('.cx-window-menu').open=false;});
    root.addEventListener('keydown',function(e){
      e.stopPropagation(); // CK gateway authentication remains pending behind this independent view.
      if(root.querySelector('dialog[open]'))return;
      if(e.key==='Escape'){e.preventDefault();if(root.querySelector('details[open]')||$('body').classList.contains('cx-sidebar-open')||$('live-progress').dataset.open==='true'||($('attach-menu')&&!$('attach-menu').hidden))dismiss();else close();}
      if(e.key==='Tab'){
        var nodes=Array.from(root.querySelectorAll('button,input,select,textarea,a,summary')).filter(function(n){return !n.disabled&&n.getClientRects().length;});
        if(!nodes.length)return;var first=nodes[0],last=nodes[nodes.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      }
    });
  }
  function closeSidebar(){$('body').classList.remove('cx-sidebar-open');$('window-toggle').setAttribute('aria-expanded','false');}
  function resizeInput(){var input=$('input');input.style.height='auto';input.style.height=Math.min(160,(root.clientHeight||window.innerHeight)*.22,input.scrollHeight)+'px';}
  function cancelRefresh(){generation++;clearTimeout(timer);if(refreshController)refreshController.abort();refreshController=null;loading=false;}
  function feedVisible(){var feed=$('feed');return !!(opened()&&tab==='tasks'&&!$('tasks').hidden&&feed&&feed.clientHeight>0);}
  function isFeedNearBottom(feed){return feed.scrollHeight-feed.scrollTop-feed.clientHeight<100;}
  function scrollFeedToBottom(){var feed=$('feed');if(!feed)return;userJump=null;feedPinnedBottom=true;feed.scrollTop=feed.scrollHeight;renderUserNavigation();}
  function applySavedScroll(saved){
    var feed=$('feed');if(!feed||!saved)return;
    if(saved.atBottom&&!saved.userJump){scrollFeedToBottom();return;}
    userJump=saved.userJump||null;feedPinnedBottom=false;feed.scrollTop=saved.scroll||0;renderUserNavigation();
  }
  function layoutViewport(){
    viewportFrame=0;if(!opened())return;
    var vv=window.visualViewport,feed=$('feed'),atBottom=pendingReopenBottom||(feedVisible()&&!activeUserMessage()&&isFeedNearBottom(feed));
    root.style.setProperty('--cx-viewport-height',Math.max(1,Math.floor(vv?vv.height:window.innerHeight))+'px');
    root.style.setProperty('--cx-viewport-top',Math.max(0,Math.floor(vv?vv.offsetTop:0))+'px');
    resizeInput();if(atBottom&&feedVisible())scrollFeedToBottom();
  }
  function queueViewport(){if(!viewportFrame)viewportFrame=requestAnimationFrame(layoutViewport);}
  function close(){if(providerPanel)providerPanel.clearEntry();saveDraft();dismiss();rememberWindow();pendingReopenBottom=false;pendingScrollRestore=null;cancelRefresh();cancelStatus();root.hidden=true;document.body.classList.remove('cx-open');document.documentElement.classList.remove('cx-open');renderQuestionNotice();if(access&&!document.hidden)statusTimer=setTimeout(function(){refreshStatus(false);},4000);window.scrollTo(0,pageScroll);if(previousFocus&&previousFocus.isConnected)previousFocus.focus({preventScroll:true});}

  function showTab(name){
    var nextTab=['tasks','api','info'].includes(name)?name:'tasks';
    if(providerPanel&&nextTab!=='api')providerPanel.clearEntry();
    var wasTasksVisible=feedVisible();
    if(wasTasksVisible&&nextTab!=='tasks')rememberWindow();
    tab=nextTab;name=tab;root.dataset.page=name;
    $('title').textContent=engineName()+' '+{tasks:'任务',api:'API 配置',info:'工作资料'}[name];
    $('engine').textContent=(engine==='claude'?'CC':'Codex')+' ▾';$('engine').setAttribute('aria-label','执行引擎：'+engineName());$('engine').title=engineName()+' · '+(engine==='claude'?'国内':'美国')+' VPS';
    $('api').querySelector('h3').textContent=engineName()+' API 配置';
    $('api').querySelector('.cx-section-heading p').textContent=engine==='claude'?'与 Codex 共用供应商地址和密钥；这里单独选择 Claude 模型。':'每个供应商单独保存，下次任务生效。密钥加密保存，无需设置密码。';
    $('add-profile').textContent=engine==='claude'?'管理共用供应商':'添加供应商';
    $('login').querySelector('h3').textContent='连接你的 '+engineName();
    $('feed').setAttribute('aria-label',engineName()+' 任务记录');
    root.querySelector('.cx-sidebar-brand').childNodes[1].textContent=' '+(engine==='claude'?'Claude Code':'Codex');
    $('page-heading').hidden=!!config&&name==='tasks';$('window-toolbar').hidden=!config||name!=='tasks';$('task-list').hidden=!config;
    ['rename','close-window','delete-window'].forEach(function(n){$(n).hidden=!config||name!=='tasks';});
    root.querySelector('.cx-window-menu summary').setAttribute('aria-label',config&&name==='tasks'?'窗口操作':'页面操作');
    ['tasks','api','info'].forEach(function(n){$(n).hidden=!config||n!==name;$('tab-'+n).classList.toggle('active',n===name);$('tab-'+n).setAttribute('aria-current',n===name?'page':'false');});
    $('login').hidden=!!config;renderWindows();
    if(!config){$('endpoint').value=endpoint;return;}
    if(!wasTasksVisible&&feedVisible()){
      if(pendingReopenBottom){pendingScrollRestore=null;scrollFeedToBottom();}
      else if(pendingScrollRestore&&pendingScrollRestore.id===selected){var saved=pendingScrollRestore;pendingScrollRestore=null;applySavedScroll(saved);}
      else{var cached=windowCache.get(selected);if(cached)applySavedScroll(cached);}
    }
    if(name==='api'&&!formDirty)renderApi();
    if(name==='info')renderInfo();
  }
  function windowState(w){
    if(Date.now()-(confirmedAt.get(w.id)||0)>5000)return '状态待同步';
    if(engine==='claude'&&w.status==='running'){
      var report=claudeFeedback(w);return report?claudePhase(report.data.state):'任务进行中';
    }
    return statusLabel(w);
  }
  function claudePhase(state){
    return {starting:'正在启动',requesting:'等待模型返回',retrying:'等待供应商重试',responding:'正在接收回复',thinking:'正在处理回复',working:'正在执行工具',compacting:'正在整理上下文',waiting_answer:'等待你回复',provider_error:'供应商报错',context_stopped:'正在停止请求'}[state]||'任务进行中';
  }
  function claudeFeedback(w){
    if(engine!=='claude'||!w||w.id!==selected||!w.turn_id)return null;
    return items.get('cc-status:'+w.turn_id)||null;
  }
  function claudeTool(item){return engine==='claude'&&['commandExecution','fileChange','tool'].includes(item.kind);}
  function toolLabel(item){
    var data=item.data||{},input=data.input||{},name=data.name||'';
    function file(value){return String(value||'').split(/[\\/]/).pop().slice(0,120);}
    if(item.kind==='commandExecution')return '执行命令';
    if(item.kind==='fileChange'){
      var paths=(data.changes||[]).map(function(change){return file(change.path);}).filter(Boolean);
      return '修改文件'+(paths.length?'：'+paths.slice(0,2).join('、')+(paths.length>2?' 等 '+paths.length+' 个文件':''):'');
    }
    var label={Read:'读取文件',Grep:'查找代码',Glob:'查找文件',WebSearch:'检索网上资料',WebFetch:'读取网页',AskUserQuestion:'等待你的回答',Task:'执行分配的任务',Agent:'执行分配的任务',TodoWrite:'更新任务清单'}[name]||('执行工具'+(name?'：'+name:''));
    var path=file(input.file_path||input.notebook_path);return label+(path?'：'+path:'');
  }
  function toolState(item){
    var data=item.data||{};
    if(item.kind==='commandExecution'&&data.status==='failed')return commandFailure(data.reason).state;
    return {running:'执行中',inProgress:'执行中',completed:'已完成',failed:'这一步报错'}[data.status]||'收到工具状态';
  }
  function stepReason(output){
    // Keep only the first non-empty line of a failed tool result; the result body itself never enters items.
    var line=(typeof output==='string'?output:'').replace(/<\/?tool_use_error>/g,'').split('\n').map(function(part){return part.trim();}).filter(Boolean)[0]||'';
    return line.slice(0,120);
  }
  function commandReason(output){
    // A failed command is reduced to how it ended: timeout, refused connection or exit code. What it printed never enters items.
    output=typeof output==='string'?output:'';
    var timed=/^(?:Exit code \d+\n)?Command timed out after ([0-9a-z. ]{1,24})(?:\n|$)/.exec(output);
    if(timed)return 'timeout:'+timed[1].trim();
    var ssh=/(?:^|\n)ssh: connect to host \S+ port \d+: ([A-Za-z ]{1,40})(?:\r?\n|$)/.exec(output);
    if(ssh)return 'ssh:'+ssh[1].trim().toLowerCase();
    var code=/^Exit code ([1-9]\d{0,2})(?:\n|$)/.exec(output);
    return code?'exit:'+Number(code[1]):'';
  }
  function commandFailure(reason){
    // Exit codes below 126 are the command's own answer, such as nothing found or files differ; they are kept apart from real faults.
    var parts=String(reason||'').split(':'),value=parts.slice(1).join(':');
    if(parts[0]==='timeout'){
      var time=/^(?:(\d+)h ?)?(?:(\d+)m ?)?(?:(\d+)s)?$/.exec(value)||[];
      var limit=[[time[1],' 小时'],[time[2],' 分钟'],[time[3],' 秒']].filter(function(part){return Number(part[0]);}).map(function(part){return part[0]+part[1];}).join(' ');
      return {state:'超时',why:'超过'+(limit?' '+limit+'的':'')+'等待上限，命令被中止'};
    }
    if(parts[0]==='ssh')return value==='connection refused'?{state:'SSH 被拒',why:'SSH 连接被拒绝，远端命令没有执行'}:{state:'SSH 连不上',why:'SSH 连接没有建立，远端命令没有执行'};
    if(parts[0]==='exit'){
      var code=Number(value),known={1:'常见于没搜到内容或文件不存在，不一定是故障',2:'常见于要看的文件不存在，或命令用法有误',124:'常见于命令自设的限时到了',126:'命令没有执行权限',127:'命令不存在',130:'命令被中断',137:'进程被强制结束',143:'进程被终止',255:'常见于 SSH 连接或远端命令出错'};
      return {state:'退出码 '+code,why:known[code]||(code<126?'命令返回了非零状态，含义由命令自己定义':'进程异常终止'),soft:code<126};
    }
    return {state:'这一步报错',why:'命令输出不在这里显示'};
  }
  function reasonText(reason){
    reason=String(reason||'');
    var known=[
      [/^file does not exist/i,'文件不存在'],
      [/^no files found/i,'没有找到文件'],
      [/^no matches found/i,'没有找到匹配内容'],
      [/^string to replace not found/i,'没有找到要替换的文字'],
      [/^file has not been read yet/i,'需要先读取文件，才能修改'],
      [/^file has been (unexpectedly )?modified/i,'文件在读取后有改动，需要重新读取'],
      [/^file content .*exceeds maximum allowed/i,'文件太大，超出单次读取上限'],
      [/^(the user doesn't want to proceed|claude requested permissions|permission to use .* has been denied)/i,'这一步没有获得执行许可'],
      [/^inputvalidationerror/i,'工具参数不符合要求']
    ];
    for(var i=0;i<known.length;i++)if(known[i][0].test(reason))return known[i][1];
    return reason;
  }
  function elapsedText(seconds){
    seconds=Math.floor(seconds);var hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60);
    return (hours?hours+' 小时 ':'')+(minutes?minutes+' 分 ':'')+(seconds%60)+' 秒';
  }
  function toggleLiveProgress(open){
    var box=$('live-progress');if(!box||box.hidden)return;
    if(open===undefined)open=box.dataset.open!=='true';
    if(open)box.dataset.open='true';else delete box.dataset.open;
    renderLiveProgress();
  }
  function renderLiveProgress(){
    var box=$('live-progress'),w=current();if(!box)return;
    box.hidden=engine!=='claude'||!w||!['queued','starting','running','waiting'].includes(w.status);
    if(box.hidden){box.replaceChildren();delete box.dataset.signature;delete box.dataset.open;delete box.dataset.owner;return;}
    if(box.dataset.owner!==w.id){box.dataset.owner=w.id;delete box.dataset.open;}
    var report=claudeFeedback(w),data=report&&report.data||{},stale=Date.now()-(confirmedAt.get(w.id)||0)>5000;
    var heading=stale?'状态待同步':w.status==='waiting'?'等待你回复':w.status==='queued'?'任务排队中':claudePhase(data.state||w.status);
    var retry=[],state=data.state;
    if(state==='retrying'){
      if(data.http_status)retry.push('HTTP '+data.http_status);
      if(Number.isFinite(data.attempt))retry.push('第 '+data.attempt+(data.max_retries?' / '+data.max_retries:'')+' 次重试');
      if(data.retry_in_seconds>0)retry.push('约 '+data.retry_in_seconds+' 秒后再试');
    }
    var elapsed=Number.isFinite(data.elapsed_seconds)?elapsedText(data.elapsed_seconds):'';
    var tools=report?Array.from(items.values()).filter(function(item){return claudeTool(item)&&item.created>=report.created;}):[];
    var recent=tools.reduce(function(last,item){return !last||Number(item.seq)>Number(last.seq)?item:last;},null);
    var step=recent?toolLabel(recent)+' · '+toolState(recent):'',note=report?report.text.split('\n')[0]:'';
    var open=box.dataset.open==='true';
    var signature=JSON.stringify([heading,retry,elapsed,step,note,stale,w.updated,open]);if(box.dataset.signature===signature)return;
    box.dataset.signature=signature;box.dataset.state=stale?'stale':state||w.status;
    // The bar keeps its nodes between polls: a press or keyboard focus on it survives every status update.
    var head=box.querySelector('.cx-live-progress-head'),more=box.querySelector('.cx-live-progress-more');
    if(!head||!more){
      head=node('button','cx-live-progress-head');head.type='button';head.setAttribute('aria-controls','cx-live-progress-more');head.onclick=function(){toggleLiveProgress();};
      var dot=node('span','cx-live-progress-dot'),arrow=node('span','cx-live-progress-arrow');dot.setAttribute('aria-hidden','true');arrow.setAttribute('aria-hidden','true');
      head.append(dot,node('strong'),node('span','cx-live-progress-detail'),node('time'),arrow);
      more=node('div','cx-live-progress-more');more.id='cx-live-progress-more';box.replaceChildren(head,more);
    }
    head.querySelector('strong').textContent=heading;
    // A retry matters more than the last step, so it takes the one line when both exist.
    head.querySelector('.cx-live-progress-detail').textContent=retry.length?retry.join(' · '):step||note||'尚未收到本轮工具记录';
    var clock=head.querySelector('time');clock.textContent=elapsed;
    if(elapsed)clock.setAttribute('aria-label','本轮已用时 '+elapsed);else clock.removeAttribute('aria-label');
    head.setAttribute('aria-expanded',String(open));more.hidden=!open;
    var rows=[['阶段',heading]];
    if(elapsed)rows.push(['本轮已用时',elapsed,'cx-live-progress-meta']);
    if(w.updated)rows.push(['状态回传',new Date(w.updated*1000).toLocaleTimeString('zh-CN',{hour12:false})]);
    if(retry.length)rows.push(['重试信息',retry.join(' · '),'cx-live-progress-meta']);
    rows.push(['最近工具回传',step||'尚未收到本轮工具记录']);
    if(note)rows.push(['状态说明',note]);
    rows.push(['连接状态',stale?'正在核对连接；以下为上次收到的记录。':'正常']);
    // Each value is a bare text node beside its label, so no second element repeats the phase text of the bar.
    more.replaceChildren.apply(more,rows.map(function(row){var line=node('p','cx-live-progress-row'+(row[2]?' '+row[2]:''));line.append(node('span','',row[0]),document.createTextNode(row[1]));return line;}));
  }
  function renderWindows(){
    renderTaskNotices();
    var query=$('search').value.trim().toLowerCase(),list=$('windows');
    var completed=windows.filter(bulkCompletedArchive);$('delete-completed').textContent=engine==='codex'?'删除已完成的未命名窗口':'删除全部已完成窗口';$('delete-completed').hidden=!completed.length;$('delete-completed').disabled=busy;
    var signature=JSON.stringify([query,selected,tab,busy,windows.map(function(w){return [w.id,w.title,windowState(w),w.status,stamp(w.updated),w.scheduled_count,archivedWindow(w)];})]);
    if(signature===windowListSignature)return;windowListSignature=signature;list.replaceChildren();
    windows.filter(function(w){return archivedWindow(w)&&(!query||w.title.toLowerCase().includes(query));}).forEach(function(w){
      var row=node('div','cx-window-row'),b=node('button','cx-window');b.type='button';b.dataset.windowId=w.id;b.dataset.status=windowState(w)==='状态待同步'?'unknown':status(w);b.title='上次服务器状态：'+(labels[w.status]||w.status);
      b.append(node('strong','',w.title),node('span','',windowState(w)+(w.scheduled_count?' · '+w.scheduled_count+' 个定时任务':'')),node('small','',stamp(w.updated)));
      markCurrentWindow(b,w);b.onclick=function(){select(w.id);};row.append(b);
      if(completedArchive(w)){var remove=button('删除',function(){deleteArchivedWindows([w]);},'cx-delete-archived');remove.disabled=busy;remove.setAttribute('aria-label','删除已完成窗口：'+w.title);row.append(remove);}
      list.append(row);
    });
    if(!list.childElementCount)list.append(node('p','cx-muted',query?'没有匹配的窗口':'已查看的完成窗口和已关闭窗口会收在这里。'));
  }
  function renderToolbar(){
    if(!config)return;
    var w=current(), running=w&&['queued','starting','running','waiting'].includes(w.status);
    renderLiveProgress();
    var timed=!!$('schedule-time').value;
    $('schedule-summary').textContent=timed?'已定时':'定时';$('schedule-options').classList.toggle('cx-has-time',timed);
    $('window-title').textContent=w?w.title:'选择或新建任务窗口';
    $('window-meta').replaceChildren();if(w){var state=node('span','cx-task-status',windowState(w));state.dataset.status=windowState(w)==='状态待同步'?'unknown':status(w);$('window-meta').append(document.createTextNode(engineName()+' · '),state);}else $('window-meta').textContent=engineName()+' · '+(engine==='claude'?'国内':'美国')+' VPS';
    $('engine').disabled=busy||!!pendingWrites;
    ['rename','close-window','delete-window'].forEach(function(n){$(n).disabled=!w||busy;});
    $('close-window').textContent=w&&w.status==='closed'?'重新打开':'关闭窗口';
    $('stop').hidden=!running;$('stop').disabled=busy;
    var attCfg=attachmentConfig(),isUploading=draftAttachments.some(function(a){return a.status==='uploading';});
    $('input').disabled=!w||w.status==='closed';
    if($('attach-wrap'))$('attach-wrap').hidden=!attCfg;
    if($('attach-btn')){
      $('attach-btn').disabled=!attCfg||!w||w.status==='closed'||busy;
      $('attach-btn').title=!attCfg?'当前服务暂未开启附件功能':!w?'请先选择或新建窗口':w.status==='closed'?'窗口已关闭，重新打开后可添加附件':'添加图片或文件';
      if($('attach-btn').disabled)setAttachMenuOpen(false);
    }
    renderDraftAttachments();
    $('send').disabled=!w||busy||isUploading||(timed?['closed','opening']:['closed','queued','starting','waiting','opening']).includes(w.status);
    $('send').textContent=isUploading?'上传中…':timed?'定时发送':w&&w.status==='running'?'补充指令':'开始执行';
    $('schedule-time').disabled=!w||w.status==='closed';$('schedule-clear').hidden=!timed;
    $('profile').disabled=!w||running||busy;
    var chosen=w?w.profile:config.default_profile;
    if($('profile').dataset.items!==JSON.stringify(config.profiles)){
      $('profile').replaceChildren();config.profiles.forEach(function(p){var opt=node('option','',p.name+' · '+p.model);opt.value=p.id;$('profile').append(opt);});$('profile').dataset.items=JSON.stringify(config.profiles);
    }
    $('profile').value=chosen;
    var profile=config.profiles.find(function(p){return p.id===chosen;});$('effort').textContent=profile?profile.effort:'';
    var usage={};try{usage=JSON.parse(w&&w.usage||'{}');}catch(_){}
    var total=usage.total||{};$('usage').textContent=total.totalTokens?Number(total.totalTokens).toLocaleString()+' tokens':'';$('usage').hidden=!total.totalTokens;
    renderTaskNotices();
    $('compose-hint').dataset.kind=timed?'timed':w&&w.status==='closed'?'closed':running?'running':'idle';
    $('compose-hint').textContent=timed?'按北京时间执行，退出页面仍有效；窗口忙碌时等待空闲。':w&&w.status==='closed'?'窗口已关闭，记录保留。点击「重新打开」继续。':w&&w.status==='queued'?'任务已提交，正在启动。':w&&w.status==='running'?'正在服务器执行。可以补充指令，或选择时间安排下一任务。':'不选时间即刻执行。Ctrl / ⌘ + Enter 发送；关闭页面不影响执行。';
    if(!timed&&w&&w.status==='running'&&config.steer_mode==='after_response')$('compose-hint').textContent='正在国内 VPS 执行。补充指令将在当前回复结束后，沿用本会话继续处理。';
  }
  async function copy(text,b){
    feedback(b,'复制中…','busy');
    try{await navigator.clipboard.writeText(text);feedback(b,'已复制','ok');message('已复制');}
    catch(_){feedback(b,'复制失败','error');message('复制失败，请选中文字手动复制',true);}
  }
  function applyMessageLayer(el){
    el.classList.toggle('cx-item-raised',el.dataset.itemId===raisedMessageId);
    el.tabIndex=0;el.setAttribute('aria-keyshortcuts','Alt+Enter');
    el.setAttribute('aria-description',el.dataset.itemId===raisedMessageId?'已置于窗口上层，双击或按 Alt 加回车恢复':'双击或按 Alt 加回车置于窗口上层');
  }
  function toggleMessageLayer(el){
    raisedMessageId=raisedMessageId===el.dataset.itemId?'':el.dataset.itemId;
    $('feed').querySelectorAll('.cx-item').forEach(applyMessageLayer);
  }
  function card(item){
    if(['request','resolved'].includes(item.kind)&&item.data.method)return questionCard(item);
    if(claudeTool(item)){
      var progress=node('article','cx-item cx-item-tool-progress'),head=node('header','cx-item-head'),step=item.data||{};progress.dataset.itemId=item.id;progress.dataset.state=step.status||'';
      // One quiet line per step: what it did, then how it went. A general tool explains its failure, a command says how it ended; command and file bodies stay out.
      head.append(node('span','cx-step-state',toolState(item)),node('time','',stamp(item.created)));
      progress.append(node('div','cx-text',toolLabel(item)),head);
      var ended=step.status==='failed'&&item.kind==='commandExecution'?commandFailure(step.reason):null;
      var why=step.status!=='failed'?'':item.kind==='tool'?reasonText(step.reason):ended?ended.why:'命令输出不在这里显示';
      if(ended&&ended.soft)progress.dataset.nonzero='true';
      if(why)progress.append(node('div','cx-step-reason',why));
      return progress;
    }
    var titles={userMessage:'你的任务',agentMessage:item.data.phase==='final_answer'?'完成回复':engineName(),warning:'运行提示',error:'运行出错',resolved:'已处理',diary:'VPS 日记'};
    var el=node('article','cx-item cx-item-'+item.kind),statusNote=String(item.id).indexOf('cc-status:')===0;el.dataset.itemId=item.id;
    if(item.kind==='agentMessage'&&item.data.phase==='final_answer')el.classList.add('cx-item-final');
    if(statusNote)el.classList.add('cx-item-status');
    if(item.kind==='diary'){
      var details=node('details','cx-detail'), summary=node('summary');
      summary.textContent='VPS 日记 · '+(item.data.date||'');
      details.append(summary,copyButton(item.text,'复制日记'),node('div','cx-text',item.text));el.append(details);
    }else{
      var head=node('header','cx-item-head');head.append(node('strong','',titles[item.kind]),node('time','',stamp(item.created)));
      // Only structured attachment records can trigger downloads. Never interpret file paths in prose.
      var replyFiles=engine==='codex'&&item.kind==='agentMessage';
      var msgAtts=(item.kind==='userMessage'||replyFiles)&&item.data&&Array.isArray(item.data.attachments)?item.data.attachments.filter(function(a){return a&&typeof a.id==='string'&&a.id;}):[];
      if(item.text)head.append(copyButton(item.text));
      if(!statusNote)el.append(head); // A status record is a single quiet line, not a titled card.
      if(item.kind==='agentMessage'&&item.text)appendAssistantText(el,item.text);
      else if(item.kind==='userMessage'||(replyFiles&&msgAtts.length)){
        if(item.text)el.append(node('div','cx-text',item.text));
        else if(!msgAtts.length)el.append(node('div','cx-text','正在处理…'));
      }
      else el.append(node('div','cx-text',item.text||'正在处理…'));
      if(msgAtts.length){
        var attWrap=node('div','cx-msg-attachments'),attWid=selected;
        msgAtts.forEach(function(att){
          if(att.kind==='image'){
            var btn=node('button','cx-msg-att-img-card');btn.type='button';btn.setAttribute('aria-label','查看图片：'+(att.name||'图片'));
            var thumb=node('div','cx-msg-att-thumb'),img=node('img');img.alt=att.name||'图片';img.hidden=true;
            var ph=node('span','cx-att-badge','加载中');thumb.append(ph,img);
            var cap=node('div','cx-msg-att-meta'),nm=node('span','cx-att-name',att.name||'图片');nm.title=att.name||'';
            var infoText=[att.width&&att.height?att.width+'×'+att.height:'',att.size?formatBytes(att.size):''].filter(Boolean).join(' · ');
            cap.append(nm);if(infoText)cap.append(node('small','cx-att-sub',infoText));
            btn.append(thumb,cap);btn.onclick=function(){openImageLightbox(attWid,att);};
            attWrap.append(btn);
            getAttachmentBlobUrl(attWid,att.id).then(function(url){
              img.onload=function(){ph.hidden=true;img.hidden=false;};
              img.onerror=function(){ph.textContent=fileBadgeLabel(att.name,att.mime);ph.hidden=false;img.hidden=true;};
              img.hidden=false;
              img.src=url;
            }).catch(function(){ph.textContent=fileBadgeLabel(att.name,att.mime);});
          }else{
            var cardEl=node('div','cx-msg-att-file-card');
            cardEl.append(node('span','cx-att-badge',fileBadgeLabel(att.name,att.mime)));
            var info=node('div','cx-msg-att-file-info'),fn=node('span','cx-att-name',att.name||'附件');fn.title=att.name||'';
            info.append(fn);if(att.size)info.append(node('small','cx-att-sub',formatBytes(att.size)));
            var dl=button('下载',function(){downloadAttachment(attWid,att,dl);},'cx-att-download');dl.setAttribute('aria-label','下载附件：'+(att.name||'附件'));
            cardEl.append(info,dl);attWrap.append(cardEl);
          }
        });
        el.append(attWrap);
      }
    }
    return el;
  }
  function questionText(item){var p=item.data.params||{};return (p.questions||[]).map(function(q){return q.question;}).join('\n')||p.reason||p.command||'请核对这次操作';}
  function questionCard(item){
    var el=node('article','cx-item cx-item-question');el.dataset.itemId=item.id;el.tabIndex=-1;
    var head=node('header','cx-item-head');head.append(node('strong','',engineName()+(item.kind==='request'?' 提问 · 待回复':' 提问 · 已结束')),node('time','',stamp(item.created)),copyButton(questionText(item),'复制提问'));
    el.append(head);var questions=(item.data.params||{}).questions||[];
    if(!questions.length)el.append(node('div','cx-text',questionText(item)));
    questions.forEach(function(q){var group=node('div','cx-question-group');group.append(node('div','cx-text',q.question));(q.options||[]).forEach(function(opt){var row=node('div','cx-choice-row');row.append(node('span','cx-option-text',[opt.label,opt.description].filter(Boolean).join(' · ')),copyButton([opt.label,opt.description].filter(Boolean).join('\n'),'复制历史选项：'+opt.label));group.append(row);});el.append(group);});
    if(item.kind==='request')el.append(button('前往回复',function(){focusQuestion(item.id);},'cx-reply-jump'));
    return el;
  }
  // Replies reuse the chat renderer; without it the text is shown as written.
  function inline(el,text){
    if(typeof chatMdInline==='function')el.innerHTML=chatMdInline(text);else el.textContent=text;
    return el;
  }
  function markdown(text){
    var el=node('div','cx-text');
    if(typeof chatRenderMarkdown!=='function'){el.textContent=text;return el;}
    el.classList.add('cx-md');el.innerHTML=chatRenderMarkdown(text);
    el.querySelectorAll('.cb-copy').forEach(function(b){b.replaceWith(copyButton(b.closest('.cb').querySelector('pre code').textContent,'复制代码'));});
    return el;
  }
  function tableCells(line){
    return line.trim().replace(/\x00/g,'').replace(/\\\|/g,'\x00').replace(/^\|/,'').replace(/\|$/,'').split('|').map(function(c){return c.replace(/\x00/g,'|').trim();});
  }
  function tableAligns(line){
    if(line.indexOf('|')<0)return null;
    var cells=tableCells(line);
    return cells.every(function(c){return /^:?-+:?$/.test(c);})?cells.map(function(c){return c.slice(-1)!==':'?'':c[0]===':'?'center':'right';}):null;
  }
  function tableRow(tag,cells,aligns){
    var tr=node('tr');
    aligns.forEach(function(align,n){var cell=inline(node(tag),cells[n]||'');if(align)cell.style.textAlign=align;tr.append(cell);});
    return tr;
  }
  // Tables are built here to keep alignment and sideways scrolling; the rest goes through markdown().
  function appendText(el,lines){
    var start=0,fence='',afterTable=false;
    function text(end,beforeTable){
      var chunk=lines.slice(start,end);
      // The table carries its own spacing, so blank lines next to it are dropped.
      if(afterTable)while(chunk.length&&!chunk[0].trim())chunk.shift();
      if(beforeTable)while(chunk.length&&!chunk[chunk.length-1].trim())chunk.pop();
      if(chunk.join('').trim())el.append(markdown(chunk.join('\n')));
      afterTable=false;
    }
    for(var i=0;i<lines.length;i++){
      var marker=/^\s{0,3}(`{3,}|~{3,})/.exec(lines[i]);
      if(marker){if(!fence)fence=marker[1][0];else if(marker[1][0]===fence)fence='';continue;}
      if(fence||lines[i].indexOf('|')<0||i+1>=lines.length)continue;
      var aligns=tableAligns(lines[i+1]),header=tableCells(lines[i]);
      if(!aligns||aligns.length!==header.length)continue;
      text(i,true);
      var wrap=node('div','cx-table-wrap cx-md'),table=node('table','cx-table'),head=node('thead'),body=node('tbody'),end=i+2;
      head.append(tableRow('th',header,aligns));
      while(end<lines.length&&lines[end].trim()&&lines[end].indexOf('|')>=0){body.append(tableRow('td',tableCells(lines[end]),aligns));end++;}
      table.append(head,body);wrap.append(table);el.append(wrap);
      start=end;afterTable=true;i=end-1;
    }
    text(lines.length,false);
  }
  function appendAssistantText(el,text){
    var lines=text.split('\n'),start=0,fence='';
    var option=/^\s{0,3}(?:[-*+•]|\d+[.)、]|[A-Da-d][.)、]|[（(]\d+[）)])\s+(.+)$/;
    for(var i=0;i<lines.length;i++){
      var marker=/^\s{0,3}(`{3,}|~{3,})/.exec(lines[i]);
      if(marker){if(!fence)fence=marker[1][0];else if(marker[1][0]===fence)fence='';continue;}
      // Recognize explicit choice questions, leaving ordinary lists, quotes and code untouched.
      if(fence||/^\s*(?:>|[-*+]\s|\d+[.)、]\s)/.test(lines[i])||!/[?？][\s*_”」』"）)]*$/.test(lines[i]))continue;
      var options=[],j=i+1,end=j;
      while(j<lines.length){
        if(!lines[j].trim()){j++;continue;}
        var match=option.exec(lines[j]);
        if(match){options.push(match[1]);end=++j;continue;}
        if(options.length&&/^\s{2,}\S/.test(lines[j])&&!/^\s*(?:>|`{3,}|~{3,})/.test(lines[j])){options[options.length-1]+='\n'+lines[j].trim();end=++j;continue;}
        break;
      }
      if(options.length<2)continue;
      if(i>start)appendText(el,lines.slice(start,i));
      var box=node('section','cx-text-question');box.tabIndex=-1;box.setAttribute('aria-label',engineName()+' 提问');
      box.append(node('strong','cx-text-question-label',engineName()+' 提问'),inline(node('div','cx-text cx-md'),lines[i]));
      options.forEach(function(text){var row=node('div','cx-choice-row');row.append(inline(node('span','cx-option-text cx-md'),text),copyButton(text,'复制选项：'+text));box.append(row);});
      el.append(box);el.classList.add('cx-item-text-question');start=end;i=end-1;
    }
    if(start<lines.length)appendText(el,lines.slice(start));
  }
  function questionItems(){return Array.from($('feed').querySelectorAll('.cx-item-question,.cx-item-text-question')).map(function(el){return items.get(el.dataset.itemId);}).filter(Boolean);}
  function userMessages(){return Array.from($('feed').querySelectorAll('.cx-item-userMessage'));}
  function activeUserMessage(){
    return userJump&&Math.abs($('feed').scrollTop-userJump.scroll)<2?userMessages().find(function(el){return el.dataset.itemId===userJump.id;}):null;
  }
  function userMessageTarget(direction,messages,anchor){
    if(anchor)return messages[messages.indexOf(anchor)+direction];
    var top=$('feed').getBoundingClientRect().top+parseFloat(getComputedStyle($('feed')).paddingTop);
    // A message resting at the start of a feed that cannot scroll sits one top margin below the reading line; it still counts as reached.
    var slack=messages.length?parseFloat(getComputedStyle(messages[0]).marginTop)||0:0;
    return direction<0?messages.slice().reverse().find(function(el){return el.getBoundingClientRect().top<=top+2+slack;}):messages.find(function(el){return el.getBoundingClientRect().top>=top-2;});
  }
  function positionUserMessage(el){
    var feed=$('feed');
    // Set the position immediately so repeated taps advance even when the last message cannot reach the top.
    feed.scrollTop+=el.getBoundingClientRect().top-feed.getBoundingClientRect().top-parseFloat(getComputedStyle(feed).paddingTop);
    userJump={id:el.dataset.itemId,scroll:feed.scrollTop};
  }
  var userNavHeights={};
  function renderUserNavigation(){
    var feed=$('feed'),messages=userMessages(),anchor=activeUserMessage();if(!anchor)userJump=null;
    var nav=$('user-nav'),navKind=messages.length?'full':'edge';
    nav.hidden=!feed.querySelector('.cx-item');
    $('user-prev').hidden=$('user-next').hidden=$('user-position').hidden=!messages.length;
    // Lay the keys out in a row whenever the feed cannot hold the whole column. The column height is measured only
    // while the column is showing, so the row layout (which changes feed padding) is never toggled just to measure.
    if(!nav.hidden&&!nav.classList.contains('cx-user-nav-tight')&&nav.offsetHeight)userNavHeights[navKind]=nav.offsetHeight;
    nav.classList.toggle('cx-user-nav-tight',feed.clientHeight<(userNavHeights[navKind]||(navKind==='full'?212:92))+16);
    $('feed-top').disabled=feed.scrollTop<=1;
    $('feed-bottom').disabled=feed.scrollHeight-feed.scrollTop-feed.clientHeight<=1;
    $('user-prev').disabled=!userMessageTarget(-1,messages,anchor);
    $('user-next').disabled=!userMessageTarget(1,messages,anchor);
    messages.forEach(function(el){el.classList.toggle('cx-user-highlight',el===anchor);});
    var label=anchor?(messages.indexOf(anchor)+1)+' / '+messages.length:'用户';
    if($('user-position').textContent!==label)$('user-position').textContent=label;
    $('user-position').setAttribute('aria-label',anchor?'第 '+(messages.indexOf(anchor)+1)+' 条，共 '+messages.length+' 条用户消息':'共 '+messages.length+' 条用户消息');
  }
  function jumpFeedEdge(direction){
    pendingReopenBottom=false;userJump=null;feedPinnedBottom=direction>=0;
    var feed=$('feed');feed.scrollTop=direction<0?0:feed.scrollHeight;
    renderUserNavigation();
  }
  function jumpUserMessage(direction){
    pendingReopenBottom=false;feedPinnedBottom=false;var messages=userMessages(),target=userMessageTarget(direction,messages,activeUserMessage());
    if(target)positionUserMessage(target);
    renderUserNavigation();
  }
  function focusQuestion(id){var box=Array.from($('pending').children).find(function(n){return n.dataset.itemId===id;});if(box){box.scrollIntoView({block:'nearest'});(box.querySelector('textarea,button')||box).focus({preventScroll:true});}}
  function jumpQuestion(direction){
    pendingReopenBottom=false;var questions=questionItems();if(!questions.length)return;
    if(!direction){questionIndex=questions.findIndex(function(i){return i.kind==='request';});if(questionIndex<0)questionIndex=questions.length-1;}
    else questionIndex=(questionIndex+direction+questions.length)%questions.length;
    var id=questions[questionIndex].id,el=Array.from($('feed').children).find(function(n){return n.dataset.itemId===id;});
    userJump=null;feedPinnedBottom=false;
    if(el){var target=el.querySelector('.cx-text-question')||el;target.scrollIntoView({block:'start'});target.focus({preventScroll:true});target.classList.add('cx-question-highlight');setTimeout(function(){target.classList.remove('cx-question-highlight');},1800);}
    renderUserNavigation();
    $('question-nav').querySelector('span').textContent='提问 '+(questionIndex+1)+' / '+questions.length;
  }
  function renderQuestionNotice(){
    renderTaskNotices();
    var waiting=windows.filter(function(w){return w.status==='waiting';}),count=waiting.length;
    var b=$('question-notice');b.hidden=!count;b.textContent='Codex · '+count+' 个窗口待回复 · 回到提问';
  }
  async function jumpToWaiting(){
    var w=windows.find(function(w){return w.id===selected&&w.status==='waiting';})||windows.find(function(w){return w.status==='waiting';});if(!w)return;
    await openTaskNotice(w.id);
    jumpQuestion(0);var q=questionItems().find(function(i){return i.kind==='request';});if(q)focusQuestion(q.id);
  }
  function setSteps(group,open){
    if(open)group.dataset.open='true';else delete group.dataset.open;
    group.querySelector('.cx-steps-summary').setAttribute('aria-expanded',String(open));
    group.querySelectorAll('.cx-item-tool-progress').forEach(function(row){row.hidden=!open;});
  }
  function stepGroup(feed){
    // Consecutive steps share one container, so a finished run can fold into a single line.
    var last=feed.lastElementChild;if(last&&last.classList.contains('cx-steps'))return last;
    var group=node('section','cx-steps'),summary=node('button','cx-steps-summary');
    summary.type='button';summary.hidden=true;summary.setAttribute('aria-expanded','true');
    summary.onclick=function(){setSteps(group,group.dataset.open!=='true');renderUserNavigation();};
    group.dataset.open='true';group.append(summary);feed.append(group);return group;
  }
  function groupSteps(feed,settle){
    Array.from(feed.querySelectorAll('.cx-steps')).forEach(function(group){
      var rows=group.querySelectorAll('.cx-item-tool-progress'),summary=group.querySelector('.cx-steps-summary');
      if(!rows.length){group.remove();return;}
      // A plain non-zero exit code is counted on its own; only the other failures mark the group as failed.
      var nonzero=group.querySelectorAll('.cx-item-tool-progress[data-nonzero]').length,failed=group.querySelectorAll('.cx-item-tool-progress[data-state=failed]').length-nonzero,mark=failed?String(failed):'',open=group.dataset.open==='true';
      var text='过程记录 · '+rows.length+' 步'+(failed?' · '+failed+' 步报错':'')+(nonzero?' · '+nonzero+' 步退出码非零':'');
      if(summary.textContent!==text)summary.textContent=text;
      if((group.dataset.failed||'')!==mark){if(mark)group.dataset.failed=mark;else delete group.dataset.failed;}
      // A run of four or more steps folds once something follows it, and only while the feed is pinned to its end,
      // so nothing moves under a reader who has scrolled up. After that the reader's own choice stands.
      // The run still in progress always shows every step.
      var foldable=rows.length>=4&&group!==feed.lastElementChild;
      if(!foldable){if(!summary.hidden)summary.hidden=true;open=true;}
      else if(summary.hidden&&settle){summary.hidden=false;open=false;}
      if(open!==(group.dataset.open==='true')||Array.prototype.some.call(rows,function(row){return row.hidden===open;}))setSteps(group,open);
    });
  }
  function renderFeed(changed, reset, forceBottom){
    var feed=$('feed'),nearEnd=forceBottom||isFeedNearBottom(feed),anchor=forceBottom?null:activeUserMessage();
    if(reset){feed.replaceChildren();userJump=null;anchor=null;}
    else if(forceBottom)userJump=null;
    var existing=new Map(Array.from(feed.querySelectorAll('[data-item-id]')).map(function(el){return [el.dataset.itemId,el];}));
    changed.forEach(function(item){
      if(!['userMessage','agentMessage','request','resolved','warning','error','diary'].includes(item.kind)&&!claudeTool(item)){
        items.delete(item.id);var hidden=existing.get(item.id);if(hidden)hidden.remove();return;
      }
      if(claudeTool(item)){
        var data=item.data||{},input=data.input||{};
        item=Object.assign({},item,{text:'',data:{status:data.status,name:data.name,input:{file_path:input.file_path,notebook_path:input.notebook_path},changes:Array.isArray(data.changes)?data.changes.map(function(change){return {path:change.path};}):[],reason:data.status!=='failed'?undefined:item.kind==='tool'?stepReason(data.output):item.kind==='commandExecution'?commandReason(data.aggregatedOutput):undefined}});
      }
      var previous=items.get(item.id);if(item.kind==='resolved'&&!item.data.method&&previous&&previous.data.method)item=Object.assign({},item,{data:previous.data});
      items.set(item.id,item);
      if(item.kind==='resolved'&&!item.data.method)return;
      var old=existing.get(item.id);
      if(old&&previous&&previous.kind===item.kind&&previous.text===item.text&&JSON.stringify(previous.data)===JSON.stringify(item.data))return;
      var el=card(item);applyMessageLayer(el);
      if(old){
        var openedDetail=old.querySelector('details[open]');if(openedDetail&&el.querySelector('details'))el.querySelector('details').open=true;
        var copies=el.querySelectorAll('.cx-copy');old.querySelectorAll('.cx-copy').forEach(function(b,i){if(b.dataset.feedback&&copies[i]){var next=copies[i];next.feedbackState=b.feedbackState;b.feedbackState.button=next;next.textContent=b.textContent;next.dataset.feedback=b.dataset.feedback;next.disabled=b.disabled;next.setAttribute('aria-busy',b.getAttribute('aria-busy'));}});
        var focused=document.activeElement===old;old.replaceWith(el);if(focused)el.focus({preventScroll:true});
      }else if(claudeTool(item))stepGroup(feed).append(el);else feed.append(el);
    });
    groupSteps(feed,reset||forceBottom||nearEnd&&!anchor);
    if(!feed.childElementCount){var empty=node('div','cx-empty');empty.append(node('span','','>_'),node('h3','','窗口已准备好'),node('p','','输入任务后，Codex 会在美国 VPS 上开始执行。'));feed.append(empty);}
    if(changed.length&&feed.querySelector('.cx-empty')&&feed.childElementCount>1)feed.querySelector('.cx-empty').remove();
    renderPending();renderLiveProgress();
    var questions=questionItems();$('question-nav').hidden=!questions.length;
    if(questions.length){questionIndex=Math.min(questionIndex,questions.length-1);$('question-nav').querySelector('span').textContent=questions.length+' 处提问';}
    $('user-nav').hidden=!userMessages().length;
    if(anchor){var target=userMessages().find(function(el){return el.dataset.itemId===anchor.dataset.itemId;});if(target)positionUserMessage(target);}
    else if(nearEnd||reset||forceBottom)feed.scrollTop=feed.scrollHeight;
    renderUserNavigation();
  }
  function renderPending(){
    var pending=$('pending');var live=Array.from(items.values()).filter(function(item){return item.kind==='request';});
    var signature=JSON.stringify(live.map(function(i){return [i.id,i.seq];}));if(pending.dataset.signature===signature)return;
    var drafts=new Map();pending.querySelectorAll('form').forEach(function(form){var values={};form.querySelectorAll('textarea').forEach(function(input){values[input.name]=input.value;});drafts.set(form.dataset.itemId,values);});
    pending.dataset.signature=signature;pending.replaceChildren();
    live.forEach(function(item){
      var event=item.data, box=node('form','cx-question');box.dataset.itemId=item.id;box.setAttribute('role','alert');box.append(node('h4','','需要你回复 · '+engineName()+' 正在等待'));
      if(event.method==='item/tool/requestUserInput'){
        (event.params.questions||[]).forEach(function(q){
          var group=node('div','cx-question-group'),label=node('label','',q.question),input=node('textarea');input.name=q.id;input.rows=2;input.required=true;input.value=(drafts.get(item.id)||{})[q.id]||'';label.append(input);group.append(label);box.append(group);
          (q.options||[]).forEach(function(opt){var row=node('div','cx-choice-row'),choose=button(opt.label,function(){input.value=opt.label;group.querySelectorAll('[aria-pressed]').forEach(function(b){b.setAttribute('aria-pressed','false');});choose.setAttribute('aria-pressed','true');input.focus({preventScroll:true});},'cx-answer-option');choose.setAttribute('aria-pressed','false');if(opt.description)choose.append(node('small','',opt.description));row.append(choose,copyButton([opt.label,opt.description].filter(Boolean).join('\n'),'复制选项：'+opt.label));group.append(row);});
        });
        var submit=node('button','btn btn-blue btn-sm','回复并继续');submit.type='submit';box.append(submit);
        box.onsubmit=function(e){e.preventDefault();var answers={};box.querySelectorAll('textarea').forEach(function(n){answers[n.name]=n.value;});act('answer',{request_id:String(event.id),answers:answers});};
      }else if(['item/commandExecution/requestApproval','item/fileChange/requestApproval'].includes(event.method)){
        box.append(node('p','cx-text',event.params.reason||event.params.command||'请核对这次操作'));
        ['accept','decline','cancel'].forEach(function(d,i){var label=['允许这次操作','不允许','停止任务'][i],row=node('div','cx-choice-row');row.append(button(label,function(){act('answer',{request_id:String(event.id),decision:d});}),copyButton(label,'复制选项：'+label));box.append(row);});
      }else{box.append(node('p','cx-text','收到暂不支持的交互请求：'+event.method+'。可停止任务后调整指令。'),button('停止任务',function(){act('stop');}));}
      pending.append(box);
    });
  }
  function rememberWindow(){
    if(!selected||!cursor)return;
    var feed=$('feed'),prev=windowCache.get(selected),visible=feedVisible();
    var anchor=visible?activeUserMessage():null;
    var scroll=visible?feed.scrollTop:(prev?prev.scroll:0);
    var atBottom=visible?(!anchor&&isFeedNearBottom(feed)):(prev?!!prev.atBottom:true);
    var savedJump=visible?(anchor?userJump:null):(prev?prev.userJump:null);
    windowCache.delete(selected);
    windowCache.set(selected,{cursor:cursor,diaryCursor:diaryCursor,items:items,nodes:Array.from(feed.childNodes),pending:Array.from($('pending').childNodes),signature:$('pending').dataset.signature,questionIndex:questionIndex,scroll:scroll,atBottom:atBottom,userJump:savedJump,schedules:schedules});
    // Keep the most recent windows in this page only; never persist task output.
    while(windowCache.size>8)windowCache.delete(windowCache.keys().next().value);
  }
  function restoreWindow(id){
    raisedMessageId='';
    var cached=windowCache.get(id),feed=$('feed');selected=id;cursor=cached?cached.cursor:0;diaryCursor=cached?cached.diaryCursor||'':'';items=cached?cached.items:new Map();userJump=cached?cached.userJump:null;
    pendingScrollRestore=null;
    feed.replaceChildren();$('pending').replaceChildren();delete $('pending').dataset.signature;
    if(cached){
      cached.nodes.forEach(function(n){feed.append(n);});feed.querySelectorAll('.cx-item').forEach(applyMessageLayer);cached.pending.forEach(function(n){$('pending').append(n);});if(cached.signature)$('pending').dataset.signature=cached.signature;
      if(feedVisible())applySavedScroll(cached);
      else pendingScrollRestore={id:id,scroll:cached.scroll,atBottom:!!cached.atBottom,userJump:cached.userJump||null};
    }
    else if(id){var loadingNote=node('div','cx-empty');loadingNote.append(node('p','','正在读取窗口记录…'));feed.append(loadingNote);}
    restoreDraft(id);schedules=cached?cached.schedules:[];delete $('schedules').dataset.open;delete $('schedules').dataset.signature;renderSchedules();$('schedule-options').open=false;questionIndex=cached?cached.questionIndex:-1;var questions=questionItems();$('question-nav').hidden=!questions.length;if(questions.length)$('question-nav').querySelector('span').textContent=questions.length+' 处提问';
    renderUserNavigation();
  }
  async function select(id){
    pendingReopenBottom=false;pendingScrollRestore=null;
    showTab('tasks');closeSidebar();if(id===selected){refresh(false);return;}
    saveDraft();
    rememberWindow();cancelRefresh();restoreWindow(id);message('');localStorage.setItem(engineKey('selected'),id);
    renderWindows();renderToolbar();await refresh(false);
  }
  function cancelStatus(){clearTimeout(statusTimer);if(statusController)statusController.abort();statusController=null;statusPending=null;}
  function newerWindow(old,next){return old&&Number(old.seq||0)>Number(next.seq||0)?old:Object.assign({},old,next);}
  function refreshStatus(force){
    if(!root||!access)return Promise.resolve();
    if(force)cancelStatus();else if(statusController)return statusPending;
    clearTimeout(statusTimer);var controller=new AbortController();statusController=controller;
    var staleTimer=setTimeout(function(){if(statusController===controller){$('status-sync').textContent='状态待同步';renderWindows();renderToolbar();}},5000);
    statusPending=(async function(){
      try{
        var response=await request('/threads',null,controller.signal);if(statusController!==controller||controller.signal.aborted)return;
        var hadCurrent=!!current(),prior=selected,now=Date.now(),old=new Map(windows.map(function(w){return [w.id,w];}));
        windows=response.windows.map(function(w){confirmedAt.set(w.id,now);return newerWindow(old.get(w.id),w);});renderQuestionNotice();renderTaskNotices();
        if(!opened())return;
        windowCache.forEach(function(_,wid){if(!windows.some(function(w){return w.id===wid;})){windowCache.delete(wid);confirmedAt.delete(wid);}});
        if(selected&&!current()){removeDraft(selected);windowCache.delete(selected);restoreWindow('');}
        else if(!hadCurrent&&selected)restoreWindow(selected);
        if(!selected&&windows.length){restoreWindow(windows[0].id);localStorage.setItem(engineKey('selected'),selected);}
        $('status-sync').textContent='实时状态';$('status-sync').title='最近同步 '+new Date(now).toLocaleTimeString('zh-CN');
        renderWindows();renderToolbar();
        if(hadCurrent&&prior!==selected){cancelRefresh();queueMicrotask(function(){refresh(false);});}
      }catch(e){
        if(statusController!==controller||controller.signal.aborted)return;
        confirmedAt.clear();$('status-sync').textContent='状态待同步';renderWindows();renderToolbar();
        if(e.status===401){config=null;windowCache.clear();showTab(tab);}
      }finally{
        clearTimeout(staleTimer);
        if(statusController===controller){statusController=null;statusPending=null;if(access&&!document.hidden)statusTimer=setTimeout(function(){refreshStatus(false);},opened()?1500:4000);}
      }
    })();return statusPending;
  }
  async function refresh(full){
    if(!opened()||(loading&&!full))return;
    if(full)cancelRefresh();loading=true;clearTimeout(timer);
    var controller=new AbortController();refreshController=controller;var token=generation,id=selected;
    function valid(){return token===generation&&refreshController===controller&&!controller.signal.aborted;}
    async function readWindow(wid){
      var snapshot=await request('/threads/'+wid+'?after='+cursor+'&diary_cursor='+encodeURIComponent(diaryCursor),null,controller.signal);if(!valid()||wid!==selected)return;
      var feed=$('feed'),reset=cursor===0,forceBottom=pendingReopenBottom;
      if(forceBottom)pendingReopenBottom=false;
      var stickBottom=forceBottom||reset||(!activeUserMessage()&&isFeedNearBottom(feed));
      if(forceBottom)userJump=null;
      cursor=snapshot.cursor;diaryCursor=snapshot.diary_cursor||'';confirmedAt.set(wid,Date.now());windows=windows.map(function(w){return w.id===wid?newerWindow(w,snapshot.window):w;});
      renderFeed(snapshot.items,reset,forceBottom);
      markCompletionSeen(snapshot.window);
      var next=snapshot.schedules||[];if(JSON.stringify(schedules)!==JSON.stringify(next)){schedules=next;renderSchedules();}renderToolbar();renderWindows();renderQuestionNotice();
      if(stickBottom&&feedVisible())scrollFeedToBottom();
      $('connection').textContent='已连接';$('connection').dataset.state='ok';
      if($('message').dataset.source==='sync')message('');
    }
    try{
      if(!access){showTab(tab);return;}
      if(!config||full){var nextConfig=await request('/config',null,controller.signal);if(!valid())return;config=nextConfig;if(providerPanel&&providerPanel.isLocked())stopProviderPanel();showTab(tab);}
      var known=!!current();
      // Sidebar status polling has its own request and timer. Neither stream waits for the other.
      if(known){if(full||(!statusController&&!statusTimer))refreshStatus(full);await readWindow(id);}
      else{await refreshStatus(full);if(valid()&&selected)await readWindow(selected);}
      if(!valid())return;
      if(full)message('');return true;
    }catch(e){
      if(!valid())return;
      // Read recovery must not erase an unresolved send/save/action failure.
      if(!$('message').classList.contains('cx-error')||$('message').dataset.source==='sync')message(e.message,true,'sync');
      $('connection').textContent='连接待恢复';$('connection').dataset.state='error';
      if(e.status===401){config=null;windowCache.clear();cancelStatus();showTab(tab);}return false;
    }finally{
      if(refreshController===controller){controller.abort();refreshController=null;loading=false;
        if(opened()&&!document.hidden){var w=current();timer=setTimeout(function(){refresh(false);},w&&['queued','running','starting','waiting'].includes(w.status)?900:4000);}}
    }
  }
  async function createWindow(){
    if(busy)return;busy=true;$('new').disabled=true;message('正在创建 '+engineName()+' 会话…');
    var key=sessionStorage.getItem(engineKey('create'))||uid();sessionStorage.setItem(engineKey('create'),key);
    var next=windows.reduce(function(n,w){var match=/^任务\s*(\d+)$/.exec(w.title);return match?Math.max(n,Number(match[1])):n;},0)+1;
    try{var w=await request('/threads',{request_id:key,title:'任务'+next,auto_title:true,profile:config.default_profile});sessionStorage.removeItem(engineKey('create'));
      // A status poll may already contain this server-created window.
      w=newerWindow(windows.find(function(row){return row.id===w.id;}),w);
      windows=[w].concat(windows.filter(function(row){return row.id!==w.id;}));
      await select(w.id);message('新窗口已创建');}
    catch(e){message(e.message,true);}finally{busy=false;$('new').disabled=false;renderToolbar();}
  }
  async function renameWindow(){var w=current();if(!w)return;var title=await taskDialog('窗口名称','为这个任务取一个便于查找的名称。',w.title);if(title)act('rename',{title:title});}
  async function deleteWindow(){
    var w=current();if(!w)return;
    if(await taskDialog('删除 '+engineName()+' 窗口','删除「'+w.title+'」？当前任务会停止，定时任务会取消，草稿、CK 记录与对应原生会话会一起删除。已修改的项目文件保留。'))act('delete');
  }
  function forgetDeletedWindow(id){
    cancelStatus();windows=windows.filter(function(w){return w.id!==id;});
    localStorage.removeItem(seenKey(id));removeDraft(id);windowCache.delete(id);confirmedAt.delete(id);
    if(localStorage.getItem(engineKey('selected'))===id)localStorage.removeItem(engineKey('selected'));
    if(selected===id){cancelRefresh();restoreWindow('');}
    renderWindows();renderToolbar();
  }
  async function deleteArchivedWindows(targets,onlyUnnamed){
    if(onlyUnnamed)targets=targets.filter(unnamedWindow);
    if(busy||!targets.length)return;
    var snapshots=targets.map(function(w){return {id:w.id,title:w.title,version:completionVersion(w)};});
    var names=snapshots.length===1?'「'+snapshots[0].title+'」':snapshots.length+(onlyUnnamed?' 个已完成的未命名窗口':' 个已收纳的完成窗口');
    if(!await taskDialog(onlyUnnamed?'删除已完成的未命名窗口':'删除已完成窗口','删除'+names+'？草稿、CK 记录与对应原生会话会一起删除，已修改的项目文件保留。'))return;
    if(busy)return;busy=true;renderWindows();renderToolbar();
    var deleted=0,skipped=0,failures=[];
    try{
      for(var snapshot of snapshots){
        try{
          // Recheck each target without opening it or marking other results viewed.
          var latest=await request('/threads'),w=latest.windows.find(function(row){return row.id===snapshot.id;});
          if(!w){forgetDeletedWindow(snapshot.id);skipped++;continue;}
          if(!completedArchive(w)||completionVersion(w)!==snapshot.version||(onlyUnnamed&&!unnamedWindow(w))){skipped++;continue;}
          await request('/threads/'+snapshot.id+'/delete',{});forgetDeletedWindow(snapshot.id);deleted++;
        }catch(e){failures.push(snapshot.title+'：'+e.message);}
      }
      await refreshStatus(true);await refresh(false);
    }finally{
      busy=false;renderWindows();renderToolbar();
      message('已删除 '+deleted+' 个完成窗口'+(skipped?'；'+skipped+' 个状态或名称已变化或已移除，已跳过':'')+(failures.length?'；'+failures.length+' 个未删除：'+failures.join('；'):''),!!failures.length);
    }
  }
  async function act(name,body){
    if(!selected||busy)return;busy=true;renderToolbar();var id=selected;
    try{await request('/threads/'+id+'/'+name,body||{});if(name==='delete')forgetDeletedWindow(id);message({stop:'当前任务已停止，待执行的定时任务保留',close:'窗口已关闭，定时任务已取消，草稿与记录保留',reopen:'窗口已重新打开',delete:'窗口、草稿与原生会话已删除',rename:'名称已更新',profile:'已切换接口',answer:'已回复','cancel-schedule':'定时任务已取消'}[name]||'已完成');cancelRefresh();await refreshStatus(true);await refresh(false);}
    catch(e){message(e.message,true);}finally{busy=false;renderToolbar();}
  }
  async function send(){
    var w=current(),raw=$('input').value,text=raw.trim(),when=$('schedule-time').value;
    var uploading=draftAttachments.filter(function(a){return a.status==='uploading';});
    var failed=draftAttachments.filter(function(a){return a.status==='error';});
    var readyAtts=draftAttachments.filter(function(a){return a.status==='ready'&&a.id;});
    if(uploading.length){message('附件正在上传中，请稍候…');return;}
    if(failed.length){message('有附件上传失败，请先点击重试或移除后再发送',true);return;}
    if(!w||(!text&&!readyAtts.length)||busy)return;
    if(!$('schedule-time').reportValidity())return;
    var attIds=readyAtts.map(function(a){return a.id;}),attSig=JSON.stringify(attIds);
    var hasImage=readyAtts.some(function(a){return a.kind==='image';});
    var imgMode=supportsVisualMode()&&hasImage&&imagePathOnly?'path_only':'auto';
    var mode=when?'schedule':w.status==='running'?'steer':'send',key=pendingKey(w.id),pending,due;
    saveDraft();
    try{pending=JSON.parse(localStorage.getItem(key)||sessionStorage.getItem(key)||'null');}catch(_){}
    var same=pending&&pending.text===text&&(pending.when||'')===when&&JSON.stringify(pending.attachment_ids||[])===attSig&&(pending.image_mode||'auto')===imgMode;
    if(when){
      due=Date.parse(when+':00+08:00')/1000;
      if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)||!Number.isFinite(due)||(!same&&due<=Date.now()/1000)){message('请选择未来的执行时间（北京时间）',true);return;}
      if(!config.scheduling){message('定时服务正在等待空闲启用，请稍后刷新。草稿已保留。',true);return;}
    }
    if(!same)pending={text:text,when:when,mode:mode,request_id:uid(),attachment_ids:attIds,image_mode:imgMode};
    mode=pending.mode;
    try{localStorage.setItem(key,JSON.stringify(pending));}catch(_){message('无法保存发送编号，请恢复浏览器存储后再发送。草稿仍在输入框中。',true);return;}
    var payload={text:text,request_id:pending.request_id,scheduled_for:due};
    if(attIds.length){payload.attachment_ids=attIds;payload.image_mode=imgMode;}
    busy=true;renderToolbar();
    try{await request('/threads/'+w.id+'/'+mode,payload);sessionStorage.removeItem(key);localStorage.removeItem(key);
      if(selected===w.id){
        var curAttSig=JSON.stringify(draftAttachments.filter(function(a){return a.status==='ready'&&a.id;}).map(function(a){return a.id;}));
        if($('input').value===raw&&$('schedule-time').value===when&&curAttSig===attSig){
          $('input').value='';$('schedule-time').value='';
          revokeDraftPreviews(draftAttachments);draftAttachments=[];imagePathOnly=false;
          saveDraft();renderDraftAttachments();resizeInput();
        }
      }else if(localStorage.getItem(draftKey(w.id))===raw&&(localStorage.getItem(draftKey(w.id)+'_time')||'')===when)removeDraft(w.id);
      message(mode==='schedule'?'已安排 '+scheduleStamp(due)+'（北京时间）执行':mode==='steer'?(config.steer_mode==='after_response'?'补充指令已排队，将在当前回复结束后继续处理':'补充指令已发送'):'任务已提交到服务器');cancelRefresh();refreshStatus(true);await refresh(false);}
    catch(e){message(e.message,true);}finally{busy=false;renderToolbar();}
  }
  function field(label,type,value,name){var wrap=node('label','',label), input=node(type==='select'?'select':'input');if(type!=='select')input.type=type;input.name=name;input.value=value||'';input.autocomplete='off';wrap.append(input);return wrap;}
  function updateDirty(){formDirty=Array.from($('profiles').children).some(function(r){return r.dataset.dirty==='true';});}
  function addProfile(p, expanded){
    var shared=!!config.shared_providers;
    var row=node('details','cx-profile-card');row.dataset.id=p.id;row.open=!!expanded;
    var summary=node('summary','cx-profile-summary'),heading=node('div'),title=node('strong','',p.name||'新供应商'),subtitle=node('span','cx-profile-subtitle'),badge=node('span','cx-profile-badge');
    function header(){title.textContent=p.name||'新供应商';subtitle.textContent=(p.model||'尚未配置模型')+' · '+(p.effort||'high');badge.textContent=(p.id===config.default_profile?'默认 · ':'')+(p.has_key?'密钥已保存':'待配置');}
    header();heading.append(title,subtitle);summary.append(heading,badge);row.append(summary);
    var form=node('form','cx-profile-form'),grid=node('div','cx-profile-grid');
    [['供应商名称','text',p.name,'name'],['API 地址','url',p.base_url,'base_url'],['模型','text',p.model,'model'],['API 密钥','password','','api_key']].forEach(function(f){
      var el=field.apply(null,f),input=el.querySelector('input');
      if(shared&&['name','base_url','api_key'].includes(f[3])){input.readOnly=true;if(f[3]==='api_key')el.hidden=true;}
      if(f[3]!=='api_key')input.required=true;
      else {input.placeholder=p.has_key?'已加密保存，留空保留':'填写此供应商的 API 密钥';input.autocomplete='new-password';}
      if(f[3]==='model'){input.autocapitalize='off';input.spellcheck=false;var pick=button('选择模型',function(){pickModel(false);});pick.classList.add('cx-pick-model');el.append(pick);}
      if(f[3]==='base_url')input.placeholder='https://api.example.com/v1';grid.append(el);
    });
    var effort=field('推理强度','select','','effort');
    (config.efforts||['none','minimal','low','medium','high','xhigh','max','ultra']).forEach(function(value){var opt=node('option','',value);opt.value=value;effort.querySelector('select').append(opt);});
    effort.querySelector('select').value=p.effort||'high';grid.append(effort);form.append(grid,node('p','cx-muted','推理强度使用官方名称，实际可用档位由所选模型与供应商决定。'));
    var footer=node('div','cx-profile-footer'),def=node('label','cx-check'),check=node('input');check.type='checkbox';check.checked=p.id===config.default_profile;check.name='make_default';def.append(check,document.createTextNode('新窗口默认使用'));footer.append(def);
    var modelNotice=node('p','cx-profile-state'),state=node('p','cx-profile-state');state.setAttribute('role','status');modelNotice.setAttribute('role','status');
    var modelCache=null,modelLoading=false,saving=false;
    async function pickModel(reload){
      if(modelLoading)return;modelLoading=true;var notice='';modelNotice.textContent='正在读取模型列表…';
      try{
        var base=form.querySelector('[name=base_url]').value.trim().replace(/\/+$/,''),key=form.querySelector('[name=api_key]').value.trim(),input=form.querySelector('[name=model]');
        var signature=base+'|'+key;
        if(!modelCache||reload||modelCache.signature!==signature){
          try{var result=await request('/models',{profile:p.id,base_url:base,api_key:key,model:input.value,refresh:!!reload});modelCache={signature:signature,models:result.models,warning:result.warning||''};}
          catch(error){notice=error.message+' 仍可手动填写模型。';}
        }
        notice=notice||(modelCache&&modelCache.warning)||'';modelNotice.textContent=notice||'模型列表已读取';modelNotice.classList.toggle('cx-error',!!notice);
        var names=Array.from(new Set([input.value].concat(modelCache&&modelCache.signature===signature?modelCache.models:[]).filter(Boolean)));
        var chosen=await chooseDialog('选择模型',names.map(function(m){return {value:m,label:m,active:m===input.value};}),{searchable:true,message:notice});
        if(chosen!==null){input.value=chosen;input.dispatchEvent(new Event('input',{bubbles:true}));}
      }finally{modelLoading=false;}
    }
    var refreshModels=button('刷新模型',async function(){feedback(refreshModels,'读取中…','busy');try{await pickModel(true);feedback(refreshModels,modelCache&&!modelCache.warning?'已刷新':'读取完成',modelCache&&!modelCache.warning?'ok':'error');}catch(_){feedback(refreshModels,'刷新失败','error');}});footer.append(refreshModels);
    var remove=button('删除供应商',async function(){
      if(saving)return;
      if(!config.profiles.some(function(saved){return saved.id===p.id;})){row.remove();updateDirty();return;}
      if(windows.some(function(w){return w.profile===p.id;})){state.textContent='仍有窗口使用此供应商，请先切换这些窗口的供应商。';return;}
      if(!await taskDialog('删除供应商','删除「'+p.name+'」的 API 配置？已存在的任务记录保留。'))return;
      saving=true;save.disabled=true;remove.disabled=true;
      try{config=await request('/profiles/delete',{profile:{id:p.id},expected_revision:p.revision||null});row.remove();updateDirty();renderToolbar();syncDefaults();message('供应商已删除');}
      catch(e){state.textContent=e.message;state.classList.add('cx-error');}
      finally{saving=false;save.disabled=false;remove.disabled=false;}
    });remove.hidden=shared;footer.append(remove);
    var save=node('button','btn btn-blue btn-sm',shared?'保存 Claude 模型':'保存供应商');save.type='submit';footer.append(save);form.append(modelNotice,footer,state);row.append(form);
    form.oninput=function(){row.dataset.dirty='true';formDirty=true;state.textContent='有未保存的修改';state.classList.remove('cx-error');};
    form.onsubmit=async function(e){
      e.preventDefault();if(saving||!form.reportValidity())return;saving=true;save.disabled=true;remove.disabled=true;
      var raw={id:p.id};form.querySelectorAll('input:not([type=checkbox]),select').forEach(function(n){raw[n.name]=n.value;});
      // Freeze just this card; other suppliers keep their unsaved edits.
      var controls=Array.from(form.querySelectorAll('input,select,button'));controls.forEach(function(n){n.disabled=true;});
      try{
        config=await request('/profiles/save',{profile:raw,expected_revision:p.revision||null,make_default:check.checked});
        p=config.profiles.find(function(v){return v.id===p.id;});form.querySelector('[name=api_key]').value='';form.querySelector('[name=api_key]').placeholder='已加密保存，留空保留';modelCache=null;
        row.dataset.dirty='false';updateDirty();header();syncDefaults();renderToolbar();state.textContent='已保存 · 下次任务生效';state.classList.remove('cx-error');
      }catch(error){state.textContent=error.message;state.classList.add('cx-error');}
      finally{saving=false;controls.forEach(function(n){n.disabled=false;});}
    };
    if(!shared)addAnyControls(row,p,form);
    row.syncDefault=function(){if(row.dataset.dirty!=='true')check.checked=p.id===config.default_profile;header();};
    $('profiles').append(row);return row;
  }
  function addAnyControls(row,p,before){
    if(p&&p.id===(config.any_retry_profile||'75c76315-eb66-4fa0-ab6d-f0d2b9ef344e')){
      var retryBox=node('div','cx-any-retry'),retryState=node('p','cx-muted');retryState.setAttribute('role','status');
      var retryHeading=node('strong','','自动重试'),retryActions=node('div','cx-any-actions');
      var limit=node('input');limit.type='number';limit.required=true;limit.min='1';limit.max='1000000';limit.step='1';limit.value=config.any_retry_limit||3;limit.setAttribute('aria-label','最多重试次数');
      var limitLabel=node('label','cx-any-number','最多重试');limitLabel.append(limit,document.createTextNode('次'));
      var modes=[['off','关闭重试'],['unlimited','开启无限重试'],['limited','设置重试次数']],retryButtons=[];
      var retrySaving=false;
      async function saveRetry(mode){
        if(retrySaving)return;
        if(mode==='limited'&&!limit.reportValidity())return;
        retrySaving=true;syncRetry();retryState.textContent='正在保存…';
        try{
          var payload={mode:mode};if(mode==='limited')payload.limit=Number(limit.value);
          config=await request('/profiles/any-retry',payload);
          retryState.textContent=mode==='off'?'已关闭；待重试已取消。':config.any_rate_limit_continuation?(mode==='unlimited'?'高负载不限次数重试':'高负载最多再试 '+config.any_retry_limit+' 次')+'；执行中限流不限次数继续。':mode==='unlimited'?'已开启无限重试。':'已设置：首次失败后，最多再试 '+config.any_retry_limit+' 次。';
        }catch(error){retryState.textContent=error.message;}
        finally{retrySaving=false;syncRetry();}
      }
      modes.forEach(function(pair){var b=button(pair[1],function(){saveRetry(pair[0]);});b.dataset.mode=pair[0];retryButtons.push(b);retryActions.append(b);});
      function syncRetry(){var mode=config.any_retry_mode||(config.any_auto_retry?'unlimited':'off'),scope=config.any_rate_limit_continuation?'高负载':'';retryButtons.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.mode===mode));b.disabled=retrySaving||!config.any_retry_controls;});limit.disabled=retrySaving||!config.any_retry_controls;retryHeading.textContent='自动重试 · '+({off:'已关闭',unlimited:scope+'无限次',limited:scope+'最多 '+config.any_retry_limit+' 次'}[mode]);}
      syncRetry();retryState.textContent=config.any_retry_controls?(config.any_rate_limit_continuation?'高负载、断流按所选次数重试，首次请求不计数；执行中限流不限次数继续。两类均随机等待 1～10 秒，成功、关闭重试或停止后结束。':'首次请求不计入重试次数；过载失败随机等待 1～10 秒继续。成功或停止后结束。'):'后端更新中，请稍后刷新。';
      var parallelHeading=node('strong','','多开请求窗口'),parallelState=node('p','cx-muted');parallelState.setAttribute('role','status');
      var parallelCount=node('input');parallelCount.type='number';parallelCount.required=true;parallelCount.min='2';parallelCount.max=config.any_parallel_max||8;parallelCount.step='1';parallelCount.value=config.any_parallel_count||2;parallelCount.setAttribute('aria-label','多开窗口数');
      var parallelLabel=node('label','cx-any-number','同时请求');parallelLabel.append(parallelCount,document.createTextNode('个窗口（2～'+(config.any_parallel_max||8)+'）'));
      var parallelSaving=false,parallelActions=node('div','cx-any-actions');
      async function saveParallel(enabled){
        if(parallelSaving||(enabled&&!parallelCount.reportValidity()))return;parallelSaving=true;syncParallel();parallelState.textContent='正在保存…';
        try{config=await request('/profiles/any-parallel',{enabled:enabled,count:enabled?Number(parallelCount.value):(config.any_parallel_count||2)});parallelState.textContent=enabled?'已开启：每轮同时请求 '+config.any_parallel_count+' 个窗口。':'已关闭多开，后续请求使用单窗口。';}
        catch(error){parallelState.textContent=error.message;}finally{parallelSaving=false;syncParallel();}
      }
      var parallelOff=button('关闭多开',function(){saveParallel(false);}),parallelOn=button('开启多开 / 保存个数',function(){saveParallel(true);});parallelActions.append(parallelOff,parallelOn);
      function syncParallel(){var enabled=config.any_parallel_enabled===true;parallelHeading.textContent='多开请求窗口 · '+(enabled?config.any_parallel_count+' 个':'已关闭');parallelOff.setAttribute('aria-pressed',String(!enabled));parallelOn.setAttribute('aria-pressed',String(enabled));[parallelOff,parallelOn,parallelCount].forEach(function(n){n.disabled=parallelSaving||!config.any_retry_controls;});}
      syncParallel();parallelState.textContent='同一任务放在一个文件夹，最先正常返回的窗口胜出，其余自动关闭并删除。可与重试配合：每次重试再同时请求所设个数。设置在下一次请求生效。';
      retryBox.append(retryHeading,retryActions,limitLabel,retryState,parallelHeading,parallelLabel,parallelActions,parallelState);if(before)row.insertBefore(retryBox,before);else row.append(retryBox);
    }
  }
  function syncDefaults(){Array.from($('profiles').children).forEach(function(row){if(row.syncDefault)row.syncDefault();});}
  function stopProviderPanel(){
    if(!providerPanel)return;
    var dispose=providerPanel;providerPanel=null;dispose();providerSignature='';formDirty=false;
  }
  function providerMetadata(){
    return config.profiles.map(function(p){return {id:p.id,name:p.name,address:p.base_url,configured:!!p.has_key,active:p.id===config.default_profile,model:p.model,effort:p.effort};});
  }
  function providerStateSignature(){return JSON.stringify([providerMetadata(),config.profiles.map(function(p){return p.revision;}),config.efforts,config.any_auto_retry,config.any_retry_mode,config.any_retry_limit,config.any_parallel_enabled,config.any_parallel_count]);}
  function productionEndpoint(value){
    var parsed=resolveCodexEndpoint(value);
    if(parsed.address&&!parsed.address.startsWith('https://'))return {error:'API 地址需要使用 HTTPS'};
    return parsed;
  }
  function renderProviderManager(){
    if(providerPanel&&(formDirty||providerPanel.isBusy()||providerSignature===providerStateSignature()))return;
    stopProviderPanel();
    var container=createCodexProvidersPanel();$('profiles').replaceChildren(container);
    var extras=container.querySelector('[data-provider-extras]');
    var baselineProfiles,baselineDefault;
    function rememberProfiles(){baselineProfiles=config.profiles.map(function(p){return {id:p.id,name:p.name,base_url:p.base_url,model:p.model,effort:p.effort,revision:p.revision,has_key:p.has_key};});baselineDefault=config.default_profile;}
    rememberProfiles();
    function original(id){return baselineProfiles.find(function(p){return p.id===id;});}
    function modelFallback(id){var p=original(id)||original(baselineDefault);return p&&p.model||'';}
    providerPanel=mountCodexProviders(container,{
      profiles:providerMetadata(),models:config.profiles.map(function(p){return p.model;}),
      levels:config.efforts||['none','minimal','low','medium','high','xhigh','max','ultra'],
      activeLabel:'新窗口默认',useMessage:'已设为新窗口默认供应商，已有窗口保持原配置',
      resolveEndpoint:productionEndpoint,
      modelPlaceholder:function(item){return modelFallback(item&&item.id)?'留空沿用 '+modelFallback(item&&item.id):'选择或填写模型';},
      onDirty:function(dirty){formDirty=dirty;},
      onBusy:function(locked){extras.inert=locked;},
      onSelect:function(item){
        extras.replaceChildren();if(item)addAnyControls(extras,original(item.id));
      },
      loadModels:async function(data){
        var key=container.querySelector('#cp-entry').value.trim(),p=original(data.id);
        if(!key&&(!p||!p.has_key))throw Error('请先填写此供应商的密钥');
        if(!key&&p&&p.base_url.replace(/\/+$/,'')!==data.address)throw Error('地址变更后，请先填写新地址的密钥');
        return request('/models',{profile:data.id,base_url:data.address,api_key:key,model:data.model||modelFallback(data.id),refresh:!!data.refresh});
      },
      change:async function(operation,data){
        var p=original(data.id),id=data.id||uid();
        if(data.id&&!p)return {state:'unknown'};
        if(operation==='remove'&&windows.some(function(w){return w.profile===id;}))return {state:'failed',message:'仍有窗口使用此供应商，请先切换这些窗口的供应商。'};
        var raw,body,path,committed=false;
        if(operation==='save'){
          if(!data.model&&!modelFallback(data.id))return {state:'failed',message:'请选择或填写模型。'};
          raw={id:id,name:data.name,base_url:data.address,model:data.model||modelFallback(data.id),effort:data.effort};
          path='/profiles/save';
        }else if(operation==='use'){
          raw={id:p.id,name:p.name,base_url:p.base_url,model:p.model,effort:p.effort};path='/profiles/save';
        }else if(operation==='remove'){raw={id:id};path='/profiles/delete';}
        else return {state:'failed',message:'无法识别的供应商操作。'};
        body={profile:raw,expected_revision:p&&p.revision||null};
        if(operation==='use')body.make_default=true;
        try{
          // Read metadata first to prevent resurrecting a profile deleted in another window.
          var latest=await request('/config'),live=latest.profiles.find(function(v){return v.id===id;});
          if(p&&(!live||live.revision!==p.revision))return {state:'unknown'};
          // Only this transient request reads the new input; no key in display state or caches.
          if(operation==='save'&&data.replace)raw.api_key=container.querySelector('#cp-entry').value.trim();
          if(operation==='save'&&data.replace&&!raw.api_key)return {state:'failed',message:'请重新填写密钥。'};
          await request(path,body);committed=true;
          config=await request('/config');
          rememberProfiles();
          renderToolbar();syncDefaults();providerSignature=providerStateSignature();
          return {state:'ok',profiles:providerMetadata(),id:id};
        }catch(error){
          if(committed)return {state:'unknown'};
          if(error.status===403)return {state:'restricted'};
          if([400,401,404,422].includes(error.status))return {state:'failed',message:error.message};
          // Conflicts, transport failures and uncertain responses require a fresh list.
          return {state:'unknown'};
        }finally{if(raw)delete raw.api_key;}
      }
    });
    providerSignature=providerStateSignature();
  }
  function renderApi(){
    $('api').classList.toggle('cx-provider-manager',!config.shared_providers);
    $('add-profile').hidden=!config.shared_providers;
    if(!config.shared_providers){renderProviderManager();$('api-state').textContent='保存不切换已有窗口；密钥加密保存，编辑时留空保留。推理档位由模型与供应商决定。';return;}
    stopProviderPanel();
    var openIds=Array.from($('profiles').querySelectorAll('details[open]')).map(function(r){return r.dataset.id;});
    $('profiles').replaceChildren();config.profiles.forEach(function(p){addProfile(p,openIds.includes(p.id));});
    $('api-state').textContent='Claude 模型单独保存。供应商地址和密钥在共用 API 配置中管理。';
  }
  function renderInfo(){
    var target=$('info-content');target.replaceChildren();
    var entries=[['工作目录',config.workspace],['入口说明',config.workspace+'/README.md'],['长期知识',config.workspace+'/knowledge/INDEX.md'],['CLI 版本',config.cli_version||'已安装'],['备份方式','在哪里执行，在哪里备份。每个任务一个单元，只留受影响内容；可恢复的 Git commit / release 只记录引用。']];
    entries.forEach(function(pair){var p=node('p');p.append(node('strong','',pair[0]+'：'),node('code','',pair[1]));target.append(p);});
    var servers=node('div','cx-server-list');(config.servers||[]).forEach(function(s){var row=node('article','cx-server');row.append(node('h4','',s.name),node('p','',s.address||''),node('p','cx-muted',s.status||''));servers.append(row);});target.append(servers);
    target.append(node('p','cx-muted','关闭窗口会停止任务并保留会话；删除窗口会同步删除会话。浏览器关闭或息屏不停止任务。服务重启后会明确标记中断，避免重复执行已经完成的操作。'));
  }
  window.ckOpenCodex=async function(name){make();var wasClosed=!opened();if(wasClosed){previousFocus=document.activeElement;pageScroll=window.scrollY;}root.hidden=false;document.body.classList.add('cx-open');document.documentElement.classList.add('cx-open');selected=selected||localStorage.getItem(engineKey('selected'))||'';if(draftOwner!==selected)restoreDraft(selected);if(wasClosed&&(name||'tasks')==='tasks'){pendingReopenBottom=true;pendingScrollRestore=null;}showTab(name||'tasks');layoutViewport();if(wasClosed&&tab==='tasks'){if(feedVisible())scrollFeedToBottom();requestAnimationFrame(function(){if(opened()&&tab==='tasks'&&pendingReopenBottom&&feedVisible())scrollFeedToBottom();});}renderQuestionNotice();$('exit').focus({preventScroll:true});await loadAccess();if(selected&&access&&draftAttachments.length)loadDraftAttachmentThumbnails(selected);if(opened())await refresh(true);};
  document.addEventListener('visibilitychange',function(){if(document.hidden){if(providerPanel)providerPanel.clearEntry();if(root)saveDraft();cancelRefresh();cancelStatus();}else if(root&&access){refreshStatus(true);if(opened()){queueViewport();refresh(false);}}});
  window.addEventListener('storage',function(e){if(root&&e.key&&e.key.startsWith('ck_codex_seen_'))renderWindows();});
  window.addEventListener('storage',function(e){if(root&&e.key===windowOrderKey()){windowOrderCache.delete(e.key);delete $('notice-list').dataset.signature;renderTaskNotices();}});
  window.addEventListener('pagehide',function(){if(root)saveDraft();});
  window.addEventListener('resize',queueViewport);
  if(window.visualViewport){window.visualViewport.addEventListener('resize',queueViewport);window.visualViewport.addEventListener('scroll',queueViewport);}
  window.addEventListener('online',function(){if(root&&access){refreshStatus(true);if(opened())refresh(false);}});
  async function openLinkedTab(){var match=location.hash.match(/^#(codex|claude)(?:-(tasks|api|info))?$/);if(match){make();await switchEngine(match[1],match[2]||'tasks');window.ckOpenCodex(match[2]||'tasks');}else if(!root){make();showTab('tasks');loadAccess().then(function(){if(access&&!opened())refreshStatus(false);});}}
  window.addEventListener('hashchange',openLinkedTab);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',openLinkedTab,{once:true});else openLinkedTab();
})();
