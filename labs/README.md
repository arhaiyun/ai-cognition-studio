# Labs · Mini 项目

每个子目录是 **可 fork、可运行** 的最小示例。优先完整 artifact，而非链接清单。

自媒体工具统一说明：[使用手册](../docs/social-media-tools-guide.md) · [安装与验证报告](../docs/social-media-tools-validation.md)。

| Lab | 栈 | 状态 |
|-----|-----|------|
| [mcp-hello](mcp-hello/) | Python · FastMCP · stdio | ✅ 可运行 |
| [cursor-skill-template](cursor-skill-template/) | Cursor SKILL.md | ✅ 模板 |
| [project-incubator](project-incubator/) | Claude Code Skill · 8 阶段产品孵化 | ✅ 可用 |
| [studio-skill-sync](studio-skill-sync/) | Skill 三端同步 meta skill | ✅ 可用 |
| [social-video-toolkit](social-video-toolkit/) | 社媒视频下载与字幕/帧分析 CLI | ✅ 可用 |
| [video-batch-download](video-batch-download/) | Playwright · 视频下载与本地转写 | 本机验证见安装报告 |
| [content-reader](content-reader/) | 小红书 / B站 / YouTube / X 内容归档技能组 | 已安装，平台限制见报告 |
| [social-media-toolkit](social-media-toolkit/) | Python · CLI / MCP · 图文视频提取 | 已安装，验证见报告 |
| [social-publish-loop](social-publish-loop/) | 抖音与小红书四图发布、私密回读和复盘 | [使用手册](../docs/social-publishing-loop.md) |
| [feishu-doc-writer](feishu-doc-writer/) | 飞书 Wiki 子文档写入 Skill | ✅ 可用 |
| [prompt-patterns](prompt-patterns/) | Markdown 模板 |
| [arch-diagram-builder](arch-diagram-builder/) | 交互式分步动画架构图 HTML | ✅ 可用 |
| [design-studio](design-studio/) | 自媒体设计编排（品牌 token + 子 Skill 路由 + pipeline） | ✅ 可用 |

## 新建 Lab

```bash
mkdir -p labs/my-lab
# 必须：README.md + 依赖文件 + .env.example（若需密钥）
```

见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
