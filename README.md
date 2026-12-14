# 部门周报看板 · Weekly Report Board

**[打开在线演示](https://materialofair.github.io/weekly-report-board/)** · [浏览六期历史周报](https://materialofair.github.io/weekly-report-board/#history) · [查看单期 JSON 样稿](https://materialofair.github.io/weekly-report-board/sample/)

面向部门负责人和董事长的图文周报看板。支持新建和管理本机周报、阅读和编辑、历史检索、图片放大、本期 JSON 或独立 HTML 下载，以及打印为 PDF。使用 React、TypeScript 和 Vite，支持纯静态部署和离线阅读。

[单期样稿](./examples/weekly-report.json) · [六期历史](./public/reports.json) · [填写模板](./部门周报模板.json) · [AI 写作指南](./agent.md) · [开发指南](./AGENTS.md)

![周报看板预览，包含本周亮点、配图、本期目录和往期周报](./docs/preview.png)

每期依次呈现 **Highlight**（本周亮点）、**Lowlight**（问题与不足）、**Need Help**（需协调支持）。每栏可放多条带标题的图文，每条下可再分三级子标题。最后的**年度绩效完成情况**可交错排列文字、图片和表格。示例部门、人员、业务数据和图片均为虚构或示意内容。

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
- **从零新建一份**　选择「新建周报」，填入标题和报送日期，再开始填写三栏正文和年度绩效。同一个自然周（周一至周日）只保留一份；遇到撞期可打开现有周报或选另一周。
- **复制、改日期或删除整期**　选择「复制到另一周」复用现有图文。在本机自建的周报可以调整日期或移到「最近删除」，误删后可以恢复。随站点提供的原稿不可删除；它的修改只存在本机草稿，可以恢复原稿。
- **编辑正文**　切换到「编辑」，选中文字后点击加粗、斜体、下划线、删除线、代码或四色高亮。正文和表格单元格可分别修改文字色、背景高亮、字体和字号。标题也有独立颜色选择。点击「Markdown」可直接改源码并预览。也可粘贴 Markdown 纯文本。切回「阅读」查看排版。
- **调整结构**　在各栏添加事项或子标题。事项、子标题和图文段落可通过「操作」在当前位置插入、复制、移动或删除。选错时可撤销刚才的结构操作。年度绩效也可以用同样的方法整理图文。在编辑模式选择「添加表格」，可编辑单元格和调整行列。
- **保存修改**　编辑中的修改自动保存为本机草稿。点「保存」会检查完整性，不会上传或覆盖原文件；导入预览的保存会请求下载本期 JSON，不覆盖原文件。检查下载完成后点「确认文件已保存」；没确认就退出或替换文件时会提醒。「恢复原稿」只清除本期草稿。**导入文件中的 `markdown` 段落会显示富文本。导入后的修改仅在当前页面保留**，退出预览或刷新前请从「导出周报」下载本期 JSON。文件保留图片地址，不内嵌图片。相对图片地址仍从看板目录解析。复制示例时，示例标记不会自动移除。
- **收起右侧栏**　横向收起「本期目录」和「往期周报」所在侧栏，把腾出的宽度留给正文；需要导航时可展开。
- **只报送一期**　选择「导出周报」下载内嵌图片的独立 HTML，也可以在打印窗口选择 A4 纵向、关闭浏览器页眉和页脚后保存 PDF。

## 编写 JSON

| 文件 | 用途 |
| --- | --- |
| [部门周报模板.json](./部门周报模板.json) | 复制到仓库外填写。网页下载时会自动填入本机当天日期。 |
| [examples/weekly-report.json](./examples/weekly-report.json) | 一份完整样稿。三栏各两项，包含嵌套子标题、富文本、多图、简写和年度绩效图文和表格。 |
| [public/reports.json](./public/reports.json) | 看板默认加载的六期历史样稿，外层使用 `reports` 数组。 |
| [agent.md](./agent.md) | 将本周原始记录和图片整理成富文本 JSON 的字段、示例与导入核对清单。 |
| [schema/weekly-report.schema.json](./schema/weekly-report.schema.json) | 面向文件生成端的 JSON Schema；导入时还会检查自然周冲突等业务规则。 |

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
| 条目 `title`、`content` | 每条须有标题和至少一段内容或一个子项。可交错排列纯文本字符串、富文本、图片和表格对象。图片的 `caption` 可省略。 |
| 条目 `text`、`images` | 先文后图的简写，支持仅文或仅图。图片地址放在数组中。同一条不能与 `content` 混用。 |
| 条目 `children` | 可选数组，子项和父项的字段相同。每个顶层事项下最多再分三级。目录计数只统计顶层事项。 |
| `annualPerformance` | 必填。可沿用单张图片地址，也可写 `{"content":[...]}`，支持文字、图片和表格，或用 `text` 与 `images` 简写。 |
| `type: "table"` | 可放在任意正文或年度绩效的 `content`。使用等宽的二维 `rows`（1–100 行、1–12 列），单元格为字符串或 `text`／`markdown` 对象。可用 `caption` 和 `header` 指定标题、表头。 |
| `titleColor`／`sectionColors` | 可选，为周报、条目或各固定章节标题指定颜色。完整颜色列表和写法见 [agent.md](./agent.md)。 |

纯文本字符串和 `{"type":"text","text":"原文"}` 仍按字面显示。富文本用 `{"type":"markdown","text":"**重点**与 ==[green]达标=="}`。支持行内 Markdown 子集：`**加粗**`、`_斜体_`、`~~删除线~~`、反引号代码，以及扩展语法 `++下划线++`、`==黄色高亮==`、`==[green]绿色==`（也可用 `blue`、`pink`）。文字色与字体可用 `[color=green]...[/color]`、`[font=serif]...[/font]`。反斜杠可转义格式符。标题、图注保持纯文本；不执行 HTML，不自动加载 Markdown 链接或图片。

本机周报、草稿和最近删除均保存在当前浏览器，不上传、不跨设备同步。原稿的草稿按看板路径和原稿版本区分。浏览器数据未加密，不适合在共享设备留下内部周报；清理浏览器数据会清除本机记录，禁用存储也会影响保存。重要修改请及时下载 JSON 留档。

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
