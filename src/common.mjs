// This Second · 这一秒 — 无网络、无存储、无 UI 依赖。输入只允许面向读者的字段。
export const text = value => typeof value === 'string' ? value.trim() : ''
export const validTime = value => Number.isSafeInteger(value) && value >= 0
export const outcomes = ['ok', 'failed', 'cancelled']

/*
原作者 © 2026 calycoris-star · This Second（这一秒）
项目地址 https://github.com/calycoris-star/this-second
灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
禁止商用及售卖。分发条件见 LICENSE.md。
*/
