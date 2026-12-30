import {text, validTime} from './common.mjs'

const windowMs = 72 * 60 * 60 * 1000
const fields = ['mood','expression','status']
const visible = item => fields.some(key => item[key])
const same = (a,b) => fields.every(key => a[key] === b[key])

// One in-memory store per authorized user and role. Only the host owns update().
export function createPresence({limit = Number.MAX_SAFE_INTEGER, clock = Date.now} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('invalid history limit')
  let current = {mood:'', expression:'', status:'', at:null}
  let revision = 0
  const entries = []
  function cutoff() {
    const now = clock()
    if (!validTime(now)) throw new RangeError('invalid clock')
    return now - windowMs
  }
  function update(patch, at = clock()) {
    if (!patch || !validTime(at) || (current.at !== null && at < current.at)) return false
    const next = {...current, at}
    for (const key of fields) {
      if (!Object.hasOwn(patch, key)) continue
      if (patch[key] !== null && typeof patch[key] !== 'string') return false
      next[key] = text(patch[key])
    }
    if (same(next,current)) return false
    const min = cutoff()
    if (limit && visible(current) && current.at >= min) entries.unshift({...current,revision})
    while (entries.length > limit || entries.at(-1)?.at < min) entries.pop()
    current = next
    revision++
    return true
  }
  function view() {
    const min = cutoff()
    return {current:{...current}, history:entries.filter(item => item.at >= min)
      .map(({revision, ...item}) => item)}
  }
  function recent() {
    const min = cutoff(), result = []
    if (visible(current)) result.push({...current})
    for (const {revision, ...item} of entries) {
      if (item.at < min || result.length === 10) break
      if (!result.some(row => same(row,item))) result.push(item)
    }
    return result
  }

  function execute(input = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some(k => !['limit','before_revision'].includes(k)))
      throw new TypeError('invalid history query')
    const {limit:size = 10, before_revision:before} = input
    if (!Number.isSafeInteger(size) || size < 1 || size > 100 ||
        (before !== undefined && (!Number.isSafeInteger(before) || before < 1)))
      throw new RangeError('invalid page size or cursor')
    const min = cutoff(), items = []
    let has_more = false
    for (const row of [{...current,revision}, ...entries]) {
      if (row.at === null || row.at < min) break
      if (!visible(row) || (before !== undefined && row.revision >= before)) continue
      if (items.length === size) { has_more = true; break }
      const {revision, at:updated_at, mood, expression, status} = row
      items.push({revision, updated_at, mood, expression, status})
    }
    return {ok:true, items, has_more, next_before_revision:has_more ? items.at(-1).revision : null}
  }
  function historyTool() {
    return {name:'presence_history', description:'按需回看近 72 小时的状态，从新到旧，默认 10 条。',
      parameters:{type:'object', additionalProperties:false, properties:{
        limit:{type:'integer', minimum:1, maximum:100},
        before_revision:{type:'integer', minimum:1, description:'上一页返回的 next_before_revision'}
      }}, execute}
  }
  return {update, view, recent, historyTool}
}

/*
原作者 © 2026 calycoris-star · This Second（这一秒）
项目地址 https://github.com/calycoris-star/this-second
灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
禁止商用及售卖。分发条件见 LICENSE.md。
*/
