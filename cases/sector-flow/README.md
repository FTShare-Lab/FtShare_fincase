# 板块资金动向

[案例库入口](https://etf.jtxaionline.com/cases/sector-flow/) · [独立看板](https://etf.jtxaionline.com/suf)

跟踪沪深行业和概念板块的分钟主力净流入，支持近一周交易日回放、成分股查看及 PNG 导出。数据核验面板提供来源、时间和覆盖情况。

正式页面从既有 FtShare 行情服务读取交易日与当日快照。实时曲线使用 v4 分钟接口，历史曲线使用 v2 分钟接口。缺失分钟保留断点，盘后核定单独展示。

发布流程通过 `FTSHARE_SECTOR_FRONTEND` 提供前端目录，仅打包 HTML、绘图、交互和行情读取脚本。公开仓库独立构建时提供原站入口。
