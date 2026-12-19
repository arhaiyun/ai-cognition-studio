# 抖音与小红书图文发布和复盘

每轮只处理一个选题，准备两份平台文案和一组图。使用同级目录 `../arhaiyun-media-studio` 的选题、内容包、审核、回填与分析服务。在本机已用版本 `2112466` 测试。脚本通过本地 tRPC 调用服务，不启动网页应用、不读取登录凭据，也不向平台投稿。每次运行使用新的 SQLite 和 Markdown 目录，正式工作台的数据不会变化。

## 复现一轮

本机需要 macOS、Swift 与苹方、Node 22、FFmpeg、zip，以及已安装依赖的同级媒体工作台。命令在本仓库根目录执行。

```bash
bash scripts/prepare-media.sh tiny-check
node scripts/media-loop-ams.mjs tiny-check --simulate
node --test scripts/media-receipts.test.mjs
```

- 输入是 `.private/social-publish/tiny-check/post.json`。此目录仅在本机保留。另起选题时换一个英文短名，复制输入并重写内容。仓库提供 [输入样例](media-post.example.json)。
- 首条命令执行本地制图、选题立项、保存母稿和平台稿、基础规则检查、读回比对与打包。查看 `ams/result.json`，先确认 `ok`、各端 `readback` 均为真。规则检查只覆盖部分敏感词、隐私模式和待核实标记，仍需核对事实和素材权利。
- 交付文件有 `copy.md`、`cards/01.png` 至 `04.png`、预览 `preview.png` 和 `upload-<版本>.zip`。发布时解压并按序选图，不上传压缩包、预览拼图或复盘记录。改字、换署名或换图后重新生成，以 `manifest.json` 的版本为准。
- 演练命令在 `ams-sim/` 内模拟双端发布、日历回读、收藏率和再立项。模拟账号与 `.invalid` 链接只能用于演练。检查 `result.json` 的 `mode`、`status` 和 `nextTopic`。其中下一题来自事先写好的 `nextTopic`，不能当作真实读者反馈。
- 三种模式的 `result.json` 分别记录最近一轮。进入它的 `run` 子目录可找到归档的 `result.json`、`ams.db` 和 `content/`。若本次报错，先解决错误，避免误用旧交付物。

### 输入字段

`topic`、`brand`、`master` 为选题、署名和母稿。`brief`、`source` 记录读者、论点及证据位置。`douyin` 和 `xiaohongshu` 各自包含纯文本 `title`、`body`。抖音稿开头先讲冲突或实测结果，小红书稿给可复用模板。正文和话题使用同一字段。

四张图均为 1080×1440，按 `cards` 数组顺序渲染。每张要有 `label`、两行 `title`、`aside`、`art`、`lines`、`foot`。语音时间线和杯子插画专用于本期，刻度为示意。其他主题可复用 `rows` 的三行列表或 `note` 的五行表，每行用竖线隔开标签和正文。文字过长时先精简再导出。

## 官方后台操作

1. 打开 [抖音创作者中心](https://creator.douyin.com/creator-micro/content/upload) 和 [小红书创作服务平台](https://creator.xiaohongshu.com/publish/publish)。确认平台、登录账号和署名，明确存草稿、仅自己可见或公开。登录、验证码等由账号本人在官方页面完成。
2. 选择图文，上传四张 PNG，封面用第一张。分别填写 `copy.md` 中的标题和正文，按平台提示处理话题、原创与 AI 内容声明，检查图片顺序和可见范围。不要将工作台默认追加的口播标头或重复话题粘入正文。
3. 只存草稿时，回到草稿列表重新打开，核对标题、正文、封面及图片数量。编辑器未保存或仅停留在上传页不能记为已存稿。
4. 仅在发布范围已明确时正式提交。遇到网络超时先查作品管理，防止重复发布。审核中记 `pending`。发布后在作品管理核对账号、标题、图片、发布时间、可见范围与作品链接。只记录无查询参数的规范链接，不保留 Cookie、签名或登录页面截图。
5. 数据可用后按平台分别记录观察时点及累计值。可在约 24 小时和第 7 天分开复查。同一作品的多次累计读数不相加。收藏率使用收藏数除以播放或阅读数，缺项或分母为零时保留空值。只对同一平台、同一时间窗做比较。仅自己可见的测试只验流程，不据此判断内容表现。
6. 归纳一个能用后台数据或读者问题支持的观察，下一条只改一个变量。比如读者问如何核对没有口播的视频，下一条就演示挑帧方法。真实复盘通过下方回填命令把新选题写入本轮隔离选题库。

## 回填真实记录

将核对结果写入本轮私有目录的 `receipts.json`。示意值需要替换，下面只示范单端草稿。

```json
{
  "revision": "复制 manifest.json 的完整 revision",
  "platforms": {
    "douyin": {
      "status": "draft",
      "account": "已核对的账号",
      "title": "与本次平台稿完全相同的标题",
      "checkedAt": "2026-01-01T11:00:00+08:00"
    }
  }
}
```

`xiaohongshu` 结构相同。回填时保留另一端已核实的记录。只有平台确认已发布后，才能把 `status` 设为 `published`，并补上 `visibility`（`public` 或 `private`）、`publishedAt`。公开作品必须提供 `url`。各时间均用带时区的 ISO 字符串。支持抖音 `/note/数字`、`/video/数字` 和小红书 `/explore/笔记ID`、`/discovery/item/笔记ID`。

每端可附 `metrics`，包含采集时刻 `observedAt` 和可核实的 `readsPlays`、`views`、`likes`、`saves`、`comments`、`shares`、`newFollowers` 等非负整数。两端均有指标时，补上顶层 `observation` 和 `nextTopic`。这些是人工核对或 Agent 从后台读回的数据，脚本只检查格式、版本和一致性，不联网验证。

```bash
node scripts/media-loop-ams.mjs tiny-check --record
```

核对 `ams-record/result.json` 的 `platformChecks`。仅一端发出、草稿或审核中会保留记录，整包仍为 `drafted`。两端作品均发布后才登记两条发布记录，整包进入 `published`。两端均有指标、观察和下一题后进入 `retrospected`。每次生成独立快照，以上动作均不触发平台发帖。

### 仅自己可见的发布测试

发出前逐端确认仅本人可见，关闭跨平台同步。作品管理里已出现同一篇私密作品时，直接核对已有记录，避免重复发布。上传进度、编辑页预览和提交请求本身均不能证明成功。

私密作品可能没有可复制的 URL。此时省略 `url`，脚本在隔离数据库中保存空链接，不生成占位链接。账号名必须与该批次署名一致。每端用 `managementLabel` 记录管理页的锁定状态（私密、仅自己可见或仅我可见），用 `imageCount` 记录核对过的图数。请一并保留核对依据 `evidence`，例如标题、时间、图片顺序及分享按钮状态。仅显示到分钟的发布时间可以秒数 00 保存，另标 `timePrecision` 为 `minute`。

两端只验证私密投递时，在回执顶层加 `"reviewKind": "delivery"`。两端回读都通过且填写 `observation` 和 `nextTopic` 后可完成流程复盘。后台显示横线的指标不填，明确显示 0 才录入 0。账号数据和真实回执始终只放在 `.private/`。
