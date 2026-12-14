# 周报看板开发指南

本文件适用于整个仓库。若任务是将原始部门材料整理成周报，请按 [agent.md](./agent.md) 写作，无需改动前端。

## 先确认要改的部分

| 任务 | 入口 |
| --- | --- |
| JSON 字段、日期、检索与周次 | [src/model.ts](./src/model.ts) 的 `parseReports`、[src/weekly.ts](./src/weekly.ts) |
| 加载、今日、本周、历史、临时导入 | [src/main.tsx](./src/main.tsx)、[src/Dialogs.tsx](./src/Dialogs.tsx) |
| 三栏正文、图集与移动端 | [src/Board.tsx](./src/Board.tsx)、[src/Media.tsx](./src/Media.tsx)、[src/style.css](./src/style.css) |
| 本期目录和往期周报的独立收起与展开 | [src/SidebarPanel.tsx](./src/SidebarPanel.tsx)、[src/Board.tsx](./src/Board.tsx)、[src/style.css](./src/style.css) |
| 编辑模式、图文和本机草稿 | [src/Editor.tsx](./src/Editor.tsx)、[src/RichEditor.tsx](./src/RichEditor.tsx)、[src/drafts.ts](./src/drafts.ts)、[src/editor.css](./src/editor.css) |
| 表格协议、表格编辑、阅读／打印 | [src/table.ts](./src/table.ts)、[src/TableEditor.tsx](./src/TableEditor.tsx)、[src/ReportTable.tsx](./src/ReportTable.tsx)、[src/table.css](./src/table.css) |
| 行内 Markdown 与安全渲染 | [src/inline.ts](./src/inline.ts)、[src/Formatted.tsx](./src/Formatted.tsx) |
| 单期 JSON、HTML 与 A4 打印 | [src/Paper.tsx](./src/Paper.tsx)、[src/paper.css](./src/paper.css) |
| 全量离线看板与图片解析 | [scripts/offline.mjs](./scripts/offline.mjs)、[src/assets.ts](./src/assets.ts) |

## 保持的行为

- 面向部门负责人和董事长。正文固定按 Highlight、Lowlight、Need Help 展示多条有标题的图文，每条下可再分最多三级子标题。年度绩效放在最后；它和正文都支持有序文字、图片及表格，旧版年度绩效单张图片地址仍有效。屏幕、打印和独立 HTML 使用相同内容顺序。
- 一周从周一到周日，最多一份报告。今日按本机日期精确匹配。本周按周匹配。首页可回退到历史记录，保留原日期和示例标识。
- 数据入口统一使用 `parseReports`。普通文字、标题与图注按纯文本渲染；仅 `markdown` 段落启用行内格式白名单，禁止直接渲染原始 HTML。颜色、字体、字号只使用可验证的预设；表格与标题的表现应在独立 HTML 和打印中保持。保留相对图片路径、HTTP(S) 地址校验，以及子目录部署能力。
- 公开原稿不可由编辑器删除或改写。新建、复制、调整日期、删除与恢复只影响当前浏览器保存的本机周报或草稿，不能覆盖其他周次。导入文件的预览和修改仅在当前页面保留，不读写本机草稿。草稿恢复时也要校验图片地址；只有未完成的草稿允许空标题或空段落，导出前必须严格校验。
- 内容操作要保留未修改条目、图文顺序与三级子项限制。新增或复制后保持焦点可达；撤销结构编辑时不回滚其他正文修改。
- 独立 HTML 仅包含选中报告及其内嵌图片，不能附带应用脚本、其他期次或完整 JSON。单期 JSON 保留图片地址，不内嵌图片。全量离线看板会嵌入全部历史和本地图片。

## 修改与验证

使用 Node.js 24 和 npm。首次运行 `npm ci`，本地预览用 `npm run dev`。不要直接修改构建产物。

1. 先为行为变更补充测试。数据规则变更时，对照 [单期样稿](./examples/weekly-report.json)、[历史数据](./public/reports.json)、[下载模板](./部门周报模板.json)、README 与写作指南。网页下载模板复用根目录 JSON，仅日期随本机更新。
2. 跑 `npm test`，检查解析、非法输入、日期边界、示例数据与图片。跑 `npm run offline`，它会先执行 TypeScript 检查和 Vite 生产构建。
3. 按改动范围验证桌面与手机，重点检查今日无记录、历史搜索、侧栏分别收放、三级子项和绩效图文的富文本编辑、草稿恢复、导入退出、图片放大与 A4 打印。改动导出时，断网打开单期 HTML 和全量离线看板，确认两者的数据范围。
4. 发布前运行 `npm audit` 和 `git diff --cached --check`，逐项检查待提交的文件。只提交虚构样稿，保留 `sample: true`。真实报告、内部链接、密钥、导出件、个人路径和调试记录均不得进入公开仓库。
