// Only display state crosses this boundary. No input, account, navigation or storage access.
(() => {
  const mounts = new WeakMap();
  window.mountCrabFilm = function mountCrabFilm({scene,videoSrc,posterSrc,wingsSrc}) {
    if (mounts.has(scene)) return mounts.get(scene);
    const box=document.createElement('div'), poster=new Image(), video=document.createElement('video');
    box.className='ck-tide-film'; box.setAttribute('aria-hidden','true');
    poster.alt=''; video.loop=true; video.muted=true; video.defaultMuted=true;
    video.playsInline=true; video.preload='none'; video.disablePictureInPicture=true;
    video.setAttribute('muted',''); video.setAttribute('playsinline','');
    box.append(poster,video); scene.append(box);
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    let active=false, editing=false, reduced=false, off=false, failed=false, loaded=false;
    let destroyed=false, manual=false, serial=0, starting=false, ready=false;
    const allowed=()=>active&&!editing&&!manual&&!reduced&&!media.matches&&!off&&!document.hidden&&!destroyed&&!failed;
    function still() {
      box.classList.toggle('ck-tide-playing',ready&&!reduced&&!media.matches&&!failed);
    }
    function fail(){ failed=true; update() }
    function playing(){ ready=true; still(); if(!allowed()) video.pause() }
    function update(){
      if(destroyed) return;
      box.hidden=!active;
      if(active&&!poster.hasAttribute('src')){
        poster.src=posterSrc;
        if(wingsSrc) box.style.backgroundImage='url('+JSON.stringify(wingsSrc)+')';
      }
      still();
      if(!allowed()){ serial++; starting=false; video.pause(); return }
      if(starting||!video.paused) return;
      if(!loaded){ video.src=videoSrc; loaded=true }
      const current=++serial;
      starting=true;
      video.play().then(()=>{
        if(current===serial) starting=false;
        if(!allowed())video.pause();
      }).catch(()=>{ if(current===serial){starting=false;ready=false;still()} });
    }
    const hide=()=>{off=true; update()}, show=()=>{off=false;update()};
    const events=[[video,'playing',playing],[video,'error',fail],[document,'visibilitychange',update],
      [window,'pagehide',hide],[window,'pageshow',show],[media,'change',update]];
    events.forEach(([o,k,f])=>o.addEventListener(k,f));
    const api={
      setActive(v){active=!!v; manual=false; update()},
      setEditing(v){editing=!!v; update()},
      setReducedMotion(v){reduced=!!v; update()},
      pause(){manual=true;update()},
      destroy(){
        if(destroyed)return;
        destroyed=true; serial++;
        events.forEach(([o,k,f])=>o.removeEventListener(k,f));
        video.pause(); video.removeAttribute('src'); video.load(); box.remove(); mounts.delete(scene);
      }
    };
    update(); mounts.set(scene,api); return api;
  };
})();
