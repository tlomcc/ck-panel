const assert = require('node:assert/strict')
const resolve = require('../codex-endpoint.js')
const tests = [
  ['https://api.example.com', 'https://api.example.com/v1'],
  ['https://api.example.com/', 'https://api.example.com/v1'],
  ['https://api.example.com////', 'https://api.example.com/v1'],
  [' https://api.example.com/v1  ', 'https://api.example.com/v1'],
  ['https://api.example.com/v1/', 'https://api.example.com/v1'],
  ['https://api.example.com/v1///', 'https://api.example.com/v1'],
  ['https://api.example.com/gateway', 'https://api.example.com/gateway/v1'],
  ['https://api.example.com/a/b/', 'https://api.example.com/a/b/v1'],
  ['http://localhost:8090/adapter/v1', 'http://localhost:8090/adapter/v1'],
  ['https://api.example.com/Adapter/V1/', 'https://api.example.com/Adapter/V1'],
  ['https://api.example.com/chat/v1/models', 'https://api.example.com/chat/v1/models'],
  ['https://api.example.com/v11', 'https://api.example.com/v11/v1'],
  ['https://v1.example.com/alpha-v1', 'https://v1.example.com/alpha-v1/v1'],
  ['https://api.example.com/中文', 'https://api.example.com/%E4%B8%AD%E6%96%87/v1']
]
for (const [input, expected] of tests) {
  const output = resolve(input)
  assert.equal(output.address,expected)
  assert.equal(resolve(output.address).address,expected)
  assert.equal(resolve(output.address).added,false)
}
const invalid = ['', '  ', 'https://', 'foo', 'ftp://demo.example.com', 'https://a b', 'https://example.com/a?q=1', 'https://a.example.com/#top', 'https:////example.com']
for(const input of invalid) assert.ok(resolve(input).error)
console.log('Address checks passed:',tests.length,'valid, including repeat normalization,',invalid.length,'invalid.')
