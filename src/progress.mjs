import {text} from './common.mjs'

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// Extend only the model-facing copy of a simple object schema.
export function withProgressNote(parameters) {
  if (!object(parameters) || parameters.type !== 'object' || !object(parameters.properties) ||
      Object.hasOwn(parameters.properties, 'progress_note') || parameters.strict ||
      (parameters.required !== undefined && (!Array.isArray(parameters.required) ||
        parameters.required.includes('progress_note'))) ||
      ['oneOf','anyOf','allOf','$ref','patternProperties','if','not','maxProperties']
        .some(key => Object.hasOwn(parameters, key))) {
    throw new TypeError('Expected a simple object schema with progress_note available')
  }
  return {...parameters, properties:{...parameters.properties, progress_note:{
    type:'string', description:'有新进展时，用自己的口吻说一句可以给用户看的话，通常 10–30 字。只说已知事实和接下来要做的事。没有就省略。不要写推理、参数、路径或敏感信息。'
  }}}
}

// A conservative second check, not a substitute for the host's disclosure policy.
export function cleanProgress(value) {
  if (typeof value !== 'string' || value.length > 2048) return ''
  const line = text(value).replace(/\s+/gu,' ')
  if (!line || Array.from(line).length > 120) return ''
  const check = line.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/gu,'')
  if (/[\p{Cc}\u202a-\u202e\u2066-\u2069\\<>{}\[\]\x60=@]/u.test(check) ||
      /\//.test(check.replace(/\b\d{1,2}\/\d{1,2}\b/g,'')) ||
      /[\p{L}\d_-]\.[a-z]{1,16}\b|\.env\b|www\.|[a-z]+:\/\//iu.test(check) ||
      /(?:bearer\s+|(?:token|api[_ -]?key|secret|password|authorization|密码|密钥)\s*:|sk-|gh[pousr]_|ntn_|eyJ[\w-]{10}|[a-f\d]{24}|"[^"]+"\s*:)/i.test(check)) return ''
  return check.trim() ? line : ''
}

// Opt in per tool. Keep business args unchanged, including a normal 'note' field.
export function splitProgress(input) {
  if (!object(input)) throw new TypeError('Expected parsed tool arguments')
  const {progress_note, ...args} = input
  return {args, note:cleanProgress(progress_note)}
}
/*
原作者 © 2026 calycoris-star · This Second（这一秒）
项目地址 https://github.com/calycoris-star/this-second
灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
禁止商用及售卖。分发条件见 LICENSE.md。
*/
