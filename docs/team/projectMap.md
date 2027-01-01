# 项目导航

[文档首页](../readme.md) · [当前交接](./handoff.md) · [开发与扩展指南](../development.md)

## 第一次接手

这是一个多应用共用源码的仓库。日常网页开发只需要网页前端、业务后端和本地插件。先读 [仓库规范](../../AGENTS.md)，再看 [根目录命令](../../package.json) 和 [快捷命令](../../Makefile)。

在仓库根目录执行。先用 `bun --version` 确认 Bun（运行时）版本符合根配置，当前基线指定 1.4.5。

```sh
# 首次安装，按锁文件取依赖
bun install --frozen-lockfile

# 首次或修改节点、工具、文件扩展后执行一次
bun run dev:plugins

# 本机单机开发，只监听本机回环地址
TOONFLOW_SERVER_LOOPBACK=1 bun run dev --host 127.0.0.1
```

打开 [本机网页](http://127.0.0.1:5173/)，端口被占用时以终端为准。前端代理业务请求到本机 3000 端口。需要停止时在启动终端按 `Ctrl+C`。常规快捷命令 `make dev` 对应 `bun run dev`，不含依赖安装或插件构建，默认前端带 `--host`，监听范围与上面的本机命令不同。

不要同时启动多个进程写同一份开发数据。开发插件构建会覆盖 `data/` 下的同名开发产物。首次启动、平台要求和独立站点部署分别见[贡献指南](../../CONTRIBUTING.md)和[项目首页](../../README.md)。

## 从用户操作找代码

| 关心的能力 | 先读 | 继续追踪 |
| --- | --- | --- |
| 浏览器首次打开 | [入口](../../apps/web/src/main.ts) | [会话初始化](../../apps/web/src/bootstrap/multiTenant.ts) → [创作应用](../../apps/web/src/bootstrap/creation.ts) → [路由](../../apps/web/src/router/index.ts) |
| 首次引导和项目选择 | [快速开始](../../apps/web/src/pages/hello/index.vue)、[首页容器](../../apps/web/src/pages/home/index.vue) | [首页内容](../../apps/web/src/pages/home/pages/home/index.vue)、[项目状态](../../apps/web/src/stores/workspace.ts) |
| 编辑画布和文档 | [工作区](../../apps/web/src/pages/workspace/index.vue) | [画布](../../apps/web/src/pages/workspace/panels/canvas/)、[文档](../../apps/web/src/pages/workspace/panels/document/)、[节点插件](../../packages/nodes/) |
| 保存、打开文件 | [前端文件入口](../../apps/web/src/lib/workspaceFiles.ts) | [工作区接口](../../apps/server/src/routes/workspaces/) → [业务处理](../../apps/server/src/utils/workspace/) → [文件与存储](../../packages/file/) |
| 设置与语言 | [设置面板](../../apps/web/src/components/settings/index.vue)、[设置状态](../../apps/web/src/stores/settings.ts) | [外观和默认值](../../apps/web/src/lib/appearance.ts)、[语言注册](../../apps/web/src/lib/i18n.ts)、[多语言说明](../../packages/i18n/readme.md) |
| 智能助手与模型 | [助手界面](../../apps/web/src/components/agent/)、[智能体运行时](../../apps/server/src/agent/) | [工具](../../packages/tools/)、[技能](../../packages/skills/)、[模型调用](../../apps/server/src/utils/ai/)、[供应商契约与界面](../../packages/providers/) |
| 音视频 | [宿主播放器](../../apps/web/src/components/videoPlayer.vue)、[媒体处理](../../packages/ffmpeg/) | [服务端媒体工具](../../apps/server/src/utils/ffmpeg/)、[本地模型](../../apps/server/src/utils/localModel/) |
| 接口与启动 | [独立服务入口](../../apps/server/src/index.ts)、[应用装配](../../apps/server/src/app.ts) | [接口目录](../../apps/server/src/routes/)、[路由生成器](../../apps/server/src/core.ts)。不要手改生成的注册表 |
| 桌面、安卓、软件更新 | [桌面宿主](../../apps/desktop/)、[安卓说明](../../apps/mobile/readme.md)、[更新服务](../../apps/updateServer/readme.md) | 前两者复用网页和业务服务。更新服务单独运行，普通网页开发不需要它 |
| 团队站点 | [多租户基座](../../packages/multiTenantScaffold/)、[功能模块](../../packages/multiTenant/) | 涉及多租户工作先读[需求交接](../../.agent/multiTenantContext.md)，再读[开发规范](../../.agent/multiTenant.md) |

## 改动边界

- **网页与插件**　网页负责页面和工作区。节点、工具、文件扩展分别在 `packages/nodes/`、`packages/tools/`、`packages/ext/`。跨节点共享业务放在 [节点共享包](../../packages/nodeShared/)，脚手架保留通用构建和宿主能力。
- **源码与产物**　改源码，不直接编辑 `build/` 或 `data/`。前者存构建产物，后者存本机配置、插件等运行数据。用户工作目录可能单独存放。单机和多租户数据互相隔离。
- **文案与翻译**　界面写中文源文案。翻译、抽取、同步字典由需求提出人单独发起。插件可有独立字典，宿主切换语言不保证每个插件都有对应译文。
- **验证与交接**　网页改动可在根目录执行 `bun run --cwd apps/web typecheck` 和 `bun run --cwd apps/web build`。浏览器实际操作结果单独记录。只改文档时核对链接、引用和版本差异即可。不要为交接添加测试脚本。
