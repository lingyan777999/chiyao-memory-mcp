# 小手机 MCP 接入契约

本文件描述 MCP 服务与任意小手机宿主之间的调用约定。当前仓库没有新小手机源码，因此它是可交付给客户端实现者的接口说明，不代表已经连接到某个现存应用。

## 一次对话的流程

1. 客户端确定当前人物的稳定 `personId`。不同人物必须使用不同 ID，同一个人物跨会话保持一致。
2. 发送聊天请求前调用 `search_memories`，参数带人物 ID、最近一轮用户内容或对话主题，以及字符预算。
3. 将召回结果按 `perm`、`core`、`long`、`short` 放入聊天模型上下文。`perm` 是持续约束，`short` 的 `parts` 按原顺序呈现。
4. 对话结束时，若客户端决定新增记忆，调用 `add_memory`。若执行总结，客户端先用它自己的聊天 API 生成摘要，再调用 `summarize_short_memories`。MCP 服务不会自行访问聊天 API。
5. 导入使用 `import_memories`，携带当前人物 ID。服务返回新增数和跳过数，只有收到成功响应后才能提示导入完成。

## JSON-RPC MCP 工具签名

- `import_memories({ personId, document, defaultTier? })`
- `list_memories({ personId, tier? })`
- session_start({ personId, recentLimit?, budgetChars? })
- write_memory({ personId, text }) 接收非空文字，300 字以内存 long，301 至 800 字存 short，超长报错。
- `search_memories({ personId, query, limit?, budgetChars?, queryVector? })`
- `add_memory({ personId, item })`
- `update_memory({ personId, id, patch })`
- `delete_memory({ personId, id })`
- `summarize_short_memories({ personId, ids, summaryText, start?, end? })`

每个工具通过 MCP `tools/call` 调用，结果在文本内容中返回 JSON。错误以 MCP 工具错误结果返回。不要把用户输入的自由文本用作文件路径。

## 对话提示词拼接建议

宿主把返回结果转换为一段结构化记忆上下文，例如：

```text
【人物记忆】
永久记忆：...
核心记忆：...
长期记忆：...
近期对话片段：
用户：...
人物：...
旁白：...
```

对于 `summarized: true` 的 short 条目，只有 `search_memories` 因话题相关而返回时才加入上下文。不要在客户端绕过 MCP 再保存第二份持久记忆库。

## 传输适配

当前服务器支持 stdio 与 MCP Streamable HTTP transport。吃药机截图有远程 MCP URL 与 Authorization 配置，可填专用 endpoint `https://mcp1ysjy.bygxsj.top/mcp`，前提是用户已完成真实公网 HTTPS 部署并配置匹配 token。HTTP 模式默认只监听 `127.0.0.1`，需经 TLS reverse proxy/tunnel 转发。服务工具目前以 `personId` 分隔人物，但不能凭 token 自动推导动态角色 ID。吃药机是否允许每工具固定参数、是否能配置三个环节均需用户按真实界面选择与验证。
