# 核对记录及回填

所有文件都在目标仓库的 `.private/social-publish/<slug>/`。下例仅解释字段。助手应读取实时界面，按实际结果填写，不能将示意值、脚本预期值或旧时间当成现场证据。

## 点击前

先得到用户对本批提交的明确指令。对已准备好的当前版本运行 `status`。核对抖音时写 `check-douyin.json`。

```json
{
  "revision": "manifest.json 完整 revision",
  "account": "编辑页账号，必须等于 brand",
  "title": "界面标题，必须等于 douyin.title",
  "imageCount": 4,
  "imagesMatch": true,
  "bodyMatches": true,
  "declarationChecked": true,
  "visibility": "仅自己可见",
  "crossPost": false,
  "checkedAt": "2026-01-01T11:00:00+08:00"
}
```

小红书写 `check-xiaohongshu.json`，用小红书标题，并将 `crossPost` 替换为 `"previewVisibility": "仅自己可见"`，独立读取设置和预览。权限以页面实际值为准。勾选公开或好友可见均不能通过私密检查。仅用户明确要求该端公开且带 `--public` 时，校验公开标签。核对时间用带时区的 ISO 时间，五分钟内有效。失败后重新读页面，不要只更新时间。

`reserve` 复算版本、检查本地回读和对应端核对记录，以独占方式创建 `reserve-<平台>.json`。它只校验记录，不读取浏览器或验证授权。预留不是平台回执。中断后保留预留，先查后台。无法确认是否已发时停止，不自动解锁。若本人从管理列表、审核队列和草稿箱确认从未提交，需本人明确同意重试后才可归档该端旧预留，重新核对，其他端保持原样。

## 点击后

在管理页逐端回读，更新同一份 `receipts.json`。按真实进度只写已核对的平台，保留另一端已有记录。草稿或审核中用 `draft` 或 `pending`，只填状态、账号、标题及核对时间。以下示范第一端私密发布后的记录。

```json
{
  "revision": "同一完整 revision",
  "reviewKind": "delivery",
  "platforms": {
    "douyin": {
      "status": "published",
      "account": "与署名一致的账号",
      "title": "作品管理中的标题",
      "checkedAt": "2026-01-01T11:05:00+08:00",
      "publishedAt": "2026-01-01T11:02:00+08:00",
      "timePrecision": "minute",
      "visibility": "private",
      "managementLabel": "私密",
      "imageCount": 4,
      "evidence": "填写真实管理页标记、封面和图数核对来源"
    }
  }
}
```

小红书同结构，键名 `xiaohongshu`。管理标签规范值为「私密」「仅自己可见」「仅我可见」，原始字样记入 `evidence`。无法取得分享链接时省略 `url`。两端私密发布都核实后，同步补齐顶层 `observation`（流程观察）和 `nextTopic`（下一题）。公开或混合可见性时省略 `reviewKind`，公开作品需无参数规范链接，指标和分析规则见仓库 `docs/social-publishing-loop.md`。

执行 `record` 保存快照，检查 `ams-record/result.json`。只有一端发布时整包仍为 `drafted`，逐端状态以 `platformChecks` 为准。两端私密交付复盘通过才报告 `retrospected`。不要把 `ams-sim/` 的模拟记录复制过来。
