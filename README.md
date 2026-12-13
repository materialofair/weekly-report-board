# 部门周报看板 · Weekly Report Board

**[打开在线演示](https://materialofair.github.io/weekly-report-board/)** · [浏览六期历史周报](https://materialofair.github.io/weekly-report-board/#history) · [查看单期 JSON 样稿](https://materialofair.github.io/weekly-report-board/sample/)

面向部门负责人和董事长的图文周报阅读器。一份 JSON 就能展示本期报告、检索历史、放大图片，并将选中一期导出为独立 HTML 或打印为 PDF。使用 React、TypeScript 和 Vite，支持纯静态部署和离线阅读。

[单期样稿](./examples/weekly-report.json) · [六期历史](./public/reports.json) · [填写模板](./部门周报模板.json) · [AI 写作指南](./agent.md) · [开发指南](./AGENTS.md)

![周报看板预览，包含本周亮点、配图、本期目录和往期周报](./docs/preview.png)

每期依次呈现 **Highlight**（本周亮点）、**Lowlight**（问题与不足）、**Need Help**（需协调支持）。每栏可放多条带标题的图文，最后展示一张**年度绩效完成情况**原图。示例部门、人员、业务数据和图片均为虚构或示意内容。

## 快速开始

推荐 Node.js 24 和 npm。在终端中运行以下命令，打开 Vite 显示的本地网址。

```sh
git clone https://github.com/materialofair/weekly-report-board.git
cd weekly-report-board
npm ci
npm run dev
```

- **查看示例**　默认展示本周，缺少本期时显示最近一期，沿用原报送日期。「今日」只匹配本机当天报送的报告。样稿固定在 2026 年第 45 至 50 周。
- **查看历史**　用周次选择器翻期，或按 ⌘ K / Ctrl K 搜索日期、周次、标题、正文和图注。试试搜索「第 49 周」或「返测」。
- **导入自己的周报**　打开「导入 JSON」，下载当天模板或选择已有文件。导入仅在当前页面预览，退出预览或刷新后恢复原数据。点击配图可放大，用方向键或滑动切换同一条目的图片。
- **只报送一期**　选择「导出周报」下载内嵌图片的独立 HTML，也可以在打印窗口选择 A4 纵向、关闭浏览器页眉和页脚后保存 PDF。

## 编写 JSON

| 文件 | 用途 |
| --- | --- |
| [部门周报模板.json](./部门周报模板.json) | 复制到仓库外填写。网页下载时会自动填入本机当天日期。 |
| [examples/weekly-report.json](./examples/weekly-report.json) | 一份完整样稿。三栏各两项，包含图文交错、连续多图和简写。 |
| [public/reports.json](./public/reports.json) | 看板默认加载的六期历史样稿，外层使用 `reports` 数组。 |
| [agent.md](./agent.md) | 将本周原始记录和图片整理成 JSON 的写作提示与核对清单。 |

以下单期示例可直接导入。也可传入报告数组，或使用 `{"reports": [...]}` 包装多期。

```json
{
  "title": "封装测试部周报",
  "date": "2026-12-13",
  "department": "封装测试部",
  "author": "陈明远",
  "sample": true,
  "highlight": [
    {
      "title": "出货量超过计划 4%",
      "content": [
        { "type": "text", "text": "计划出货 1,200 万颗，实际交付 1,248 万颗。" },
        { "type": "image", "url": "./images/delivery.svg", "caption": "近六周出货量" }
      ]
    }
  ],
  "lowlight": [],
  "needhelp": [],
  "annualPerformance": "./images/performance-W50.svg"
}
```

| 字段 | 规则 |
| --- | --- |
| `title`、`date` | 必填。标题和报送日期，使用 YYYY-MM-DD。周一至周日只收录一份报告。 |
| `id`、`department`、`author` | 可选。ID 为唯一字符串，默认使用日期。部门和汇报人可省略。 |
| `sample` | 可选布尔值，默认 `false`。样稿用 `true`，导出时保留示例标记。正式报送前请逐项核实、替换示例图。 |
| `highlight`、`lowlight`、`needhelp` | 三个数组均必填。无事项时保留 `[]`，多项按数组顺序展示。 |
| 条目 `title`、`content` | 每条须有标题和至少一段内容。可交错排列纯文本字符串、文字对象和图片对象。图片的 `caption` 可省略。 |
| 条目 `text`、`images` | 先文后图的简写，支持仅文或仅图。图片地址放在数组中。同一条不能与 `content` 混用。 |
| `annualPerformance` | 必填。单张年度绩效图片的地址，位于全文末尾。 |

图片使用 HTTP(S) 或相对路径。相对路径从**看板页面所在目录**解析，导入 JSON 不会一并读取其旁边的图片。远程图片会向相应服务器发起请求，独立 HTML 还需要服务器允许跨域读取。若能查看但无法内嵌，请改用打印或在同一站点托管图片。

## 部署与数据范围

| 用途 | 命令 | 结果 |
| --- | --- | --- |
| 自动检查 | `npm test` | 检查解析、日期、检索、示例和图片引用 |
| 静态网站 | `npm run build` | 类型检查后生成 `dist/`，支持子目录部署。用 `npm run preview` 本地预览 |
| GitHub Pages 演示 | `npm run build:pages` | 先运行测试，再生成含六期看板和单期样稿的 `dist/` |
| 全量离线看板 | `npm run offline` | 重新构建并在项目根目录生成可双击打开的 `部门经营周报-离线看板.html` |

演示首页读取 [public/reports.json](./public/reports.json)，`/sample/` 单独读取 [examples/weekly-report.json](./examples/weekly-report.json)。GitHub Pages 从 `gh-pages` 分支根目录发布。更新演示时，请先核对 `dist/` 中的 JSON 和图片均可公开，再将其内容（包括 `.nojekyll`）同步到该分支。只更新 `main` 不会改变线上演示。

> **保护内部数据**　这是公开源码项目。请把真实报告留在仓库外。产品不提供账号、权限、签批或发送服务。内部部署时，在有访问控制的环境中替换部署副本的 `reports.json` 和 `images/`，并保护静态文件本身。收到全量看板的人可以读取全部历史数据。

离线构建会嵌入 `public/reports.json` 及 `public/images/` 下所有 WebP、PNG、JPEG、GIF、AVIF、SVG 文件，包括未被引用的图片。外部 URL 不会自动打包。只分享本期时请用页面内的「导出周报」。

## 参与开发与许可

请先阅读 [AGENTS.md](./AGENTS.md)。提交问题时请使用可公开的虚构数据。项目采用 [MIT 许可证](./LICENSE)，图片和图表来源见 [素材说明](./docs/素材说明.md)。
