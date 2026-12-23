# 小手机本地记忆 MCP

银时金忆按人物保存 chiyao-memory v1 记忆。数据留在运行服务的设备上。仅限单用户，持有密钥即可访问所有人物，请勿分享密钥。Windows 默认保存到 D:/Codex测试专用/chiyao-memory-mcp/data，其他系统使用 ~/.chiyao-memory-mcp/data。可设置 CHIYAO_MEMORY_DIR 指定路径。升级前请核对原路径，已有数据不会自动搬迁。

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

## 吃药机接入建议（待真机验证）

开场选 session_start，检索选 search_memories，写入选 write_memory。三个环节填写同一 personId，不同角色用不同 ID。公网域名仅为部署示例。无需 Cloudflare 或对象存储。

检索采用白月光的词频加权、时间衰减和关系线索规则。触发词需有正文依据。perm 和 core 作为常驻记忆。可传入同维向量辅助匹配。服务不生成向量或摘要，不会自动读取手机聊天记录。详见 INTEGRATION.md。
