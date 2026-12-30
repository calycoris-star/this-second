import {text, validTime, outcomes} from './common.mjs'
import {cleanProgress} from './progress.mjs'
import {phrase} from './phrase.mjs'
// 每次生成各建一份。调用方按原始事件顺序投递；重试用新的 turnId。
export function createTurn({turnId, startedAt, context = {}, words = {}, aliases = {}}) {
  if (!text(turnId)) throw new TypeError('turnId required')
  const start = validTime(startedAt) ? startedAt : null
  const labels = [false, true].map(between =>
    phrase({...context, seed: turnId, between}, words))
  const calls = new Map(), notes = new Set(), timeline = []
  let state = 'active', first = false, waitMs = null

  const seen = new Set(), numbers = new Map()
  const names = new Map(Object.entries(aliases).map(([key, name]) => [key.trim().toLowerCase(),text(name)]))
  let liveNote = '', pending = false

  function targetFor(event) {
    if (!Object.hasOwn(event,'repo')) return text(event.target)
    const key = text(event.repo).toLowerCase()
    if (!key) return '仓库'
    if (names.get(key)) return names.get(key)
    if (!numbers.has(key)) numbers.set(key, numbers.size + 1)
    return '仓库 ' + numbers.get(key)
  }

  function caption(id, at, value) {
    const line = cleanProgress(value)
    const key = line.toLowerCase().replace(/\s+/gu,'').replace(/[。！？.!?]+$/u,'')
    if (!key || seen.has(key)) return ''
    seen.add(key)
    timeline.push({type:'note', id, at, text:line})
    return line
  }

  function dispatch(event) {
    if (!event || event.turnId !== turnId || state !== 'active') return false
    const {type, id, status} = event
    const at = validTime(event.at) ? event.at : null
    switch (type) {
      case 'tool.start': {
        if (!text(id) || calls.has(id) || !text(event.action)) return false
        if (Object.hasOwn(event,'note')) liveNote = caption('step:'+id, at, event.note)
        else if (!pending) liveNote = ''
        pending = false
        const call = {type:'tool', id, at, action:text(event.action), target:targetFor(event),
          quiet:event.quiet === true || event.tool === 'tool_discover',
          status:'running', durationMs:null, summary:''}
        calls.set(id, call)
        timeline.push(call)
        break
      }
      case 'tool.end': {
        const call = calls.get(id)
        if (call?.status !== 'running' || !outcomes.includes(status)) return false
        call.status = status
        if (status !== 'ok') call.quiet = false
        call.summary = text(event.summary)
        if (call.at !== null && at !== null && at >= call.at) call.durationMs = at - call.at
        break
      }
      case 'note':
        if (!text(id) || notes.has(id)) return false
        // Reserve the step: prefix for inline notes without dropping legacy IDs.
        const rowId = /^(step|note):/.test(id) ? 'note:'+id : id
        const line = caption(rowId, at, event.text)
        if (!line) return false
        notes.add(id)
        liveNote = line
        pending = true
        break
      case 'text.first':
        if (first) return false
        first = true
        pending = false
        liveNote = ''
        if (start !== null && at !== null && at >= start) waitMs = at - start
        break
      case 'turn.end':
        if (!outcomes.includes(status)) return false
        state = status
        for (const call of calls.values()) {
          if (call.status === 'running') { call.status = 'unknown'; call.quiet = false }
        }
        break
      default: return false
    }
    return true
  }

  function view() {
    const active = state === 'active'
    const rows = timeline.map(row => ({...row}))
    const running = rows.filter(row => row.status === 'running')
    return {turnId, state, startedAt:start, waitMs, hasText:first, count:calls.size,
      phrase: active && !first ? labels[Number(rows.length > 0)] : '',
      note: active ? liveNote : '',
      running, visibleRunning:running.filter(row => !row.quiet),
      timeline: rows}
  }
  return {dispatch, view}
}


/*
原作者 © 2026 calycoris-star · This Second（这一秒）
项目地址 https://github.com/calycoris-star/this-second
灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
禁止商用及售卖。分发条件见 LICENSE.md。
*/
