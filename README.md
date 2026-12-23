# 银时金忆 MCP

[下载安卓测试版 1.0.0 APK](https://raw.githubusercontent.com/lingyan777999/chiyao-memory-mcp/main/android/YSJY.apk) · Android 9 及以上，建议更新系统 WebView。

1. 安装并打开银时金忆，点启动服务。保持后台运行。
2. 在同一部手机上的吃药机角色设置中打开外部记忆库，复制地址和 Authorization，点测试连通。如果客户端会添加 Bearer，选择仅复制密钥。
3. 开场选 session_start，检索选 search_memories，写入选 write_memory。三个 personId 统一填 role01，其他角色换编号。

仅提供以上三个工具。每条最多 800 字，每个角色的 JSON 文件上限为 2 MB（含元数据）。服务不调用模型生成摘要。记忆存放在安卓应用私有目录，卸载或清除数据会丢失。密钥可访问全部角色，请勿分享。吃药机是否允许同机 HTTP 连接仍需真机验证。

## 其他版本

[下载 Windows x64 免安装版（约 40 MB）](https://raw.githubusercontent.com/lingyan777999/chiyao-memory-mcp/windows-download/YSJY-Windows-x64.zip)

全部解压后双击「启动银时金忆.cmd」，保持窗口打开。在同一台电脑上的吃药机外部记忆库中填入窗口显示的地址和 Authorization，测试连通。若客户端自动加 Bearer，只填密钥。吃药机真机兼容性待验证，其他手机和云端无法通过本机地址连接。

开场选 session_start，检索选 search_memories，写入选 write_memory。同一角色的三个 personId 填相同值，不同角色换 ID。免安装版的密钥和记忆以明文保存在解压目录的 private 文件夹。请保留该文件夹，只分享原始压缩包。

## 源码运行方式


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
