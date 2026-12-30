/* Only the base address belongs here. Preserve any gateway prefix and a supplied v1. */
(function (scope) {
  function resolveEndpoint(input) {
    const value = input.trim()
    if (!value) return { error: '请填写 API 地址' }
    let url
    try {
      url = new URL(value)
    } catch {
      return { error: '请输入完整地址，例如 https://api.example.com' }
    }
    if (!/^https?:\/\/[^/\\\s]/i.test(value) || /[\\\s]/.test(value) || !url.hostname) {
      return { error: '请使用以 https:// 或 http:// 开头的完整地址' }
    }
    if (url.username || url.password || /[?#]/.test(value)) {
      return { error: '请只填写基础地址，去掉登录信息、查询参数和片段' }
    }
    const path = url.pathname.replace(/\/+$/, '')
    const added = !/\/v1(?:\/|$)/i.test(path)
    url.pathname = added ? path + '/v1' : path
    return { address: url.href, host: url.hostname, added }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = resolveEndpoint
  else scope.resolveCodexEndpoint = resolveEndpoint
})(globalThis)
