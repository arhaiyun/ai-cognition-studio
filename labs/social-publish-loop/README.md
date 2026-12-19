# social-publish-loop · 抖音与小红书图文发布

把一份素材做成四张 1080×1440 图片、抖音稿和小红书稿。先看本地预览，明确要求发布后才由 Agent 操作官方后台。**默认仅自己可见，关闭抖音同步发布。** 同一批次可分端恢复，最后从管理页核对结果、保存回执、复盘并生成下一题。

## 直接使用

Codex 在 `$social-publish-loop` 后同行写需求。Cursor 用 `@social-publish-loop`，也可从 `/` 菜单选择已安装的技能并附上任务。按需选择下列一条，沿用同一批次名。

```text
$social-publish-loop 用我给的素材做一期「怎样核对视频里的原话」，批次 quote-check-01，只给本地预览。
$social-publish-loop 将 quote-check-01 存为两个平台的草稿，重新打开核对，不发布。
$social-publish-loop 发布 quote-check-01 到抖音和小红书，仅自己可见。回读管理页，保存回执并复盘。
$social-publish-loop 上次中断了。查 quote-check-01 两端状态，已发不重发，补齐回执。
```

只要求准备稿件时不会上传。只要求一个平台时不会动另一端。公开必须明确指定本次作品和平台。适用于四图稿，视频下载和转写请先用 [video-batch-download](../video-batch-download/)。

## 本机安装

1. 保留完整的 ai-cognition-studio 仓库。制图与回填需要 macOS、Swift/AppKit、苹方、Node 22、FFmpeg、zip，以及同级已安装依赖的 `../arhaiyun-media-studio`。真实投递还需要浏览器能操作已登录的创作者后台。
2. 在本仓库根目录执行以下命令。若仓库不在默认位置，给运行 Agent 的环境设置 `AI_COGNITION_STUDIO`。更新 Skill 后重新同步，必要时重启客户端。
3. 可选配置本地默认署名。在 `.private/social-publish/profile.json` 写入 `{"brand":"自己的账号名"}`。也可在每次新建批次时指定。示例署名只允许本地试用。

```bash
export AI_COGNITION_STUDIO="$PWD"
./scripts/sync-skill.sh social-publish-loop
node ~/.agents/skills/social-publish-loop/scripts/loop.mjs --help
node --test scripts/social-publish-loop.test.mjs scripts/media-receipts.test.mjs
```

## 结果与限制

- 本地命令生成材料、校验版本、预留一次提交和保存回执。命令不上传、不控制平台权限。Agent 必须在页面上逐端操作并回读，脚本无法独立验证页面上的事实。
- `.private/social-publish/<批次>/` 保存 `post.json`、`preview.png`、`copy.md`、`cards/` 和各阶段记录。不要提交真实文案、账号、登录数据或回执。模拟结果在 `ams-sim/`，实际回填在 `ams-record/`。
- 本地预留只在同一工作目录、同一批次、同一平台内防重复。换机器、换批次、断线恢复都要先查平台管理页。两端私密回读后只复盘交付过程，下一题不会自动发布。

[完整使用手册](../../docs/social-publishing-loop.md) · [Skill 指令](SKILL.md) · [平台核对表](references/platforms.md) · [核对与回执格式](references/records.md) · [输入样例](../../docs/media-post.example.json)
