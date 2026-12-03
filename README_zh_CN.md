# Ace Data Cloud Dreamina for FastGPT

这是由 Ace Data Cloud 维护的独立社区插件，并非 Dreamina 或 FastGPT 官方插件。它使用已授权的肖像和音频生成口型视频，并按原任务查询结果。Dreamina API 当前为 Beta。[English](README.md) · [当前价格](https://platform.acedata.cloud/models)

## 使用

1. 管理员启用上传后，可通过 FastGPT 插件管理安装已发行的 `.pkg`；官方市场需另行审核，源码或 PR 不等于已上架。
2. 打开 [Ace Data Cloud 应用](https://platform.acedata.cloud/console/applications?utm_source=opensource&utm_medium=referral&utm_campaign=evergreen&utm_content=fastgpt_dreamina_key)，从 General application 复制应用 API Key，或在 **Manage Keys** 使用已有 Key。确认具备 Dreamina 生成和任务查询权限，并检查余额及限制。
3. 将不带 `Bearer` 的 Key 填入插件密钥字段，不要写入提示词、工作流输入、截图或代码。团队与系统插件可能分别配置密钥。
4. 在 **生成视频** 中填写你有权使用的公开 HTTP(S) 肖像和音频 URL。提示词、遮罩 URL 和回调 URL 可选；回调只填写自己控制的地址。生成可能消耗 Credits。
5. 保存返回的任务 ID；用 **查询任务** 输入原任务 ID 或 trace ID 中的一项，或用 **批量查询任务** 查询不重复的原任务 ID。查询不会重新生成。

`pending` 表示尚未完成；只有任务结束且有有效 HTTPS 视频地址才返回 `succeeded`。`failed`、`incomplete` 和 `not_found` 分开表示；空查询（`not_found`）可能是任务不存在，也可能是结果尚不可用。超时或结果不确定时先查原任务和应用历史，再决定是否重试；插件不会自动重试。输出不包含原任务中的肖像或音频输入 URL。

FastGPT 可能按自身配置保存工作流输入和输出。共享应用 Key 不等于按用户隔离，管理员应控制密钥和结果访问。详见[隐私说明](PRIVACY.md)和 [Dreamina API 合同](https://docs.acedata.cloud/openapi/dreamina.json)。

## 开发

使用 Node.js 22+ 和 pnpm 10.28.2，执行 `pnpm install --frozen-lockfile`、`pnpm test`、`pnpm run type-check`、`pnpm run build`、`pnpm run check`，再用 `pnpm exec fastgpt-plugin pack --entry . --dist ./dist --output ./out` 打包。
