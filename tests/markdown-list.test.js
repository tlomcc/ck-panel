'use strict';
// Markdown 有序列表的起始序号（2026-08-24 用户报的显示 bug）。
//
// 现象：助手回复里写 1. / 2. / 3.，用户开着「分条」时每一行都会单独成为一条消息、
// 单独走一次 chatRenderMarkdown，于是三条气泡全部显示成 1.。
// 根因不是 CSS，也不是分条逻辑：渲染器的有序列表分支只捕获正文、把作者写的序号扔掉，
// 输出的又是不带 start 的裸 <ol>，浏览器只能从 1 开始编号。
//
// 不变量：<ol> 的编号由源文本里的第一个数字决定；只有它不等于 1 时才写 start=，
// 避免给绝大多数正常列表凭空加属性。
const assert=require('assert');
const fs=require('fs');
const vm=require('vm');

const source=fs.readFileSync(require.resolve('../script.js'),'utf8');

function extractFunction(name){
  let start=source.indexOf(`function ${name}(`);
  assert(start>=0,`missing function ${name}`);
  if(source.slice(Math.max(0,start-6),start)==='async ')start-=6;
  const brace=source.indexOf('{',start);
  let depth=0;
  for(let index=brace;index<source.length;index++){
    if(source[index]==='{')depth++;
    if(source[index]==='}'&&--depth===0)return source.slice(start,index+1);
  }
  throw new Error(`unterminated function ${name}`);
}

const context={console};
vm.createContext(context);
['chatEsc','chatMdInline','chatCodeBlock','chatSplitRow','chatIsMarkdownTableSeparator','chatIsMarkdownTableStart','chatRenderMarkdown']
  .forEach(name=>vm.runInContext(extractFunction(name),context));
const md=context.chatRenderMarkdown;

function testFirstNumberDecidesTheStart(){
  assert.strictEqual(md('1. 第一步'),'<ol><li>第一步</li></ol>',
    '从 1 开始的列表不该被加上多余的 start');
  assert.strictEqual(md('2. 第二步'),'<ol start="2"><li>第二步</li></ol>',
    '单独一条 2. 必须带 start=2，否则分条后显示成 1.');
  assert.strictEqual(md('10. 第十步'),'<ol start="10"><li>第十步</li></ol>','两位数序号也要保留');
}

function testSplitRepliesKeepCountingUp(){
  // 分条模式下的真实形状：一行一条消息，各自渲染一次。
  const bubbles=['1. 先看日志','2. 再看配置','3. 最后重启'].map(md);
  assert.deepStrictEqual(bubbles,[
    '<ol><li>先看日志</li></ol>',
    '<ol start="2"><li>再看配置</li></ol>',
    '<ol start="3"><li>最后重启</li></ol>',
  ],'三条气泡的序号必须是 1/2/3，不能全是 1');
}

function testWholeReplyModeUnchanged(){
  assert.strictEqual(md('1. 甲\n2. 乙\n3. 丙'),
    '<ol><li>甲</li><li>乙</li><li>丙</li></ol>',
    '整段模式仍然合成一个 <ol>，行为不变');
  // 不是从 1 起头的整段列表同样要认起始序号。
  assert.strictEqual(md('4. 丁\n5. 戊'),'<ol start="4"><li>丁</li><li>戊</li></ol>');
}

function testUnorderedListIsUntouched(){
  assert.strictEqual(md('- 甲\n- 乙'),'<ul><li>甲</li><li>乙</li></ul>','无序列表不该出现 start');
  assert.strictEqual(md('* 甲'),'<ul><li>甲</li></ul>');
  assert.ok(md('- 甲').indexOf('start=')<0);
}

function testInlineMarkupSurvives(){
  assert.strictEqual(md('2. **加粗**的一步'),
    '<ol start="2"><li><strong>加粗</strong>的一步</li></ol>',
    '换了捕获组之后正文仍然要走行内渲染');
  // 序号后面带正文里自己的点号，不能被误切。
  assert.strictEqual(md('3. 版本 1.2.3 已发布'),
    '<ol start="3"><li>版本 1.2.3 已发布</li></ol>');
}

function testListStillEndsTheParagraph(){
  const html=md('先说一句\n2. 第二步');
  assert.ok(html.indexOf('<p>先说一句</p>')===0,'列表前面的段落照旧独立成 <p>');
  assert.ok(/<ol start="2">/.test(html),'紧跟其后的列表仍然认起始序号');
}

function testNoCssCounterHack(){
  // 修法必须是 <ol start>，不是 CSS counter：counter 方案没法表达"这一条从第几号开始"。
  const render=extractFunction('chatRenderMarkdown');
  assert.ok(/startAttr/.test(render),'有序列表必须显式算出 start 属性');
  assert.ok(/parseInt\(im\[1\],10\)/.test(render),'起始序号要从源文本第一项的数字取');
}

function testProseBreaksPreserveInlineFormatting(){
  const html=md('**第一行\n第二行**\n`原样 <code>`\n\n下一段');
  assert.ok(/<strong>第一行<span[^>]*><br><\/span>第二行<\/strong>/.test(html),
    '原始换行必须保留，同时不能打断跨行加粗');
  assert.ok(html.includes('<code>原样 &lt;code&gt;</code>'),
    '行内代码应恢复为代码标签，不能遗留不可见的占位符');
  assert.strictEqual((html.match(/<p>/g)||[]).length,2,'空行仍然分隔两个段落');
  assert.ok(!/[\x00\x01]/.test(html),'行内代码占位符不能进入显示正文');
  assert.strictEqual(md('```text\n第一行\n第二行\n```'),
    context.chatCodeBlock('text','第一行\n第二行'),'代码块中的换行不得加正文间距');
}

testFirstNumberDecidesTheStart();
testSplitRepliesKeepCountingUp();
testWholeReplyModeUnchanged();
testUnorderedListIsUntouched();
testInlineMarkupSurvives();
testListStillEndsTheParagraph();
testNoCssCounterHack();
testProseBreaksPreserveInlineFormatting();

function testTableImmediatelyAfterParagraph(){
  const html=md('给你整理如下：\n| 项目 | 结果 |\n| --- | --- |\n| 状态 | 正常 |');
  assert.ok(html.includes('<p>给你整理如下：</p>'),'表格前无空行的段落应独立成 <p>');
  assert.ok(html.includes('<table><thead><tr><th>项目</th><th>结果</th></tr></thead><tbody><tr><td>状态</td><td>正常</td></tr></tbody></table>'),
    '紧跟在段落后的表格不能被吞进 <p>，必须渲染为 <table>');
  const compact=md('|A|B|\n|-|-|\n|1|2|');
  assert.ok(compact.includes('<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>'),
    '单短横线分隔行也应渲染为 <table>');
  const single=md('| 项 |\n| --- |\n| 一 |');
  assert.ok(single.includes('<table><thead><tr><th>项</th></tr></thead><tbody><tr><td>一</td></tr></tbody></table>'),
    '单列带外框表格应渲染为 <table>');
}
testTableImmediatelyAfterParagraph();
console.log('markdown list tests: OK');
