/*
原作者 © 2026 calycoris-star · This Second（这一秒）
项目地址 https://github.com/calycoris-star/this-second
灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
禁止商用及售卖。分发条件见 LICENSE.md。
*/
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createTurn, createPresence, phrase, cleanProgress, splitProgress, withProgressNote} from '../this-second.mjs'

function setup(startedAt = 100) {
  const turn = createTurn({turnId:'t', startedAt})
  const send = (type, fields={}) => turn.dispatch({turnId:'t',type,...fields})
  return {send, view:turn.view}
}
const call = {id:'a',at:120,action:'读书架',target:'旅行'}
test('词库：称呼、附件、时段、过渡、空词库回退',()=>{
  const words={called:['{name}!'],photo:['图'],voice:['音'],morning:['早'],night:['晚'],between:['停']}
  for(const [ctx,expected] of [[{called:true,name:'墨'},'墨!'],[{kind:'photo'},'图'],[{kind:'voice'},'音'],[{hour:8},'早'],[{hour:22},'晚'],[{between:true,called:true},'停']])
    assert.equal(phrase(ctx,words),expected)
  assert.equal(phrase({seed:'a'},{waiting:[]}),phrase({seed:'a'}))
})
test('日常聊天不产生工具，首字时间只算一次',()=>{
  const {send,view}=setup()
  send('text.first',{at:900})
  assert.equal(send('text.first',{at:1200}),false)
  send('turn.end',{status:'ok',at:1500})
  assert.equal(view().waitMs,800)
  assert.equal(view().phrase,'')
  assert.equal(view().count,0)
})
test('同类工具并行且倒序结束，小结按到达顺序回看',()=>{
  const {send,view}=setup()
  send('tool.start',call)
  send('note',{id:'n',text:'已找到目录。'})
  send('tool.start',{...call,id:'b',at:130,target:'自然'})
  assert.equal(view().running.length,2)
  send('tool.end',{id:'b',status:'ok',at:150,summary:'两本'})
  send('tool.end',{id:'a',status:'failed',at:200})
  assert.equal(view().note,'已找到目录。')
  send('turn.end',{status:'ok'})
  assert.equal(view().note,'')
  assert.deepEqual(view().timeline.map(x=>x.id),['a','n','b'])
  assert.deepEqual(view().timeline.map(x=>x.durationMs),[80,undefined,20])
  assert.equal(view().timeline[0].status,'failed')
  assert.equal(view().timeline[2].summary,'两本')
})
test('小结跟随紧接的一步，换到下一步时只在回看里保留',()=>{
  const {send,view}=setup()
  send('tool.start',call)
  send('tool.end',{id:'a',status:'ok'})
  send('note',{id:'n',text:'我再看看市集几点收摊。'})
  send('tool.start',{id:'b',action:'查看活动'})
  assert.equal(view().note,'我再看看市集几点收摊。')
  send('tool.end',{id:'b',status:'ok'})
  send('tool.start',{id:'c',action:'查询路线'})
  assert.equal(view().note,'')
  assert.equal(view().count,3)
  assert.deepEqual(view().timeline.map(x=>x.id),['a','n','b','c'])
  send('note',{id:'next',text:'路线查到了。'})
  assert.equal(view().note,'路线查到了。')
  send('turn.end',{status:'ok'})
  assert.equal(view().note,'')
  assert.deepEqual(view().timeline.filter(e=>e.type==='note').map(e=>e.id),['n','next'])
})
test('错误轮次、无效事件、重复回调不改记录',()=>{
  const {send,view}=setup()
  assert.equal(send('tool.start',{...call,turnId:'other'}),false)
  assert.equal(send('tool.end',{id:'a',status:'ok'}),false)
  assert.equal(send('note',{id:'n',text:'  '}),false)
  for(const [k,v] of [['tool.start',call],['note',{id:'n',text:'稍等'}],['tool.end',{id:'a',status:'ok'}]]){
    assert.equal(send(k,v),true)
    assert.equal(send(k,v),false)
  }
  assert.equal(view().count,1)
  assert.equal(view().timeline.length,2)
})
test('已取消和缺失回执分开显示，收尾后不再接收事件',()=>{
  const {send,view}=setup()
  send('tool.start',call)
  send('tool.start',{...call,id:'b'})
  send('tool.end',{id:'b',status:'cancelled'})
  send('turn.end',{status:'cancelled'})
  assert.equal(send('tool.end',{id:'a',status:'ok'}),false)
  assert.deepEqual(view().timeline.map(x=>x.status),['unknown','cancelled'])
  assert.equal(view().running.length,0)
  assert.equal(view().waitMs,null)
})
test('正文后仍可追加小结，复制视图不会改动源数据',()=>{
  const {send,view}=setup()
  send('text.first',{at:250})
  send('note',{id:'n',text:'查到了'})
  view().timeline[0].text='改写'
  send('tool.start',call)
  assert.equal(view().timeline[0].text,'查到了')
  assert.equal(view().waitMs,150)
  assert.equal(view().phrase,'')
  assert.equal(view().note,'查到了')
})
test('缺失或逆序时间保留 null，不收集额外字段',()=>{
  const {send,view}=setup(null)
  send('tool.start',{...call,args:'SECRET'})
  send('tool.end',{id:'a',status:'ok',at:10,raw:'SECRET'})
  send('text.first',{at:250,body:'SECRET'})
  assert.equal(view().timeline[0].durationMs,null)
  assert.equal(view().waitMs,null)
  assert.ok(!JSON.stringify(view()).includes('SECRET'))
})
test('公开事件按原顺序重放后视图一致',()=>{
  const events=[['tool.start',call],['note',{id:'n',text:'继续核对'}],['tool.end',{id:'a',at:300,status:'ok'}],['turn.end',{status:'ok'}]]
  const a=setup(), b=setup()
  for(const e of events)a.send(...e)
  for(const e of JSON.parse(JSON.stringify(events)))b.send(...e)
  assert.deepEqual(a.view(),b.view())
})
test('心情局部更新、去重、清空、拒绝过旧写入、限制历史',()=>{
  const p=createPresence({limit:1,clock:()=>4})
  p.update({mood:'开心',expression:'🍊',status:'晚霞'},1)
  p.update({expression:'🌙'},2)
  assert.equal(p.update({expression:'🌙'},3),false)
  assert.equal(p.update({status:'旧值'},1),false)
  p.update({status:null},4)
  assert.deepEqual(p.view().current,{mood:'开心',expression:'🌙',status:'',at:4})
  assert.deepEqual(p.view().history.map(x=>x.status),['晚霞'])
  const q=createPresence({limit:0,clock:()=>4})
  q.update({status:'1'},1);q.update({status:'2'},2)
  assert.deepEqual(q.view().history,[])
})
test('离线试玩和模块使用同一份代码',()=>{
  const file=name=>readFileSync(new URL(name,import.meta.url),'utf8')
  const core=['common','phrase','progress','turn','presence'].map(name=>
    file('../src/'+name+'.mjs').split('\n/*\n原作者')[0].replace(/^import .*\n/gm,'').replace(/^export /gm,'')
  ).join('')
  assert.ok(file('../index.html').includes(core))
})
test('断线重放不重复计数，失败后用新轮次重试',()=>{
  const {send,view}=setup()
  for(let i=0;i<2;i++){
    assert.equal(send('tool.start',call),i===0)
    assert.equal(send('note',{id:'n',text:'正在核对书名。',at:130}),i===0)
  }
  send('tool.end',{id:'a',status:'failed',at:150})
  send('turn.end',{status:'failed',at:160})
  assert.equal(view().count,1)
  assert.equal(view().timeline.length,2)
  assert.equal(view().timeline[0].status,'failed')
  const next=createTurn({turnId:'new',startedAt:170})
  assert.equal(next.dispatch({turnId:'t',type:'text.first',at:180}),false)
  assert.equal(next.view().hasText,false)
})

test('可选进度只添加到模型侧，原始参数和普通 note 不受影响',()=>{
  const schema={type:'object',properties:{note:{type:'string'}},required:['note'],additionalProperties:false}
  const model=withProgressNote(schema)
  assert.equal(model.properties.progress_note.type,'string')
  assert.deepEqual(model.required,['note'])
  assert.equal(model.additionalProperties,false)
  assert.ok(!Object.hasOwn(schema.properties,'progress_note'))
  for (const invalid of [model,{...schema,strict:true},{...schema,type:'array'},{...schema,oneOf:[]}])
    assert.throws(()=>withProgressNote(invalid),TypeError)
  const input=Object.freeze({note:'原字段',progress_note:'  我查到一条，\n再核对一下。 '})
  assert.deepEqual(splitProgress(input),{args:{note:'原字段'},note:'我查到一条， 再核对一下。'})
  assert.deepEqual(splitProgress({note:'原字段'}),{args:{note:'原字段'},note:''})
  assert.throws(()=>splitProgress(null),TypeError)
})

test('小结不在 30 字截断，超过 120 个码点整句省略',()=>{
  for(const n of [31,120,121]) {
    const line='🌙'.repeat(n)
    assert.equal(cleanProgress(line),n>120?'':line)
  }
  assert.equal(cleanProgress('再看看 12/30 的日程。'),'再看看 12/30 的日程。')
})

test('不安全或无效的小结整句丢弃，工具参数和计数保留',()=>{
  for(const progress_note of [null,[],42,'','\u200b','打开https://example.org','路径/文档/海报',
    'C:\\资料\\今天','查查说明.md','查查x/demo','重试 TOKEN: abc','{"a":1}','给你看 code=abc',
    '<b>标签</b>','我在核对 /tmp/路径','这次是ＡＰＩ＿ＫＥＹ＝x']) {
    const {args,note}=splitProgress({ok:true,progress_note})
    assert.deepEqual(args,{ok:true})
    assert.equal(note,'')
    const {send,view}=setup()
    assert.equal(send('note',{id:'n',text:progress_note}),false)
    assert.ok(send('tool.start',{...call,note:progress_note}))
    assert.equal(view().timeline.length,1)
    assert.equal(view().note,'')
  }
})

test('同一轮两种小结来源共用去重，切步和首字清空，重放幂等',()=>{
  const {send,view}=setup()
  send('tool.start',{...call,note:'翻到了，去核对。'})
  assert.equal(view().note,'翻到了，去核对。')
  assert.equal(send('tool.start',{...call,note:'乱序消息'}),false)
  send('tool.start',{...call,id:'b',note:'翻到了， 去核对！'})
  assert.equal(view().note,'')
  assert.equal(send('note',{id:'n',text:'翻到了，去核对'}),false)
  send('tool.start',{...call,id:'c',note:'看看第二本。'})
  send('text.first',{at:180})
  assert.equal(view().note,'')
  send('turn.end',{status:'ok'})
  assert.equal(view().count,3)
  assert.deepEqual(view().timeline.map(r=>r.type),['note','tool','tool','note','tool'])
  assert.ok(setup().send('note',{id:'n',text:'翻到了，去核对。'}))
})

test('准备步骤不抢占当前动作，仍能看到小结、用时和结果，异常不弱化',()=>{
  for(const status of ['ok','failed','cancelled','unknown']){
    const {send,view}=setup()
    send('tool.start',{...call,tool:'tool_discover',note:'找到一种新办法。'})
    assert.equal(view().visibleRunning.length,0)
    assert.equal(view().running.length,1)
    assert.equal(view().note,'找到一种新办法。')
    send('tool.start',{...call,id:'b',quiet:true})
    assert.equal(view().note,'')
    if(status!=='unknown')send('tool.end',{id:'a',status,at:220,summary:'回执'})
    send('turn.end',{status:'ok'})
    const row=view().timeline[1]
    assert.equal(row.quiet,status==='ok')
    assert.equal(row.status,status)
    assert.equal(row.durationMs,status==='unknown'?null:100)
    assert.equal(row.summary,status==='unknown'?'':'回执')
    assert.equal(view().count,2)
  }
})

test('仓库别名按完整标识匹配，匿名编号本轮稳定，原名不进入视图',()=>{
  const t=createTurn({turnId:'t',aliases:{'group/web':'网站'}})
  for (const [i,repo] of ['GROUP/Web','hidden/web','hidden/mini','HIDDEN/WEB'].entries())
    t.dispatch({turnId:'t',type:'tool.start',id:String(i),repo,action:'检查',target:repo})
  assert.deepEqual(t.view().timeline.map(r=>r.target),['网站','仓库 1','仓库 2','仓库 1'])
  assert.doesNotMatch(JSON.stringify(t.view()),/hidden|group/i)
})

test('顶栏只看十条，只读工具按版本翻页，新增状态不导致跨页重复',()=>{
  const p=createPresence({clock:()=>10})
  for(let i=1;i<=12;i++)p.update({status:String(i),body:'不应保存'})
  const tool=p.historyTool()
  assert.equal(tool.name,'presence_history')
  assert.equal(p.recent().length,10)
  assert.equal(p.recent()[0].status,'12')
  const page=tool.execute()
  assert.equal(page.items.length,10)
  assert.equal(page.has_more,true)
  assert.doesNotMatch(JSON.stringify(page),/不应保存/)
  page.items[0].status='改写'
  assert.equal(p.view().current.status,'12')
  p.update({status:'13'})
  const last=tool.execute({before_revision:page.next_before_revision})
  assert.deepEqual(last.items.map(r=>r.status),['2','1'])
  assert.equal(last.next_before_revision,null)
  assert.equal(last.has_more,false)
  assert.equal(p.view().history.length,12)
  assert.equal(createPresence().historyTool().execute().items.length,0)
})

test('72 小时边界按读取时钟滚动，过期的当前状态只在顶栏保留',()=>{
  let now=0
  const p=createPresence({clock:()=>now})
  p.update({status:'一'})
  now=1
  p.update({status:'二'})
  now=72*3600000
  assert.equal(p.recent().length,2)
  now++
  assert.equal(p.view().history.length,0)
  now++
  assert.equal(p.historyTool().execute().items.length,0)
  assert.equal(p.recent()[0].status,'二')
  p.update({status:null})
  assert.deepEqual(p.recent(),[])
})

test('预览按内容去重，历史保留真实变化，拒绝越界与写操作',()=>{
  const p=createPresence()
  for(const mood of ['期待','认真','期待'])p.update({mood})
  assert.deepEqual(p.recent().map(r=>r.mood),['期待','认真'])
  const before=p.view()
  for(const bad of [{limit:0},{limit:101},{limit:'2'},{before_revision:-1},{before_revision:1.5},{status:'改写'},null])
    assert.throws(()=>p.historyTool().execute(bad))
  assert.deepEqual(p.view(),before)
  assert.equal(p.historyTool().execute().items.length,3)
})
