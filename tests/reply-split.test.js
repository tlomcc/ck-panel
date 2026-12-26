const assert=require('assert');
const fs=require('fs');
const vm=require('vm');

const source=fs.readFileSync(require.resolve('../script.js'),'utf8');

function extractFunction(name){
  const start=source.indexOf(`function ${name}(`);
  assert(start>=0,`missing function ${name}`);
  const brace=source.indexOf('{',start);
  let depth=0;
  for(let index=brace;index<source.length;index++){
    if(source[index]==='{')depth++;
    if(source[index]==='}'&&--depth===0)return source.slice(start,index+1);
  }
  throw new Error(`unterminated function ${name}`);
}

function extractVar(name){
  const re=new RegExp(`^var ${name}=.*?;$`,'m');
  const hit=source.match(re);
  assert(hit,`missing var ${name}`);
  return hit[0];
}

const context={console};
vm.createContext(context);
vm.runInContext(extractVar('CHAT_AUTO_WHOLE_REPLY_CHARS'),context);
vm.runInContext(extractVar('CHAT_AUTO_WHOLE_REPLY_LINES'),context);
['CHAT_THINKING_TAG_NAME','CHAT_THINKING_OPEN_SRC','CHAT_THINKING_CLOSE_SRC',
 'CHAT_THINKING_TAG_RE','CHAT_THINKING_OPEN_RE','CHAT_THINKING_CLOSE_RE',
 'CHAT_THINKING_CLOSE_SPLIT_RE','CHAT_THINKING_OPEN_TO_END_RE','CHAT_THINKING_TAG_CLEAN_RE']
  .forEach(name=>vm.runInContext(extractVar(name),context));
['chatSplitThinkingText','chatLooksLikePartialThinkingTag','chatSplitOutsideCodeBlocks',
 'chatHasUnclosedCodeBlock','chatNaturalUnits','chatJoinNaturalUnits',
 'chatIsMarkdownTableSeparator','chatIsMarkdownTableStart','chatHasMarkdownTable',
 'chatNormalizeReplySplitMode','chatNextReplySplitMode','chatReplySplitModeLabel','chatShouldSplitAssistantReply',
 'chatSplitAssistantReplies','chatStreamingAssistantPreviewText']
  .forEach(name=>vm.runInContext(extractFunction(name),context));

// vm 里造出来的数组原型和宿主不同，deepStrictEqual 会因为跨 realm 直接判不等，
// 所以统一摊回宿主数组再断言。
const split=(text,mode)=>[...context.chatSplitAssistantReplies(text,mode)];

// ---------------------------------------------------------------------------
// 一个回车就是一条：条数只由小克的换行决定
// ---------------------------------------------------------------------------
function testOneNewlineOneBubble(){
  assert.deepStrictEqual(split('第一句\n第二句\n第三句'),['第一句','第二句','第三句'],
    '单个换行就要分条，不再看字数够不够');

  assert.deepStrictEqual(split('第一段\n\n第二段'),['第一段','第二段'],
    '空行和单换行一样，只算一个分隔');

  assert.deepStrictEqual(split('第一段\n\n\n\n第二段'),['第一段','第二段'],
    '连续空行不会多切出空条');

  assert.deepStrictEqual(split('好的'),['好的'],'没有换行就只有一条');
  assert.deepStrictEqual(split('  \n\n  '),[],'纯空白不产生任何气泡');
}

// ---------------------------------------------------------------------------
// 确定性：同一段文本必须永远切成同样的结果（旧版用 Math.random 决定条数）
// ---------------------------------------------------------------------------
function testDeterministic(){
  const long='第'+'一'.repeat(120)+'句。\n第'+'二'.repeat(200)+'句。\n第三句。\n第四句。';
  const first=split(long);
  for(let i=0;i<200;i++){
    assert.deepStrictEqual(split(long),first,'同一段回复每次都要切成完全一样的条数和内容');
  }
  assert.strictEqual(first.length,4,'四行就是四条，和长度无关');

  assert(!/Math\.random/.test(extractFunction('chatSplitAssistantReplies')),'分条逻辑里不许再出现随机数');
  assert(!/Math\.random/.test(extractFunction('chatNaturalUnits')),'切分单元里不许再出现随机数');
}

// ---------------------------------------------------------------------------
// 长度不再影响分条：长短文本用同样的规则
// ---------------------------------------------------------------------------
function testLengthDoesNotMatter(){
  assert.deepStrictEqual(split('嗯\n好'),['嗯','好'],'很短也照样按回车分');

  const oneLongLine='啊'.repeat(1200);
  assert.deepStrictEqual(split(oneLongLine),[oneLongLine],
    '没有回车的长文本保持一条，不再被句号或逗号硬切');

  const manyLines=Array.from({length:20},(_,i)=>'第'+(i+1)+'行').join('\n');
  assert.strictEqual(split(manyLines).length,20,'二十行就是二十条，没有条数上限');
}

// ---------------------------------------------------------------------------
// 内容不能被吞掉或粘连：拼回去必须还原
// ---------------------------------------------------------------------------
function testNoContentLossOrGluing(){
  const text='今天天气不错\n我们出去走走吧\n- 带伞\n- 带水\n最后一句';
  const parts=split(text);
  assert.deepStrictEqual(parts,['今天天气不错','我们出去走走吧','- 带伞','- 带水','最后一句']);
  assert.strictEqual(parts.join('\n'),text,'逐条拼回去要和原文一致');

  const listAndText='1. 第一步\n2. 第二步\n接着说点别的';
  assert.deepStrictEqual(split(listAndText),['1. 第一步','2. 第二步','接着说点别的'],
    '列表项和后面的正文不会被无分隔符粘成一长条');
}

// ---------------------------------------------------------------------------
// 代码块：闭合的整块走一条，未闭合的整段不分
// ---------------------------------------------------------------------------
function testCodeBlocks(){
  const withCode='先看这段代码\n```js\nconst a=1;\nconst b=2;\n```\n跑一下就知道了';
  const parts=split(withCode);
  assert.strictEqual(parts.length,3,'代码块整体算一条');
  assert.strictEqual(parts[0],'先看这段代码');
  assert.strictEqual(parts[1],'```js\nconst a=1;\nconst b=2;\n```','代码块内部的换行不许拆条');
  assert.strictEqual(parts[2],'跑一下就知道了');

  const unclosed='看这里\n```js\nconst a=1;';
  assert.deepStrictEqual(split(unclosed),[unclosed],'围栏没闭合时整段发一条，避免半截代码块');
}

// ---------------------------------------------------------------------------
// 开关与思考块
// ---------------------------------------------------------------------------
function testToggleAndThinking(){
  const text='第一句\n第二句';
  assert.deepStrictEqual(split(text,false),[text],'整段模式原样发一条');

  const thinking='<think>先想一下</think>第一句\n第二句';
  const parts=split(thinking);
  assert.strictEqual(parts.length,2,'思考块不产生额外气泡');
  assert(parts[0].indexOf('<ck_thinking>')===0,'思考内容挂在第一条上');
  assert(parts[0].indexOf('先想一下')>0);
  assert(parts[0].endsWith('第一句'));
  assert.strictEqual(parts[1],'第二句');

  const onlyThinking='<think>只有思考</think>';
  assert.deepStrictEqual(split(onlyThinking),[onlyThinking],'只有思考没正文时保持原文一条');
}

// ---------------------------------------------------------------------------
// 流式预览：先显示第一条，和最终第一个气泡一致
// ---------------------------------------------------------------------------
function testStreamingPreview(){
  const text='第一句话\n第二句话\n第三句话';
  assert.strictEqual(context.chatStreamingAssistantPreviewText(text),'第一句话',
    '流式阶段只预览第一条，和落定后的第一个气泡对得上');
  assert.strictEqual(context.chatStreamingAssistantPreviewText('还没换行的半句'),'还没换行的半句');
  assert.strictEqual(context.chatStreamingAssistantPreviewText(''),'');
  assert.strictEqual(context.chatStreamingAssistantPreviewText('第一句\n第二句').split('\n').length,1,
    '预览不会把后面的条数提前泄漏出来');
}

function testWholeReplyStreamsImmediately(){
  context.chatRenderAssistantContent=(text)=>text;
  vm.runInContext(extractFunction('chatRenderStreamingAssistantContent'),context);
  assert.strictEqual(context.chatRenderStreamingAssistantContent('第一字',[],'',false,false),'第一字');
  assert.strictEqual(context.chatRenderStreamingAssistantContent('第一段\n第二段',[],'',false,false),'第一段\n第二段');
}

function testAutoThresholdExcludesPunctuation(){
  const short='甲'.repeat(74)+'，。！？；：“”「」（）……—\n'+'乙'.repeat(75);
  assert.strictEqual(split(short,'auto').length,2,'149字加标点和换行仍须分段');
  assert.deepStrictEqual(split(short+'丙','auto'),[short+'丙'],'恰好150字须整段，保留全部标点和换行');
  assert.deepStrictEqual(split(short+'丙丁','auto'),[short+'丙丁'],'超过150字须整段');
  assert.strictEqual(split(short+'丙丁',true).length,2,'手动分段不受自动门槛影响');
  assert.deepStrictEqual(split('甲\n乙',false),['甲\n乙'],'手动整段不受自动门槛影响');
  const padded='甲\n'+'乙'.repeat(148)+' \t\n'+',.!?:;()[]{}<>/\\_`~@#$%^&*+-=|'.repeat(30);
  assert.strictEqual(context.chatShouldSplitAssistantReply(padded,'auto'),true,'空白、ASCII标点和符号不计入字数');
}

function testAutoCountsTextCharactersOnly(){
  const mixed='文'.repeat(49)+'\n'+'A'.repeat(50)+'7'.repeat(50);
  assert.strictEqual(split(mixed,'auto').length,2,'字母与数字各按一字累计，共149字');
  assert.deepStrictEqual(split(mixed+'界','auto'),[mixed+'界']);
  const unicode='𠮷'.repeat(74)+'\n'+'好'.repeat(75);
  assert.strictEqual(split(unicode,'auto').length,2,'补充平面汉字不能按两个UTF-16码元计数');
  assert.deepStrictEqual(split(unicode+'好','auto'),[unicode+'好']);
  const thinking='<think>'+'想'.repeat(500)+'</think>';
  assert.strictEqual(split(thinking+mixed,'auto').length,2,'思考内容不计入正文门槛');
  assert.deepStrictEqual(split(thinking+mixed+'界','auto'),[thinking+mixed+'界'],'合并保留完整思考和正文');
}

function testThreeModeCycleAndLegacy(){
  assert.strictEqual(context.chatNormalizeReplySplitMode(true),true);
  assert.strictEqual(context.chatNormalizeReplySplitMode(false),false);
  assert.strictEqual(context.chatNormalizeReplySplitMode('auto'),'auto');
  assert.strictEqual(context.chatNormalizeReplySplitMode(undefined),true,'旧存档无字段仍默认分段');
  let mode=true;
  const labels=[];
  for(let i=0;i<4;i++){
    labels.push(context.chatReplySplitModeLabel(mode));
    mode=context.chatNextReplySplitMode(mode);
  }
  assert.deepStrictEqual(labels,['分段','自动','整段','分段']);
}

function testAutoStreamingPreview(){
  context.chatRenderAssistantContent=(text)=>text;
  vm.runInContext(extractFunction('chatRenderStreamingAssistantContent'),context);
  const short='甲'.repeat(74)+'。\n'+'乙'.repeat(75)+'！';
  const render=text=>context.chatRenderStreamingAssistantContent(text,[],'思'.repeat(500),true,'auto');
  assert.strictEqual(render(short),'甲'.repeat(74)+'。');
  assert.strictEqual(render(short+'丙'),short+'丙','第150个正文字到达后显示完整正文');
  assert.strictEqual(render('<think>'+'想'.repeat(500)+'</think>'+short),'甲'.repeat(74)+'。');
}

testOneNewlineOneBubble();
testDeterministic();
testLengthDoesNotMatter();
testNoContentLossOrGluing();
testCodeBlocks();
testToggleAndThinking();
testStreamingPreview();
testWholeReplyStreamsImmediately();
testAutoThresholdExcludesPunctuation();
testAutoCountsTextCharactersOnly();
testThreeModeCycleAndLegacy();
testAutoStreamingPreview();

function testTableForcesWholeReply(){
  const shortTable='给你看下：\n| 项目 | 值 |\n| --- | --- |\n| A | 1 |';
  assert.deepStrictEqual(split(shortTable,true),[shortTable],'分段模式下含表格必须整段，不能分段');
  assert.deepStrictEqual(split(shortTable,'auto'),[shortTable],'自动模式下含短表格必须整段，不受150字门槛限制');
  assert.deepStrictEqual(split(shortTable,false),[shortTable],'整段模式下含表格保持整段');
  assert.deepStrictEqual(split(shortTable),[shortTable],'默认分段模式含表格同样整段');

  const compact='结果：\n|A|B|\n|-|-|\n|1|2|\n结束';
  assert.deepStrictEqual(split(compact,true),[compact],'紧凑单短横线表格必须整段');
  assert.deepStrictEqual(split(compact,'auto'),[compact]);

  const borderless='对比：\n项 | 值\n--- | ---\n甲 | 1';
  assert.deepStrictEqual(split(borderless,true),[borderless],'无外框竖线的 GFM 表格必须整段');

  const singleCol='清单：\n| 待办 |\n| --- |\n| 买菜 |';
  assert.deepStrictEqual(split(singleCol,true),[singleCol],'单列带外框表格必须整段');

  const aligned='| 左 | 中 | 右 |\n| :--- | :---: | ---: |\n| 1 | 2 | 3 |';
  assert.deepStrictEqual(split(aligned,'auto'),[aligned],'带对齐符的表格必须整段');

  const quoted='说明：\n> | 列1 | 列2 |\n> | --- | --- |\n> | 1 | 2 |';
  assert.deepStrictEqual(split(quoted,true),[quoted],'引用块内的表格必须整段');

  const streamHeaderOnly='先看表：\n| 项 | 值 |\n| --- | --- |';
  assert.strictEqual(context.chatShouldSplitAssistantReply(streamHeaderOnly,true),false,'流式刚吐出表头与分隔行即应整段');
  assert.strictEqual(context.chatShouldSplitAssistantReply(streamHeaderOnly,'auto'),false);

  context.chatRenderAssistantContent=(text)=>text;
  vm.runInContext(extractFunction('chatRenderStreamingAssistantContent'),context);
  assert.strictEqual(context.chatRenderStreamingAssistantContent(shortTable,[],'',false,true),shortTable,'流式预览检测到表格时须整段显示');
  assert.strictEqual(context.chatRenderStreamingAssistantContent(shortTable,[],'',false,'auto'),shortTable);
}

function testTableDetectionAvoidsFalsePositives(){
  const fenced='示例：\n```markdown\n| 列1 | 列2 |\n| --- | --- |\n| 1 | 2 |\n```\n结束';
  assert.strictEqual(context.chatHasMarkdownTable(fenced),false,'围栏代码块中的表格示例不触发整段');
  assert.strictEqual(split(fenced,true).length,3,'代码块外部仍按原规则分条');

  const tildeFenced='示例：\n~~~md\n| 列1 | 列2 |\n| --- | --- |\n~~~\n下一句';
  assert.strictEqual(context.chatHasMarkdownTable(tildeFenced),false,'波浪线围栏中的表格不触发整段');

  const plainPipes='选项 A | 选项 B\n普通第二行';
  assert.strictEqual(context.chatHasMarkdownTable(plainPipes),false,'普通含竖线文本不误判为表格');
  assert.strictEqual(split(plainPipes,true).length,2);

  const hrAfterPipe='选项 A | 选项 B\n---\n第三行';
  assert.strictEqual(context.chatHasMarkdownTable(hrAfterPipe),false,'不含竖线的水平分隔线不误判为表格');
  assert.strictEqual(split(hrAfterPipe,true).length,3);

  const danglingPipe='左 | 右\n- |\n下一行';
  assert.strictEqual(context.chatHasMarkdownTable(danglingPipe),false,'仅单边竖线不误判为表格分隔行');

  const tableOnlyInThinking='<think>| 列1 | 列2 |\n| --- | --- |\n| 1 | 2 |</think>第一句\n第二句';
  assert.strictEqual(split(tableOnlyInThinking,true).length,2,'仅思考块内出现表格不影响正文分段');
  assert.strictEqual(split(tableOnlyInThinking,'auto').length,2);
}

testTableForcesWholeReply();
testTableDetectionAvoidsFalsePositives();

console.log('reply-split tests: 14 cases OK');
