/* Mount on the panel.html root. The host owns persistence and activation.
   A saved profile contains only display metadata, never a previous input. */
function mountCodexProviders(root, host) {
  const $ = selector => root.querySelector(selector)
  const all = selector => [...root.querySelectorAll(selector)]
  const create = (tag, text) => {
    const el = document.createElement(tag)
    el.textContent = text
    return el
  }
  const paths = {
    plus: 'M5 12h14M12 5v14',
    back: 'm15 6-6 6 6 6',
    down: 'm6 9 6 6 6-6',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    paste: 'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM9 12h6m-6 4h4',
    key: 'M21 8.5a6 6 0 0 1-8.2 5.6L10 17H7v3H3v-4l6.4-6.4A6 6 0 1 1 21 8.5ZM16 7.5h.01',
    globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-20 0h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
    trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
    check: 'm4 12 5 5L20 6',
    route: 'M5 5v7a4 4 0 0 0 4 4h10m-4-4 4 4-4 4',
    mountain: 'm2 18 6-11 6 11H2Zm10-7 3-5 7 12h-5',
    wave: 'M2 8q5-4 10 0t10 0M2 13q5-4 10 0t10 0M2 18q5-4 10 0t10 0',
    star: 'M12 2c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10C9 11 11 9 12 2Z'
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.classList.add('cp-glyph')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', paths[name])
    svg.append(path)
    return svg
  }
  all('i[data-icon]').forEach(i => i.replaceWith(icon(i.dataset.icon)))
  const address = $('#cp-address'), entry = $('#cp-entry'), label = $('#cp-name')
  const model = $('#cp-model'), effort = $('.cp-levels'), preview = $('#cp-preview')
  const search = $('#cp-search'), status = $('.cp-status'), form = $('form')
  const confirmDialog = $('dialog'), current = () => profiles.find(item => item.id === selected)
  const resolve = host.resolveEndpoint || globalThis.resolveCodexEndpoint
  let profiles = host.profiles, selected = null, page = 'saved', busy = false, epoch = 0
  let initial, locked = false, disposed = false
  const sameAddress = () => current() && resolve(current().address).address === resolve(address.value).address
  const canKeep = () => current()?.configured && sameAddress()
  const level = () => $('input[type=radio]:checked').value
  const snapshot = () => [address.value, label.value, model.value, level()].join('\n')
  const changed = () => !!entry.value || snapshot() !== initial
  const reportDirty = () => host.onDirty?.(locked || changed())
  function notify(message = '', error = false) {
    status.hidden = !message
    status.textContent = message
    status.classList.toggle('cp-error', error)
  }
  function note(field, message = '', error = false) {
    const line = $('#' + field.id + '-note')
    line.hidden = !message
    line.textContent = message
    line.classList.toggle('cp-error', error)
    field.setAttribute('aria-invalid', String(error))
  }
  function showEndpoint(validate = false) {
    const result = resolve(address.value)
    const error = validate && result.error
    address.setAttribute('aria-invalid', String(!!error))
    preview.classList.toggle('cp-error', !!error)
    preview.replaceChildren(icon(result.address ? 'check' : 'route'))
    if (error) preview.append(result.error)
    else if (result.address) {
      const code = create('code', result.added ? result.address.slice(0, -3) : result.address)
      if (result.added) code.append(create('b', '/v1'))
      preview.append('保存为', code)
    } else preview.append('保存时自动补全', create('code', '/v1'))
    const keep = !!canKeep()
    $('[data-saved]').hidden = !keep
    entry.required = !keep
    entry.placeholder = keep ? '粘贴新密钥以替换' : '粘贴或输入密钥'
  }
  for (const button of all('[data-paste]')) {
    const field = $('#cp-' + button.dataset.paste)
    const manual = '请长按输入框粘贴，或点入输入框后按 Ctrl / ⌘ + V'
    button.onclick = async () => {
      const at = epoch
      try {
        const value = (await navigator.clipboard.readText()).trim()
        if (disposed || at !== epoch || busy || locked) return
        if (!value || /[\r\n]/.test(value)) {
          note(field, value ? '请只粘贴一行内容' : '剪贴板中没有文字')
          return
        }
        field.value = value
        field.dispatchEvent(new Event('input', { bubbles: true }))
      } catch {
        if (!disposed && at === epoch && !busy && !locked) {
          note(field, manual)
        }
      }
    }
  }
  function buildLevels(value) {
    const choices = [...new Set([...(host.levels || ['low', 'medium', 'high']), 'max'])]
    if (!choices.includes(value)) choices.push(value)
    effort.replaceChildren()
    choices.forEach((item, i) => {
      const wrap = create('label', '')
      const radio = document.createElement('input')
      radio.type = 'radio'
      radio.name = 'cp-effort'
      radio.value = item
      radio.checked = item === value
      const bars = create('i', '')
      bars.setAttribute('aria-hidden', 'true')
      for (let n = 0; n < choices.length; n++) {
        const bar = create('b', '')
        if (n <= i) bar.className = 'cp-filled'
        bars.append(bar)
      }
      wrap.append(radio, bars, create('span', item))
      effort.append(wrap)
    })
  }

  const models = $('#cp-models'), picker = $('[data-pick]')
  const refreshModels = $('[data-refresh-models]')
  let modelChoices = host.models || [], modelLoading = false
  let optionIndex = -1
  function hideModels() {
    models.hidden = true
    for (const el of [models, model]) el.removeAttribute('aria-activedescendant')
    for (const el of [model, picker]) el.setAttribute('aria-expanded', 'false')
  }
  function highlight(index) {
    const count = models.children.length
    optionIndex = (index + count) % count
    Array.from(models.children).forEach((el, i) => el.setAttribute('aria-selected', String(i === optionIndex)))
    const option = models.children[optionIndex]
    const owner = document.activeElement === model ? model : models
    owner.setAttribute('aria-activedescendant', option.id)
    option.scrollIntoView({ block: 'nearest' })
  }
  function showModels() {
    models.replaceChildren()
    const choices = ['', ...new Set([model.value, ...modelChoices].filter(Boolean))]
    choices.forEach((item, i) => {
      const option = create('div', item || '沿用当前模型')
      option.id = 'cp-choice-' + i
      option.setAttribute('role', 'option')
      option.onmousedown = e => e.preventDefault()
      option.onclick = () => {
        model.value = item
        model.dispatchEvent(new Event('input', { bubbles: true }))
        if (document.activeElement === models) picker.focus({ preventScroll: true })
        hideModels()
      }
      models.append(option)
    })
    models.hidden = false
    if (document.activeElement !== model) models.focus({ preventScroll: true })
    for (const el of [model, picker]) el.setAttribute('aria-expanded', 'true')
    highlight(Math.max(0, choices.indexOf(model.value)))
  }
  async function pickModels(refresh = false) {
    if (busy || locked || disposed || modelLoading) return
    if (!refresh && !models.hidden) return hideModels()
    if (host.loadModels) {
      const at = epoch, result = resolve(address.value)
      if (result.error) { showEndpoint(true); revealError(address); return }
      modelLoading = true
      picker.disabled = true
      if (refreshModels) refreshModels.disabled = true
      notify('正在读取模型列表…')
      try {
        const result = await host.loadModels({ id: selected, address: resolve(address.value).address, model: model.value.trim(), refresh })
        if (disposed || at !== epoch || busy || locked) return
        modelChoices = Array.isArray(result.models) ? result.models : []
        notify(result.warning || '模型列表已读取，可选择或直接填写')
      } catch (error) {
        if (disposed || at !== epoch || busy || locked) return
        notify((error.message || '模型列表读取失败') + '；仍可手动填写模型。', true)
      } finally {
        modelLoading = false
        if (!disposed) { picker.disabled = locked; if (refreshModels) refreshModels.disabled = locked }
      }
      if (disposed || at !== epoch || busy || locked) return
    }
    showModels()
  }
  picker.onclick = () => pickModels()
  if (refreshModels) refreshModels.onclick = () => pickModels(true)
  model.oninput = hideModels
  model.onkeydown = models.onkeydown = event => {
    if (event.isComposing) return
    if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      if (models.hidden) pickModels()
      else highlight(optionIndex + (event.key === 'ArrowUp' ? -1 : 1))
    } else if (!models.hidden && (['Escape', 'Enter'].includes(event.key) ||
               (event.currentTarget === models && event.key === ' '))) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key !== 'Escape') models.children[optionIndex].click()
      else if (event.currentTarget === models) picker.focus({ preventScroll: true })
      hideModels()
    }
  }
  $('.cp-model-box').onfocusout = e => {
    if (!e.currentTarget.contains(e.relatedTarget)) hideModels()
  }
  function outsidePicker(event) {
    if (!event.target.closest('.cp-model-box')) hideModels()
  }
  root.addEventListener('pointerdown', outsidePicker)

  const saved = $('.cp-toggle'), add = $('[data-new]')
  const library = $('#cp-library'), editor = $('.cp-editor'), title = $('#cp-title')
  saved.onclick = () => switchTo('saved')
  add.onclick = () => switchTo('new')
  function renderList() {
    const list = $('.cp-list')
    list.replaceChildren()
    const query = search.value.trim().toLowerCase()
    profiles.forEach((item, i) => {
      if (![item.name, item.address].some(value => value.toLowerCase().includes(query))) return
      const row = create('button', '')
      row.type = 'button'
      row.className = 'cp-row'
      row.disabled = busy || locked
      const stamp = create('span', '')
      stamp.className = 'cp-stamp cp-tone-' + (i % 3)
      stamp.append(icon(['mountain', 'wave', 'star'][i % 3]))
      const name = create('strong', item.name)
      row.append(stamp, name, create('small', item.address.replace(/^https?:\/\//, '')))
      row.title = item.name + ' · ' + item.address
      if (item.active) row.append(create('em', host.activeLabel || '使用中'))
      row.onclick = () => switchTo('edit', item.id)
      list.append(row)
    })
    if (!list.childElementCount) list.append(create('p', query ? '没有匹配的供应商' : '暂无已保存的供应商'))
  }
  search.oninput = renderList
  search.onkeydown = event => {
    if (event.key === 'Escape' && !search.value) {
      event.stopPropagation()
      saved.focus()
    }
  }
  const submit = $('button[type=submit]'), reset = $('[data-reset]')
  const remove = $('[data-remove]'), use = $('[data-use]')
  function syncActions() {
    const item = current()
    use.hidden = !item || item.active || changed() || locked
    remove.hidden = !item || item.active || locked
    reset.disabled = !changed() || locked
    submit.disabled = (!!item && !changed()) || locked
    submit.textContent = item ? '保存修改' : '保存供应商'
    reportDirty()
  }
  function focusPage() {
    const target = page === 'saved' ? saved : title
    target.focus({ preventScroll: true })
    $('.cp-rail').scrollIntoView({ block: 'nearest' })
  }
  function open(next, id = null, focus = true) {
    epoch++
    page = next
    selected = page === 'edit' ? id : null
    const item = current()
    hideModels()
    library.hidden = page !== 'saved'
    editor.hidden = page === 'saved'
    $('.cp-form').disabled = editor.hidden || busy || locked
    saved.setAttribute('aria-current', page === 'new' ? 'false' : 'page')
    add.setAttribute('aria-current', page === 'new' ? 'page' : 'false')
    $('[data-count]').textContent = profiles.length
    $('[data-back]').hidden = page !== 'edit'
    if (page === 'edit') saved.setAttribute('aria-label', '返回已保存的供应商')
    else saved.removeAttribute('aria-label')
    if (!library.hidden) renderList()
    title.textContent = page === 'saved' ? '' : item ? '编辑供应商' : '新增供应商'
    $('[data-active]').hidden = !item?.active
    label.value = item?.name || ''
    model.value = item?.model || ''
    model.placeholder = host.modelPlaceholder?.(item) || '沿用当前'
    address.value = item?.address || ''
    entry.value = ''
    buildLevels(item?.effort || 'max')
    initial = snapshot()
    notify()
    note(address)
    note(entry)
    showEndpoint()
    syncActions()
    host.onSelect?.(item)
    if (focus) focusPage()
  }
  function ask(trigger, title, detail, action, onConfirm) {
    epoch++
    $('#cp-confirm-title').textContent = title
    $('#cp-confirm-text').textContent = detail
    $('[data-confirm]').textContent = action
    $('[data-confirm]').onclick = () => {
      confirmDialog.close()
      onConfirm()
    }
    $('[data-cancel]').onclick = () => confirmDialog.close()
    // Native dialogs restore focus to their opener, including on cancellation.
    trigger.focus({ preventScroll: true })
    confirmDialog.showModal()
  }
  function switchTo(next, id = null) {
    if (disposed || busy || locked || confirmDialog.open) return
    if (next === page && id === selected) return focusPage()
    if (changed()) {
      const trigger = next === 'new' ? add : saved
      ask(trigger, '放弃未保存的修改？', '切换后，当前填写的内容会清空。', '放弃并切换', () => open(next, id))
    } else open(next, id)
  }
  reset.onclick = () => ask(reset, '重置表单？', '本次修改将被清空。', '重置', () => open(page, selected))
  form.oninput = event => {
    epoch++
    if (locked) return
    notify()
    if (event.target === address || event.target === entry) {
      note(event.target)
      if (event.target === address) {
        showEndpoint()
        note(entry, current()?.configured && !canKeep() && !entry.value
          ? '地址变更后，请为新地址填写密钥' : '')
      }
    }
    syncActions()
  }
  address.onblur = () => showEndpoint(!!address.value)
  function holdForReview(restricted) {
    locked = true
    entry.value = ''
    syncActions()
    notify(restricted ? '操作受限，已保留待处理。请先人工核对。' : '结果未知，请先核对供应商列表再继续。', true)
    status.scrollIntoView({ block: 'nearest' })
  }
  function setBusy(value) {
    busy = value
    form.setAttribute('aria-busy', String(busy))
    $('.cp-form').disabled = busy || locked || editor.hidden
    use.disabled = busy || locked
    for (const el of all('.cp-row,.cp-toggle,[data-new]')) el.disabled = busy || locked
    host.onBusy?.(busy || locked)
  }

  // Only metadata crosses the preview boundary. The host handles any new value
  // locally at submit time and returns an authoritative, display-only list.
  async function change(operation, data) {
    if (busy || locked) return
    epoch++
    setBusy(true)
    notify('正在处理…')
    try {
      const result = await host.change(operation, data)
      if (disposed) return
      if (result?.state === 'failed') {
        notify(result.message || '操作未完成，填写的内容已保留。请核对后再试。', true)
        return
      }
      if (result?.state !== 'ok' || !Array.isArray(result.profiles) ||
          (operation !== 'remove' && !result.profiles.some(p => p.id === result.id))) {
        holdForReview(result?.state === 'restricted')
        return
      }
      profiles = result.profiles
      open(operation === 'remove' ? 'saved' : 'edit', result.id, false)
      notify({ save: '已保存供应商 · 下次任务生效', remove: '已删除供应商', use: host.useMessage || '已设为当前供应商' }[operation])
    } catch {
      if (!disposed) holdForReview(false)
      return
    } finally {
      if (!disposed) setBusy(false)
    }
    if (!disposed) focusPage()
  }
  remove.onclick = () => {
    if (!current() || current().active) return
    ask(remove, '删除供应商？', '确认删除“' + current().name + '”及其配置？此操作无法撤销。', '删除',
      () => change('remove', { id: selected }))
  }
  use.onclick = () => {
    if (current() && !current().active && !changed()) change('use', { id: selected })
  }
  function revealError(field) {
    field.closest('.cp-field').scrollIntoView({ block: 'nearest' })
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (editor.hidden || busy || locked || submit.disabled) return
    const result = resolve(address.value)
    showEndpoint(true)
    const replace = !!entry.value.trim()
    const missing = !replace && entry.required
    note(entry, missing ? '请粘贴或输入 API 密钥' : '', missing)
    if (result.error || missing) {
      revealError(result.error ? address : entry)
      return
    }
    change('save', {
      id: selected, name: label.value.trim() || result.host, address: result.address,
      effort: level(), model: model.value.trim(), replace
    })
  }
  function clearInput() {
    epoch++
    entry.value = ''
    syncActions()
  }
  window.addEventListener('pagehide', clearInput)
  open('saved', null, false)
  const dispose = () => {
    if (disposed) return
    disposed = true
    root.removeEventListener('pointerdown', outsidePicker)
    window.removeEventListener('pagehide', clearInput)
    clearInput()
    root.replaceChildren()
  }
  dispose.openNew = () => switchTo('new')
  dispose.clearEntry = clearInput
  dispose.isBusy = () => busy
  dispose.isLocked = () => locked
  return dispose
}

// Static reviewed markup from P; no demo records or runtime HTML.
function createCodexProvidersPanel() {
  const template = document.createElement("template")
  template.innerHTML = `<section class="cx-providers" aria-label="API 供应商管理">
  <div class="cp-layout">
    <nav class="cp-rail" aria-label="供应商页面">
      <button type="button" class="cp-toggle" aria-controls="cp-library" aria-current="page">
        <span data-back hidden><i data-icon="back"></i></span>已保存 <span data-count></span>
      </button>
      <button type="button" class="cp-new" data-new aria-controls="cp-editor" aria-current="false"><i data-icon="plus"></i>新增供应商</button>
    </nav>
    <p class="cp-status" role="status" hidden></p>
    <section id="cp-library" aria-label="已保存的供应商">
      <div class="cp-search-box">
        <i data-icon="search"></i>
        <input id="cp-search" type="search" aria-label="搜索名称或地址" placeholder="搜索名称或地址" autocomplete="off">
      </div>
      <div class="cp-list"></div>
    </section>
    <section class="cp-editor" id="cp-editor" aria-labelledby="cp-title" hidden>
      <header class="cp-heading">
        <h2 id="cp-title" tabindex="-1"></h2>
        <span data-active hidden>新窗口默认</span>
        <svg class="cp-routes" viewBox="0 0 112 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M5 20H106M5 5h25c14 0 11 15 25 15s11 15 25 15h26M5 35h25c14 0 11-15 25-15s11-15 25-15h26"/>
          <g fill="var(--ck-surface)">
            <circle cx="5" cy="5" r="3.2"/><circle cx="5" cy="35" r="3.2"/><circle cx="106" cy="20" r="3.2"/>
          </g>
          <g fill="currentColor"><circle cx="5" cy="20" r="3"/><circle cx="106" cy="5" r="3"/><circle cx="106" cy="35" r="3"/></g>
          <circle cx="55" cy="20" r="6" fill="var(--ck-surface)" stroke="var(--ck-accent-strong)" stroke-width="2.5"/>
        </svg>
      </header>
      <form autocomplete="off" novalidate aria-labelledby="cp-title">
        <fieldset class="cp-form">
          <div class="cp-field">
            <label for="cp-address">API 地址</label>
            <div class="cp-entry">
              <i data-icon="globe"></i>
              <input id="cp-address" type="url" inputmode="url" placeholder="https://api.example.com" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" aria-describedby="cp-preview cp-address-note" required>
              <button type="button" data-paste="address" aria-label="粘贴 API 地址"><i data-icon="paste"></i>粘贴</button>
            </div>
            <div id="cp-preview" aria-live="polite"></div>
            <small role="status" id="cp-address-note" hidden></small>
          </div>
          <div class="cp-field">
            <label for="cp-entry">API 密钥 <span data-saved hidden>已设置，留空保留原值</span></label>
            <div class="cp-entry">
              <i data-icon="key"></i>
              <input id="cp-entry" type="text" maxlength="8192" placeholder="粘贴或输入密钥" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" translate="no" aria-describedby="cp-entry-note" required>
              <button type="button" data-paste="entry" aria-label="粘贴 API 密钥"><i data-icon="paste"></i>粘贴</button>
            </div>
            <small role="status" id="cp-entry-note" hidden></small>
          </div>
          <div class="cp-pair">
            <div class="cp-field">
              <label for="cp-name">供应商名称 <span>选填</span></label>
              <input id="cp-name" type="text" maxlength="80" placeholder="默认使用域名" autocomplete="off">
            </div>
            <div class="cp-field">
              <label for="cp-model">模型</label>
              <div class="cp-model-box">
                <input id="cp-model" type="text" maxlength="160" placeholder="沿用当前" autocomplete="off" autocapitalize="none" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="cp-models">
                <button type="button" class="cp-icon" data-pick aria-label="选择模型" aria-haspopup="listbox" aria-controls="cp-models" aria-expanded="false"><i data-icon="down"></i></button>
                <div id="cp-models" role="listbox" tabindex="-1" aria-label="可选模型" hidden></div>
              </div>
              <button type="button" data-refresh-models>刷新模型列表</button>
            </div>
          </div>
          <fieldset class="cp-effort">
            <legend>推理强度</legend>
            <div class="cp-levels"></div>
          </fieldset>
          <footer class="cp-actions">
            <button type="button" data-remove hidden><i data-icon="trash"></i>删除</button>
            <button type="button" data-reset>重置</button>
            <button type="submit" class="cp-primary">保存供应商</button>
          </footer>
        </fieldset>
      </form>
      <button type="button" data-use hidden>设为新窗口默认供应商</button>
      <div data-provider-extras></div>
    </section>
  </div>
  <dialog aria-labelledby="cp-confirm-title" aria-describedby="cp-confirm-text">
    <h3 id="cp-confirm-title"></h3>
    <p id="cp-confirm-text"></p>
    <div><button type="button" data-cancel autofocus>取消</button><button type="button" data-confirm></button></div>
  </dialog>
</section>`
  return template.content.firstElementChild
}
