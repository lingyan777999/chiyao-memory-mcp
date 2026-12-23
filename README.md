# 小手机本地记忆 MCP

独立的本地 MCP 服务，用于新小手机按人物读写 `chiyao-memory` v1 记忆。MCP 服务只接受明确的工具请求，不连接云端。默认数据目录为当前运行账户的 `~/.chiyao-memory-mcp/data`，可用 `CHIYAO_MEMORY_DIR` 指定。这个目录是记忆数据库，受用户本地保存授权，不得指向已有聊天存档或其他账户数据目录。

## 运行

需要 Node.js 20 或更新版本。进入本目录运行 `npm install`，然后通过 MCP 客户端将服务配置为 `node D:/Codex测试专用/chiyao-memory-mcp/src/server.js`。stdio MCP 一般要求每台手机或桌面宿主上有可运行 Node 的进程。浏览器/WebView 通常不能直接启动 stdio 子进程，因此该形态需要宿主桥接或打包为手机端本地服务后，才算完成手机接入。

## 工具

- `import_memories` 追加导入 v1 JSON 或通用 JSON 数组。
- `list_memories` 按人物与层级列出。
- `search_memories` 按话题召回，控制字符预算。调用方须在每次对话前将结果加入对话 API 上下文。
- `add_memory`、`update_memory`、`delete_memory` 维护单条记忆。
- `summarize_short_memories` 接受调用方生成的摘要，并原子标记来源 short。MCP 服务不调用聊天模型。

JSON 文件导入遵循导入说明的 `format: chiyao-memory`、`version: 1`。同一人物、同一层级、相同正文的内容跳过。导入文档最大 200 MB。

## 持久化行为

一个人物一个 JSON 数据文件，写入采用临时文件后原子替换。短期导入文件内容只在调用期间内存处理。该本地记忆为持久数据，不会自动上传、同步或删除。请将服务安装目录与记忆数据目录分开备份管理。

## 当前边界

当前检索包含层级优先、简单词项匹配及预算控制，没有向量 embedding、语义模型评分、定时衰减，也没有自动触发短记忆总结。摘要由小手机先通过它已有的对话 API 生成，再传入 MCP 工具。需在小手机首次正式接入前补齐宿主调用桥、用户可见本地存储提示和逐设备验证。
