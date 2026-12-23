# 小手机本地记忆 MCP

独立的 MCP 服务，用于小手机按人物读写 `chiyao-memory` v1 记忆。部署建议使用用户指定的专用地址 `https://mcp1ysjy.bygxsj.top/mcp`。记忆只保存在运行服务的机器本地，不写到 GitHub 仓库。默认数据目录为当前运行账户的 `~/.chiyao-memory-mcp/data`，可用 `CHIYAO_MEMORY_DIR` 指定。若要把服务部署给其他用户使用，应为每个用户配置独立 bearer token 和数据命名空间。

## 运行

需要 Node.js 20 或更新版本。stdio 模式使用 `node src/server.js`。PowerShell 中以 HTTP 模式运行可执行 `$env:CHIYAO_MCP_TRANSPORT='http'; $env:CHIYAO_MCP_TOKEN='<随机生成且至少32字符的秘密>'; node src/server.js`。默认仅监听本机 `127.0.0.1:8787`，HTTP endpoint 为 `/mcp`。公网 HTTPS 还需反向代理或 tunnel，将 `https://mcp1ysjy.bygxsj.top/mcp` 指向本机服务。不要把端口直接暴露到公网，必须通过 TLS 入口。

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

当前检索包含层级优先、简单词项匹配及预算控制，没有向量 embedding、语义模型评分、定时衰减，也没有自动触发短记忆总结。摘要由小手机先通过它已有的对话 API 生成，再传入 MCP 工具。用户还必须在吃药机角色设置中分别配置开场、检索、写入工具。若不填写稳定的人物 ID，服务无法辨别同一账户下不同角色。
