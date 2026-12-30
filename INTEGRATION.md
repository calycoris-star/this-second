# This Second · 这一秒｜接入指南

**[非商业源码许可](./LICENSE.md)**　限非商业使用，禁止售卖。分发时保留署名、致谢和许可。修改本项目代码后对外分发需公开其对应源码，宿主可闭源。

从一条消息开始。假设有人问「周六下午能去旧书市集吗？」应用先查日程，再查市集时间。等第二次查询时，聊天里可以出现一句「下午有空，我再看看市集几点收摊。」回复写完，这句话就和两次查询一起收进记录里。

只想试手感，双击打开 [index.html](./index.html)。想在自己的聊天里试，请把 [this-second.mjs](./this-second.mjs) 和整个 src 目录一起复制过去，保持相对位置。它是一个无依赖的 JavaScript 模块，只在内存里整理状态。你的应用继续负责请求模型、调用工具和显示正文。

只需要一种能力时，也可以从下列文件直接导入，保留同目录下的依赖。顶层入口也统一导出下表中的函数。

| 入口 | 用途 | 依赖 |
| --- | --- | --- |
| [phrase](./src/phrase.mjs) | 根据称呼、时段和附件选择等待短句 | common.mjs |
| [createTurn](./src/turn.mjs) | 整理本轮等待、工具、小结和收起状态 | common.mjs、phrase.mjs、progress.mjs |
| [withProgressNote、splitProgress、cleanProgress](./src/progress.mjs) | 让助手随工具调用带一句公开小结 | common.mjs |
| [createPresence](./src/presence.mjs) | 独立维护一个角色的状态和历史 | common.mjs |

## 1 · 跑通一轮

解压后进入 This-Second 目录，用 Node.js 20 或更高版本运行 `node example.mjs`。你会看到 **首字等待 2250 ms、工具调用 2 次**，展开的数据有三行，中间那句小结不计次数。运行 `node --test tests/this-second.test.mjs` 可核对行为。

如果目前只有文字聊天，把下面这段保存为模块旁的 `start.mjs`，运行 `node start.mjs` 就能开始。网页项目可以在模块脚本中使用同样的导入方式。

```js
import {createTurn} from './this-second.mjs'

const turnId = 'reply-1'
const turn = createTurn({
  turnId, startedAt: 1000,
  context: {name: '小满', kind: 'photo', hour: 15},
  words: {photo: ['{name}凑近看了看照片……']}
})
console.log(turn.view().phrase) // 小满凑近看了看照片……
turn.dispatch({turnId, type: 'text.first', at: 3250})
turn.dispatch({turnId, type: 'turn.end', at: 4400, status: 'ok'})
console.log(turn.view().waitMs) // 2250
```

实际接入时，每次发送或重新生成都建一个新实例。把示例里的固定时间换成同一时钟的非负整数毫秒值。比如全部用客户端收到回调时的 `Date.now()`。不要用服务器的开始时间减手机的接收时间。历史消息用这一轮原有的时间，缺失就留空。

## 2 · 把回调接进来

每条事件都带 `turnId`、`type`、`at`。应用按发生顺序调用 `turn.dispatch(event)`，返回 true 时用 `turn.view()` 刷新这一轮。原生客户端也可以按下表实现，完整的输入顺序见 [example.mjs](./example.mjs)。

| 什么时候 | type | 其余字段 | 界面变化 |
| --- | --- | --- | --- |
| 工具开始 | tool.start | id、action，可选 target、note、quiet、repo | 新增一行，如「查看活动 · 河边旧书市集」 |
| 工具返回 | tool.end | 同一 id、status，可选 summary | 在原行补结果和耗时，如「傍晚六点收摊。」 |
| 有一句公开进度 | note | 独立 id、text | 插入一行，正在聊天时也能看到 |
| 首段非空正文到达 | text.first | 无 | 停止等待计时，隐藏等待短句 |
| 整轮结束 | turn.end | status | 收起过程，留下回看入口 |

- `status` 取 `ok`、`failed` 或 `cancelled`。点击停止后按实际结果结束这一轮。没有收到结束事件的工具会在整轮结束时标为 `unknown`，显示「未收到结果」。
- 每次工具调用给一个独立字符串 id，即使调用同一个工具也要区分。并行时按开始顺序显示，按 id 匹配结果。两次查询可以分别写「查看日程 · 周六下午」和「查看日程 · 周日早上」。没有可靠对象时省略 target。
- 重复开始、重复结束、跨轮、已收尾或找不到对应开始的结果会返回 false。模块不缓存乱序事件。如果传输层会乱序，先按源序号还原。断线期间仍可重连时，先保留这一轮，确认终止再发 turn.end。
- 文本流里的空白、工具参数和进度小结都不触发 text.first。没有工具或公开进度的应用只发最后两类事件即可。

### 让助手自己说一句（可选）

应用已有面向用户的进度回调时，直接发 `note` 就好，别再给同一步加一份。若能控制模型看到的工具定义和分发流程，可以把 `progress_note` 加到模型侧。下面用模拟参数演示怎样拆开这句话。

```js
import {withProgressNote, splitProgress, createTurn} from './this-second.mjs'
const original = {
  type:'object', additionalProperties:false,
  properties:{day:{type:'string'}}, required:['day']
}
const modelParameters = withProgressNote(original)
const incoming = {day:'周六', progress_note:'下午有空，我再看看市集几点收摊。'}
const {args, note} = splitProgress(incoming)
console.log(Object.keys(modelParameters.properties)) // day、progress_note
console.log(Object.keys(args)) // day

// 真实应用先用 original 校验 args，按原有权限检查。实际开始调用时才发事件。
const turn = createTurn({turnId:'t', startedAt:0})
turn.dispatch({turnId:'t', type:'tool.start', id:'b', at:900,
  action:'查看活动', target:'河边旧书市集', note})
console.log(turn.view().note)
```

- 仅对选定的简单对象工具启用。已有同名字段、复杂组合规则、要求全部字段必填的严格模式，或无法在工具校验前拆分时，保留原接口，跳过这个扩展。不要把其他工具的同名业务字段删掉。
- 等流式参数完整且解析为对象后，先拆分，再把 **args** 交给原有校验、权限检查和执行流程。自管的后续模型上下文只回填清理后的业务参数，保留调用 ID 和必需的协议字段。无法安全改写的签名消息不能改动，此时请用独立进度事件。
- 让当轮助手按自己的语气写一句，通常 10–30 字，不强制凑字，不另发请求。只写已确认的进展和下一步。无内容就省略。超过 120 个 Unicode 码点整句略过，常见路径、凭据、链接等也会被过滤。两种来源都会经过 `cleanProgress`，同一轮忽略空格、大小写和末尾句号、问号、叹号后去重。过滤无法判断所有隐私和事实，展示前仍要按应用的授权范围筛选。
- 小结只跟随对应的一步。切到下一次调用、收到首字或本轮结束时清除实时小结，保留回看。正文之后有新的进度仍可展示。单独使用 `note` 事件时，在对应的 `tool.start` 前发送，后者省略 note 字段。

### 同样的动作，查的是哪个项目？

在可信端配置 `createTurn({turnId:'t', aliases:{'demo/site':'读书会网站'}})`，在工具开始事件中传 `repo:'demo/site'`。以完整名称匹配，忽略大小写。提供 repo 时它优先于 target，没配置的项目显示「仓库 1」「仓库 2」，同一轮重复查询沿用编号。原始名称只在可信端解析，向客户端传输和持久化时仅使用处理过的 target。没有项目概念的工具直接给一个安全的 target 就好。

准备步骤可标记 `quiet:true`，或传 `tool:'tool_discover'`。聊天区使用 `visibleRunning`，保留独立小结。记录仍按次数、用时和结果完整展示，成功的准备行可以用小号浅色字。失败、取消和未收到结果会取消弱化。需要统计全部进行中的调用时用 `running`。

## 3 · 把状态放回聊天里

**发送后**，先渲染一次 `view()`。`phrase` 是轻量的界面文案。可通过 words 替换各组短句，`{name}` 会替换成角色名。选择顺序为已有过程记录 between、被叫到名字 called、照片 photo 或语音 voice、清晨 morning（5 至 9 时）或夜间 night（21 至次日 4 时）、普通等待 waiting。把本地小时和消息类型交给 context 即可，图片和录音不用传进来。

**进行中**，`state === 'active'`。有 `visibleRunning` 就展示正在做的事，有 `note` 就展示最近一句小结。试玩页会同时展示等待短句、当前动作和小结。空间有限时，也可以只在没有动作和小结时显示 `phrase`。正文由聊天组件自己追加。`hasText` 变为 true 后仍可能有工具事件，继续接收直到本轮结束。

**结束后**，按 state 区分完成、失败和取消。`waitMs` 是从发送到首字的间隔，和每个工具的 `durationMs` 分开。时间缺失或倒序时值为 null，隐藏对应数字。零毫秒是有效值。`count` 只统计工具开始次数。点开记录，按 `timeline` 原顺序显示 tool 和 note，工具行展开后可读 summary。只有小结时可以写「查看过程」，记录为空时省略入口。

## 4 · 可选的顶栏心情

每个角色各自保留一个实例，跨消息复用。没有状态来源就跳过这一步。

```js
import {createPresence} from './this-second.mjs'
const presence = createPresence()
presence.update({mood: '期待', expression: '📚', status: '想淘一本有旧书签的书。'})
presence.update({expression: '🌤️'})
console.log(presence.recent()) // 顶栏预览
console.log(presence.view())   // current 和倒序 history
const tool = presence.historyTool()
const page = tool.execute()
if (page.has_more) console.log(tool.execute({before_revision:page.next_before_revision}))
```

省略字段会保留原值，传 null 或空字符串清除单项。更早的更新和内容相同的更新会被忽略。默认按本机时钟滚动读取近 72 小时的历史，写入时清理过期项。传入的时间必须是同一时钟的毫秒时间戳。可用 `createPresence({clock:()=>3600})` 运行固定时间的示例。可选 limit 限制额外保留的旧记录数，0 只保留当前状态。

`recent()` 把非空的当前状态置顶，再按内容去重，合计最多 10 条。当前状态直到更新或清空才撤下，即使它早于 72 小时。设置里可用 `view().history` 回看未去重的变化。只读工具严格按 72 小时筛选，默认每页 10 条，limit 可取 1–100。传上一页的 next_before_revision 读取更早记录。时间相同时也能按版本翻页。

`historyTool()` 只返回一个名为 `presence_history` 的工具定义和读取函数，不自动注册。状态可能从未在对话里出现。只有已获回看授权的用户和角色才能绑定自己的实例，调用时也要检查权限。不要把 update 暴露给它。参考模块不写磁盘，不保证重启后仍有历史。已有状态存储的应用可以按同一接口直接读取原记录。

## 5 · 从演示换到真实数据

演示里的情境和结果都是预先写好的。实际接入时，先在服务端挑出允许展示的动作、对象和结果，再生成公开事件。比如查询成功且确实没有安排时才写「下午两点后没有安排」。失败就写「这次没查到日程」。没有可靠小结可以跳过，不用额外请求模型。

只接收面向用户的进度，别转发内部推理、完整参数、原始返回、凭据或错误堆栈。动作、对象、别名、结果和状态由宿主提供，须提前筛选。标识只用不含个人资料的编号。网页请用 `textContent` 或框架默认转义渲染，演示页里拼接固定素材的写法只适用于可信示例。

需要历史回看时，由应用保存允许展示的事件及顺序。重新创建相同 turnId、startedAt 和上下文的实例，依次重放即可。不要重新执行工具。改了模块后，离线页面内嵌的副本也要同步，测试会检查两份逻辑是否一致。

### 可以直接交给开发助手的说明

更完整的接入边界和验收示例见 [AGENTS.md](./AGENTS.md)。只能配置对话风格时，改用 [PROMPTS.md](./PROMPTS.md)。

> 请先找到项目里发送消息、正文流、工具开始与结束、停止和报错的回调。沿用现有聊天布局和网络层，按这份指南为每次生成建立独立状态。先接首字计时，再接项目确实提供的工具事件与公开小结。完成后收起，点击可按顺序回看。用示例验证两次调用夹一句小结，再测一次中途停止，确认没有把未返回的调用标成成功。缺少事件来源的功能请明确指出，保留空缺。

## 原作者与灵感来源声明

> 原作者 © 2026 calycoris-star · This Second（这一秒）  
> 项目地址 https://github.com/calycoris-star/this-second  
> 灵感来自山梨老师（小红书 @山大王毛毛力）的《把cc的可爱小状态缝进去》 https://www.xiaohongshu.com/discovery/item/6a5b5c78000000000f00bb55
