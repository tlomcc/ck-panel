/* Progressive enhancement for CK's read-only records tab. No I/O or storage. */
(() => {
  'use strict';
  const icons = {
    list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
    search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
    refresh:'M20 10a8 8 0 1 0-.6 6M20 4v6h-6',
    expand:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
    shrink:'M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5',
    down:'m6 9 6 6 6-6', up:'m6 15 6-6 6 6', close:'M6 6l12 12M18 6 6 18',
    archive:'M2 4h20v4H2zM4 8v12h16V8m-11 5h6',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 2.8q-1 .5-1 2.2m0 3v.1',
    lock:'M5 10h14v10H5zM8 10V7a4 4 0 1 1 8 0v3',
  };
  function icon(key) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[key]+'"/></svg>';
  }
  const btn = (key,label,name=key) =>
    '<button type="button" class="am-'+name+'" title="'+label+'" aria-label="'+label+'">'+icon(key)+'</button>';

  // Interpret explicit line headings only. Never infer, merge or reorder memories.
  function sections(source) {
    const parts = [];
    let part;
    const fence = /^\s*(```|~~~)/;
    let literal = '';
    for (const line of source.split(/\r\n?|\n/)) {
      const code = line.match(fence);
      const title = !literal && line.match(/^(?:#{1,6}[ \t]+(.{1,100})|【([^】]{1,48})】)[ \t]*$/u);
      if (code && (!literal || literal === code[1])) literal = literal ? '' : code[1];
      if (title) {
        part = { title: (title[1] || title[2]).trim(), lines: [] };
        parts.push(part);
      } else {
        if (!part && !line.trim()) continue;
        if (!part) { part = {title:'', lines:[]}; parts.push(part); }
        part.lines.push(line);
      }
    }
    const result = parts.map(p => ({title:p.title, body:p.lines.join('\n').replace(/^\n+|\n+$/g,'')}));
    if (result.length === 1 && !result[0].title) {
      return result[0].body.split(/\n[ \t]*\n+/).map(body => ({title:'',body}));
    }
    return result;
  }

  function create(host) {
    const native = host.querySelector('.ck-active-memory-box');
    const actions = host.querySelector('.ck-records-actions');
    const refresh = actions?.querySelector('button:last-child');
    const toggle = host.querySelector('#ck-active-memory-toggle');
    const heading = host.querySelector('.ck-notebook-heading');
    const oldState = host.querySelector('#ck-active-memory-state');
    const archive = host.querySelector('#ck-legacy-records');
    const help = host.querySelector('#ck-active-memory-help');
    if (!native || !toggle || !refresh || toggle === refresh || !heading || !oldState || !archive || !help) return;
    const root = document.createElement('div');
    root.className = 'ck-am';
    // All memory and message text is inserted via textContent, never HTML.
    root.innerHTML = `
      <div class="am-top">
        <div class="am-name"><span class="am-status" role="status"></span></div>
        <div class="am-actions"></div>
        <div class="am-meta"><span></span><span></span><span></span><span class="am-readonly">${icon('lock')}只读</span></div>
      </div>
      <div class="am-notice" role="status" hidden></div>
      <div class="am-sheet">
        <div class="am-index">
          <nav class="am-tree" aria-labelledby="am-outline">
            <div class="am-label" id="am-outline">${icon('list')}<span>记忆目录</span>${btn('close','关闭目录','dismiss')}</div>
            <div class="am-links"></div>
          </nav>
        </div>
        <div class="am-main">
          <div class="am-tools">
            ${btn('list','打开目录','menu')}
            <div class="am-query" role="search">
              ${icon('search')}
              <input aria-label="搜索记忆" type="search" placeholder="搜索记忆" autocomplete="off" spellcheck="false">
              <div class="am-results" hidden>
                <span aria-live="polite" class="am-total"></span>
                ${btn('up','上一个匹配')}${btn('down','下一个匹配')}${btn('close','清除搜索','clear')}
              </div>
            </div>
            <div class="am-end">
              <button type="button" class="am-font" title="调整字号" aria-label="调整字号" aria-expanded="false">Aa</button>
              <div class="am-sizes" role="group" aria-label="正文字号" hidden>
                <button type="button" aria-pressed="false">小</button>
                <button type="button" aria-pressed="true">标准</button>
                <button type="button" aria-pressed="false">大</button>
              </div>
              ${btn('expand','专注阅读')}
            </div>
          </div>
          <div class="am-scroll" role="region" aria-label="小克的主动记忆，只读" tabindex="0">
            <article></article>
            <p class="am-empty"></p>
          </div>
        </div>
      </div>
      <div class="am-more"></div>
      <dialog class="am-focus" aria-label="专注阅读"></dialog>
      <dialog class="am-picker" aria-label="记忆目录"></dialog>`;
    const $ = selector => root.querySelector(selector);
    const sheet = $('.am-sheet'), tree = $('.am-tree'), index = $('.am-index');
    const links = $('.am-links'), article = $('article'), scroll = $('.am-scroll');
    const focus = $('.am-focus'), picker = $('.am-picker');
    const menu = $('.am-menu'), expand = $('.am-expand');
    const field = $('input'), results = $('.am-results'), total = $('.am-total');
    const font = $('.am-font'), sizes = $('.am-sizes');
    const compact = matchMedia('(max-width: 760px)');
    let pinnedTop = null, lastText, titles = [], items = [], active = -1, marks = [], hit = -1;

    function select(n) {
      if (n === active || !items[n]) return;
      items[active]?.removeAttribute('aria-current');
      items[n].setAttribute('aria-current','location');
      active = n;
      const a = items[n].getBoundingClientRect(), b = links.getBoundingClientRect();
      if (a.top < b.top || a.bottom > b.bottom) links.scrollTop += a.top-b.top-10;
    }
    function track() {
      // A late chapter may fit above the bottom edge without reaching the top.
      // Keep the explicit selection until the reader actually scrolls.
      if (pinnedTop === scroll.scrollTop) return;
      pinnedTop = null;
      const top = scroll.getBoundingClientRect().top + 32;
      let lo = 0, hi = titles.length;
      while (lo < hi) {
        const mid = (lo+hi) >> 1;
        if (titles[mid].getBoundingClientRect().top <= top) lo = mid + 1;
        else hi = mid;
      }
      const end = scroll.scrollTop > 0 && scroll.scrollHeight-scroll.scrollTop <= scroll.clientHeight+2;
      select(end ? titles.length-1 : Math.max(0, lo-1));
    }
    scroll.addEventListener('scroll', track, {passive:true});
    function jump(el, inset = 24) {
      scroll.scrollTop += el.getBoundingClientRect().top - scroll.getBoundingClientRect().top - inset;
      pinnedTop = scroll.scrollTop;
      select(titles.indexOf(el.closest('section')));
    }
    links.onkeydown = event => {
      const i = items.indexOf(event.target);
      if (i < 0) return;
      const targets = { ArrowDown: i+1, ArrowUp: i-1, Home: 0, End: items.length-1 };
      if (!Object.prototype.hasOwnProperty.call(targets,event.key)) return;
      event.preventDefault();
      items[Math.max(0, Math.min(items.length-1, targets[event.key]))].focus();
    };
    function updateArticle(source) {
      const groups = sections(source);
      sheet.classList.toggle('am-single',groups.length < 2);
      menu.hidden = groups.length < 2;
      const body = document.createDocumentFragment();
      const toc = document.createDocumentFragment();
      active = -1; pinnedTop = null;
      titles = []; items = []; marks = []; hit = -1;
      for (const group of groups) {
        const block = document.createElement('section');
        if (group.title) {
          const heading = document.createElement('h2');
          heading.textContent = group.title;
          block.append(heading);
        }
        for (const paragraph of group.body.split(/\n[ \t]*\n+/)) {
          if (!paragraph) continue;
          const p = document.createElement('p');
          p.textContent = paragraph;
          block.append(p);
        }
        block.tabIndex = -1;
        body.append(block);
        titles.push(block);
        const item = document.createElement('button');
        item.type = 'button';
        const label = group.title || Array.from(group.body.trim()).slice(0,28).join('');
        item.title = label;
        const text = document.createElement('span');
        text.textContent = label;
        item.append(text);
        item.onclick = () => {
          if (picker.open) picker.close();
          block.focus({preventScroll:true});
          jump(block);
        };
        items.push(item);
        toc.append(item);
      }
      links.replaceChildren(toc);
      article.replaceChildren(body);
      scroll.scrollTop = links.scrollTop = 0;
      select(0);
      $('.am-label span').textContent = groups.some(g => g.title) ? '记忆目录' : '段落目录';
    }

    function moveHit(step) {
      marks[hit]?.classList.remove('am-hit');
      hit = marks.length ? (hit + step + marks.length) % marks.length : -1;
      for (const button of results.querySelectorAll('.am-up,.am-down')) button.disabled = marks.length < 2;
      total.textContent = marks.length ? (hit+1) + ' / ' + marks.length : '无匹配';
      if (hit >= 0) {
        marks[hit].classList.add('am-hit');
        jump(marks[hit],scroll.clientHeight*.32);
      }
    }
    function find() {
      const query = field.value.trim();
      results.hidden = !field.value;
      sheet.classList.toggle('am-finding', !results.hidden);
      for (const el of new Set(marks.map(m => m.parentNode))) el.textContent = el.textContent;
      hit = -1; marks = [];
      if (!query) {
        moveHit(0);
        return;
      }
      // A literal match only. Punctuation in the query is never a pattern.
      const expr = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), 'giu');
      for (const el of article.querySelectorAll('h2,p')) {
        const value = el.textContent;
        const fragment = document.createDocumentFragment();
        let offset = 0;
        for (const m of value.matchAll(expr)) {
          const mark = document.createElement('mark');
          mark.textContent = m[0];
          fragment.append(value.slice(offset,m.index),mark);
          marks.push(mark);
          offset = m.index+m[0].length;
        }
        if (offset) {
          fragment.append(value.slice(offset));
          el.replaceChildren(fragment);
        }
      }
      moveHit(1);
    }
    function clear() {
      field.value = '';
      find();
      field.focus({preventScroll:true});
    }
    field.oninput = e => { if (!e.isComposing) find(); };
    field.oncompositionend = find;
    $('.am-clear').onclick = clear;
    $('.am-up').onclick = () => moveHit(-1);
    $('.am-down').onclick = () => moveHit(1);
    field.onkeydown = e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); moveHit(e.shiftKey ? -1 : 1); }
    };

    function setSizes(open) {
      sizes.hidden = !open;
      font.setAttribute('aria-expanded',String(open));
    }
    font.onclick = () => setSizes(sizes.hidden);
    for (const [i, button] of Array.from(sizes.children).entries()) {
      button.onclick = () => {
        const block = titles[active];
        const before = block?.getBoundingClientRect().top;
        sheet.dataset.size = ['small','normal','large'][i];
        for (const b of sizes.children) b.setAttribute('aria-pressed',String(b===button));
        setSizes(false);
        font.focus({preventScroll:true});
        if (block) scroll.scrollTop += block.getBoundingClientRect().top - before;
      };
    }
    function outside(e) {
      if (!sizes.hidden && !sizes.contains(e.target) && !font.contains(e.target)) setSizes(false);
    }
    document.addEventListener('pointerdown',outside);
    root.addEventListener('focusin',outside);
    root.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.isComposing || picker.open) return;
      if (!sizes.hidden) {
        setSizes(false);
        font.focus();
      } else if (field.value && $('.am-query').contains(e.target)) clear();
      else return;
      e.preventDefault();
      e.stopPropagation();
    });

    function expandLabel(full) {
      expand.innerHTML = icon(full ? 'shrink' : 'expand');
      expand.title = full ? '退出专注阅读' : '专注阅读';
      expand.setAttribute('aria-label',expand.title);
    }
    expand.onclick = () => {
      if (focus.open) { focus.close(); return; }
      const top = scroll.scrollTop;
      focus.append(sheet);
      expandLabel(true);
      expand.autofocus = true;
      focus.showModal();
      if (host.closest('.panel-tab')?.classList.contains('active')) expand.focus({preventScroll:true});
      scroll.scrollTop = top;
    };
    focus.onclose = () => {
      const top = scroll.scrollTop;
      $('.am-more').before(sheet);
      expandLabel(false);
      expand.autofocus = false;
      if (host.closest('.panel-tab')?.classList.contains('active')) expand.focus({preventScroll:true});
      scroll.scrollTop = top;
    };
    menu.onclick = () => {
      picker.append(tree);
      picker.showModal();
      (items[active] || $('.am-dismiss')).focus();
    };
    $('.am-dismiss').onclick = () => picker.close();
    picker.onclose = () => { index.append(tree); };
    picker.onclick = e => { if (e.target === picker) picker.close(); };
    compact.addEventListener('change',() => { if (!compact.matches && picker.open) picker.close(); });
    // Keep CK's original nodes, event handlers, permission checks and state sources.
    host.prepend(root);
    $('.am-name').prepend(heading);
    refresh.className = 'am-refresh';
    refresh.title = '刷新记忆';
    refresh.setAttribute('aria-label','刷新记忆');
    refresh.innerHTML = icon('refresh')+'<span>刷新记忆</span>';
    toggle.className = 'am-toggle';
    $('.am-actions').append(refresh,toggle);
    actions.hidden = native.hidden = oldState.hidden = true;
    for (const [details, key] of [[archive,'archive'],[help,'help']]) {
      const summary = details.querySelector('summary');
      summary.insertAdjacentHTML('afterbegin',icon(key));
      summary.insertAdjacentHTML('beforeend',icon('down'));
      $('.am-more').append(details);
    }

    const render = (data,busy,message) => {
      const text = data ? String(data.content || '') : '';
      const status = $('.am-status');
      status.hidden = !data;
      status.classList.toggle('am-paused',data?.enabled === false);
      const paused = data?.enabled === false;
      status.textContent = paused ? '自主更新已暂停' : '自主更新已开启';
      toggle.title = paused ? '恢复主动记忆自主更新' : '暂停主动记忆自主更新';
      toggle.textContent = paused ? '恢复更新' : '暂停更新';
      refresh.disabled = !!busy;
      const meta = $('.am-meta');
      meta.hidden = !data;
      const [date, rev, count] = meta.children;
      const stamp = new Date(data?.updated_at*1000);
      date.textContent = data?.updated_at && !isNaN(stamp) ? '更新于 ' +
        stamp.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',
          hour:'2-digit',minute:'2-digit',hour12:false}).replaceAll('/','.') : '更新时间 —';
      rev.textContent = '版本 ' + (data?.revision ?? '—');
      count.textContent = Array.from(text).length.toLocaleString('zh-CN')+' 字';
      const notice = $('.am-notice');
      notice.textContent = [data?.stale ? '当前显示上次读取的记忆' : '',
        message || (busy && data ? '正在刷新状态…' : '')].filter(Boolean).join(' · ');
      notice.hidden = !notice.textContent;
      const empty = $('.am-empty');
      empty.hidden = !!text.trim();
      empty.textContent = data ? '暂无主动记忆' : message && !busy ? '暂时无法显示记忆' : '正在读取主动记忆…';
      field.disabled = !empty.hidden;
      if (lastText !== text || !data) {
        if (picker.open) picker.close();
        if (!data) {
          field.value = '';
          if (focus.open) focus.close();
        }
        updateArticle(text);
        lastText = text;
        find();
      }
    };
    render.leave = () => {
      setSizes(false);
      if (picker.open) picker.close();
      if (focus.open) focus.close();
    };
    return render;
  }
  const readers = new WeakMap();
  window.CKMemoryReader = {
    navigate(tab) {
      if (tab === 'records') return;
      const host = document.querySelector('#tab-records .ck-records-page');
      readers.get(host)?.leave();
    },
    render(data,busy,message) {
      const host = document.querySelector('#tab-records .ck-records-page');
      if (!host || typeof HTMLDialogElement === 'undefined') return;
      if (getComputedStyle(host).getPropertyValue('--ck-am-ready').trim() !== '1') return;
      if (!readers.has(host)) {
        const render = create(host);
        if (!render) return;
        readers.set(host,render);
      }
      readers.get(host)(data,busy,message);
    }
  };
  window.addEventListener('pagehide', () => window.CKMemoryReader.navigate(''));
})();
