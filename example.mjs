/*
原作者 © 2026 calycoris-star · This Second（这一秒）
项目地址 https://github.com/calycoris-star/this-second
灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
禁止商用及售卖。分发条件见 LICENSE.md。
*/
// node example.mjs — 这里用固定时间模拟一轮真实应用会收到的回调。
import {createTurn, createPresence, splitProgress} from './this-second.mjs'

const turnId = 'demo-1'
const turn = createTurn({turnId, startedAt:0, context:{name:'小满'}})
// 模拟本次模型调用随工具附带的一句话。只将 args 送去原有的校验和执行流程。
const {args, note} = splitProgress({day:'周六', progress_note:'下午有空，我再看看市集几点收摊。'})
console.log('本次示例的业务参数名', Object.keys(args))
const events = [
  {type:'tool.start', id:'a', at:500, action:'查看日程', target:'周六下午'},
  {type:'tool.end', id:'a', at:800, status:'ok', summary:'下午两点后没有安排。'},
  {type:'tool.start', id:'b', at:1100, note, action:'查看活动', target:'河边旧书市集'},
  {type:'tool.end', id:'b', at:1800, status:'ok', summary:'傍晚六点收摊。'},
  {type:'text.first', at:2250},
  {type:'turn.end', at:3400, status:'ok'}
]

console.log(turn.view().phrase)
for (const event of events) {
  turn.dispatch({turnId, ...event})
  const view = turn.view()
  if (event.type === 'tool.start' && view.note) console.log('✦', view.note)
  if (event.type === 'tool.start') console.log(view.running.at(-1).action)
}
const {waitMs, count, timeline} = turn.view()
console.log('首字等待', waitMs, 'ms · 工具调用', count, '次')
console.table(timeline)

const presence = createPresence({clock:()=>3600})
presence.update({mood:'期待', expression:'📚', status:'想淘一本有旧书签的书。'}, 3500)
presence.update({expression:'🌤️'}, 3600)
console.log('顶栏记录', presence.recent())
console.log('只读回看', presence.historyTool().execute({limit:1}))
