(function(){
  function applyTheme(theme){
    var isDark=theme==='dark';
    document.documentElement.classList.toggle('dark',isDark);
    document.body.classList.toggle('dark',isDark);
    var themeMeta=document.querySelector('meta[name="theme-color"]');
    if(themeMeta)themeMeta.setAttribute('content',document.documentElement.classList.contains('ck-starting')?'#ffffff':isDark?getComputedStyle(document.documentElement).getPropertyValue('--ck-bg').trim():'#f7f7f7');
    document.querySelectorAll('.theme-toggle').forEach(function(btn){
      btn.classList.toggle('is-dark',isDark);
      if(!btn.classList.contains('chat-theme-toggle')&&!btn.querySelector('svg'))btn.textContent=isDark?'☀️':'🌙';
      btn.setAttribute('aria-label',isDark?'切换浅色模式':'切换深色模式');
      btn.setAttribute('title',isDark?'切换浅色模式':'切换深色模式');
    });
  }

  window.toggleTheme=function(){
    var next=document.body.classList.contains('dark')?'light':'dark';
    try{localStorage.setItem('theme',next)}catch(_){/* Keep the theme for this page. */}
    applyTheme(next);
  };

  applyTheme(document.documentElement.classList.contains('dark')?'dark':'light');
})();
