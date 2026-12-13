# 周报看板开发指南

本文件适用于整个仓库。若任务是将原始部门材料整理成周报，请按 [agent.md](./agent.md) 写作，无需改动前端。

## 先确认要改的部分

| 任务 | 入口 |
| --- | --- |
| JSON 字段、日期、检索与周次 | [src/model.ts](./src/model.ts) 的 `parseReports`、[src/weekly.ts](./src/weekly.ts) |
| 加载、今日、本周、历史、临时导入 | [src/main.tsx](./src/main.tsx)、[src/Dialogs.tsx](./src/Dialogs.tsx) |
| 三栏正文、图集与移动端 | [src/Board.tsx](./src/Board.tsx)、[src/Media.tsx](./src/Media.tsx)、[src/style.css](./src/style.css) |
| 单期 HTML 与 A4 打印 | [src/Paper.tsx](./src/Paper.tsx)、[src/paper.css](./src/paper.css) |
| 全量离线看板与图片解析 | [scripts/offline.mjs](./scripts/offline.mjs)、[src/assets.ts](./src/assets.ts) |
| 多周指标、事项追踪与来源 | [src/trends.ts](./src/trends.ts)、[src/insights.ts](./src/insights.ts) |
| 模型请求、回答校验与本机服务 | [src/AiDialog.tsx](./src/AiDialog.tsx)、[src/aiProtocol.ts](./src/aiProtocol.ts)、[scripts/ai-server.mjs](./scripts/ai-server.mjs)、[接入指南](./docs/AI趋势分析.md) |

## 保持的行为

- 面向部门负责人和董事长。正文固定按 Highlight、Lowlight、Need Help 展示多条有标题的图文，最后放一张年度绩效原图。屏幕、打印和独立 HTML 使用相同内容顺序。
- 一周从周一到周日，最多一份报告。今日按本机日期精确匹配。本周按周匹配。首页可回退到历史记录，保留原日期和示例标识。
- 数据入口统一使用 `parseReports`。文字按纯文本渲染。保留相对图片路径、HTTP(S) 地址校验，以及子目录部署能力。
- 导入文件只在当前页面预览。单期导出仅包含选中报告及其图片，不能附带应用脚本、其他期次或完整 JSON。全量离线看板会嵌入全部历史和本地图片。
- 趋势分析保留旧 JSON 兼容性。分别处理当周值与年度累计值，缺报不补零，事项未回报不推定完成。按部门、示例标记与所选时间范围隔离来源、模型回答和复核状态。
- 模型服务密钥只留在服务端。只在用户主动确认后发送所选文字资料和问题。导出多期 TXT 时保留来源和复核状态，不将多期结果混入单期 HTML 或打印内容。

## 修改与验证

使用 Node.js 24 和 npm。首次运行 `npm ci`，本地预览用 `npm run dev`。不要直接修改构建产物。

1. 先为行为变更补充测试。数据规则变更时，对照 [单期样稿](./examples/weekly-report.json)、[历史数据](./public/reports.json)、[下载模板](./部门周报模板.json)、README 与写作指南。网页下载模板复用根目录 JSON，仅日期随本机更新。
2. 跑 `npm test`，检查解析、非法输入、日期边界、示例数据与图片。跑 `npm run offline`，它会先执行 TypeScript 检查和 Vite 生产构建。
3. 按改动范围验证桌面与手机，重点检查今日无记录、历史搜索、导入退出、图片放大与 A4 打印。改动导出时，断网打开单期 HTML 和全量离线看板，确认两者的数据范围。
4. 发布前运行 `npm audit` 和 `git diff --cached --check`，逐项检查待提交的文件。只提交虚构样稿，保留 `sample: true`。真实报告、内部链接、密钥、导出件、个人路径和调试记录均不得进入公开仓库。

改动趋势分析时，使用六期样稿验证累计出货 7,199 万颗、计划 7,200 万颗及第 50 周单周成本 0.86 元/颗。检查缺报、范围切换、同名文件重新导入和错误引用。改动样稿、来源文本或顺序后，重新核对 [预生成简报](./src/sampleBrief.ts) 的指纹、引用和数字。用本地模拟服务验证请求和异常行为，避免将报告发送到未获授权的模型。
