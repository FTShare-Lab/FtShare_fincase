# FtShare FinCases · 金融应用案例集

基于 [**FtShare 数据服务**](https://ftai.chat/ftshare?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) 的开源金融应用案例集。在线浏览交互看板，参考已公开的案例源码，也欢迎通过 Fork 和 Pull Request 贡献案例。

[浏览 FtShare FinCases](https://etf.jtxaionline.com/?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) · [开源社区](https://etf.jtxaionline.com/contribute/?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) · [贡献指南](CONTRIBUTING.md)

| 产品 | 用它观察 | 入口 |
|---|---|---|
| **A股 ETF 资金观测台** | 成交异动雷达、20／60日双基准、分钟成交与宽基净申赎 | [在线体验](https://etf.jtxaionline.com/etf/?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem#radar) · [源码与部署](cases/etf/) |
| **A股 VIX 波动与资金观察台** | 六类指数的恐慌指数、ETF价格与净申赎 | [在线体验](https://etf.jtxaionline.com/vix/?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) · [产品介绍](cases/vix/)（目前只公开产品入口） |
| **股指期货基差监测** | 四个股指的年化基差、期现点差与指数走势 | [在线体验](https://etf.jtxaionline.com/basis/?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) · [源码与说明](cases/basis/) · 内测数据 · FtShare 数据接口即将上线，敬请期待 |
| **宽基 ETF 份额背离信号** | FtShare 日频净申赎与指数涨跌的背离、信号密度和历史事件检验 | [在线体验](https://etf.jtxaionline.com/cases/etf-divergence/?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) · [数据与计算说明](cases/etf-divergence/) |

## 运行 ETF 看板

需要 Node.js 24+。

```sh
git clone https://github.com/FTShare-Lab/FtShare_fincase.git
cd FtShare_fincase/cases/etf
npm ci
npm run dev
```

打开 [http://127.0.0.1:8080](http://127.0.0.1:8080)。[获取 FtShare API Key](https://ftai.chat/me/profile?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem)，按 [部署指南](cases/etf/docs/deployment.md) 接入行情和自动更新。

ETF 看板打开即显示完整图框，数据在图内加载；支持历史对照、日期筛选、手机浏览和深浅主题。[查看功能与数据图](cases/etf/README.md)

## 项目目录

- `site/` 存放共享侧栏、贡献页和内置案例目录。
- `cases/etf/`：ETF 看板源码、示例、截图和部署说明。
- `cases/vix/` 目前只公开 VIX 产品入口和说明。
- `cases/basis/` 存放股指期货基差看板与合成样例。
- `cases/etf-divergence/` 存放宽基 ETF 份额背离看板及数据核验脚本。
- `cases/workbench/` 存放本地示例和 Agent API 实现。

ETF 项目由仓库根目录迁至 `cases/etf/`。已有部署请将项目根目录改为 `cases/etf`，构建命令与输出目录不变。

站点根路径直接展示 ETF 资金观测台，其他看板通过左侧案例导航切换。运行 `node scripts/build-case-library.mjs` 可以校验社区配置并生成案例目录。完整网站使用下方的 Pages 构建流程。

### 生成案例库 Pages 候选包

以下命令均从仓库根目录运行。两种构建都需要将 `VIX_STAGE_DIR` 设为已有 VIX 发布产物的目录，包含页面、脚本和日频快照。首次体验可直接按上文启动独立的 ETF 看板，无需准备 VIX 产物。

**本地演示**

ETF 使用仓库内的演示数据，用于验证页面与打包。

```sh
npm --prefix cases/etf ci
DATA_MODE=demo npm --prefix cases/etf run build
FTSHARE_LOCAL_DEMO=1 node scripts/stage-case-library-pages.mjs --vix "$VIX_STAGE_DIR"
```

**正式构建**

使用经核验的 FtShare 实际数据。先导出环境变量 `FTSHARE_SEED_FILE`、`FTSHARE_DIVERGENCE_SNAPSHOT` 和 `FTSHARE_BASIS_PROJECTION`，依次指向从归档恢复的 ETF 快照（JSON）、ETF 背离行情投影和基差图表数据。请为这些输入和 `VIX_STAGE_DIR` 使用绝对路径。

```sh
npm --prefix cases/etf ci
DATA_MODE=live ENABLE_RADAR=1 npm --prefix cases/etf run build
FTSHARE_LOCAL_DEMO=0 node scripts/stage-case-library-pages.mjs --vix "$VIX_STAGE_DIR"
```

构建命令返回新生成的 `dist/case-library-pages-*` 目录。正式案例由 `site/cases.json` 登记，目录接口为 `/api/cases`。Agent API 入口为 `/api`。提交案例通过 GitHub Fork 和 PR 完成。

## 参与贡献

欢迎外部用户改进文档、修复问题、完善图表或贡献新的金融应用案例。**不需要加入组织，也不需要原仓库写权限**：

1. 登录 GitHub，在本仓库右上角点击 **Fork**，创建自己的副本。
2. 在自己的 Fork 中创建分支，修改后运行对应检查。
3. 点击 **Contribute → Open pull request**，向 `FTShare-Lab/FtShare_fincase` 的 `main` 提交 PR。
4. 说明改动目的、测试结果；界面改动附截图，等待维护者审核。

PR 是合并建议，提交后不会直接修改主分支或正式网站。修正文档也可以直接在自己的 Fork 网页中编辑，不必先配置数据服务。

[完整贡献流程与命令示例](CONTRIBUTING.md) · [ETF 开发要求](cases/etf/CONTRIBUTING.md) · [报告问题或提出建议](https://github.com/FTShare-Lab/FtShare_fincase/issues)

## FtShare 数据服务

FtShare 为 AI Agent、量化研究和金融应用提供数据服务，支持 [Python SDK](https://github.com/FTShare-Lab/FTShare-python-sdk?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem)、[MCP](https://github.com/FTShare-Lab/FTShare-MCP?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) 和 [Skill](https://github.com/FTShare-Lab/FTShare-skill?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem)。

[了解 FtShare](https://ftai.chat/ftshare?utm_source=ftshare_fincase&utm_medium=referral&utm_campaign=ftshare-ecosystem) · [贡献指南](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [MIT](LICENSE) · [第三方许可](cases/etf/THIRD_PARTY_NOTICES.md)
