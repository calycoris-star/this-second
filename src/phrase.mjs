import {text} from './common.mjs'
const defaults = {
  waiting: ['{name}翻开了手边的笔记本……', '{name}托着下巴想了一会儿……'],
  morning: ['{name}把窗帘拉开了一点……'],
  night: ['{name}把台灯调暗了一格……'],
  photo: ['{name}把照片拿近了一点……'],
  voice: ['{name}戴上了耳机……'],
  called: ['{name}抬起头来……'],
  between: ['{name}又翻过一页……']
}

// 同一轮重绘、重连时，使用相同的上下文和 seed 得到同一句话。
export function phrase({name = '小满', kind, called, hour, between, seed = ''} = {}, words = {}) {
  const key = between ? 'between' : called ? 'called'
    : kind === 'photo' || kind === 'voice' ? kind
    : Number.isInteger(hour) && hour >= 5 && hour < 10 ? 'morning'
    : Number.isInteger(hour) && hour >= 0 && hour < 24 && (hour < 5 || hour >= 21) ? 'night'
    : 'waiting'
  const custom = words[key]
  const choices = Array.isArray(custom) ? custom.map(text).filter(Boolean) : []
  const pool = choices.length ? choices : defaults[key]
  let index = 0
  for (const ch of String(seed)) index = (index * 31 + ch.codePointAt(0)) >>> 0
  return pool[index % pool.length].replaceAll('{name}', () => text(name))
}


/*
原作者 © 2026 calycoris-star · This Second（这一秒）
项目地址 https://github.com/calycoris-star/this-second
灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
禁止商用及售卖。分发条件见 LICENSE.md。
*/
