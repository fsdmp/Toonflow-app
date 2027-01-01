# Toonflow 文档目录

[返回项目首页](../README.md)

## 团队协作

| 我想知道什么 | 从这里开始 |
| --- | --- |
| 现在谁在做什么，哪些事还不能动？ | [当前进度与交接](./team/handoff.md) |
| 项目怎么运行，改某个功能要看哪里？ | [项目导航](./team/projectMap.md) |
| 马来西亚演示版有哪些可选改动，如何拍板？ | [演示计划与选择表](./plans/malaysiaDemo.md) |
| 团队多租户怎样对齐单机演示版，哪些在后台配置？ | [多租户实施计划与验收表](./plans/multiTenantDemo.md) |

接手任务先看交接表，再看对应方案。交接表只放当前状态和下一步，具体范围、取舍、验收结果写在同一份方案里。聊天中改变了决定，就把结论补回对应条目，方便没参加讨论的人跟上。

## 项目介绍

| README 语言 | 入口 |
| --- | --- |
| 简体中文 | [README](../README.md) |
| 繁體中文 | [README](./readme/readmeZhTw.md) |
| English | [README](./readme/readmeEn.md) |
| 日本語 | [README](./readme/readmeJa.md) |
| Русский | [README](./readme/readmeRu.md) |
| Tiếng Việt | [README](./readme/readmeVi.md) |
| ไทย | [README](./readme/readmeTh.md) |
| 한국어 | [README](./readme/readmeKo.md) |
| हिन्दी | [README](./readme/readmeHi.md) |
| Bahasa Indonesia | [README](./readme/readmeId.md) |
| Bahasa Melayu | [README](./readme/readmeMs.md) |
| Filipino | [README](./readme/readmeFil.md) |
| বাংলা | [README](./readme/readmeBn.md) |
| اردو | [README](./readme/readmeUr.md) |
| தமிழ் | [README](./readme/readmeTa.md) |
| తెలుగు | [README](./readme/readmeTe.md) |
| मराठी | [README](./readme/readmeMr.md) |
| ਪੰਜਾਬੀ | [README](./readme/readmePa.md) |
| العربية | [README](./readme/readmeAr.md) |
| فارسی | [README](./readme/readmeFa.md) |
| Türkçe | [README](./readme/readmeTr.md) |

项目介绍提供以上 21 种语言版本；[应用支持的语言](../README.md#languages)共 22 种，巴西葡萄牙语（`pt`）暂无项目介绍译版。

## 使用与开发

- [使用教程](https://qcn7xdsqgc4z.feishu.cn/docx/RXFqdgR2Xo0dXZxGfd0cZCGgnwf)：日常操作与创作流程。
- [开发与扩展指南](./development.md)：源码运行、插件扩展、桌面打包和更新发布。
- [Android 说明](../apps/mobile/readme.md)：ARM64 APK、本地运行、设备互联与构建。
- [贡献指南](../CONTRIBUTING.md)与[开发规范](../AGENTS.md)：参与项目的约定。
- [多语言维护说明](../packages/i18n/readme.md)：字典抽取、动态文案、前后端接入和语言回退。
- [多语言回归记录](../packages/i18n/regression.md)：已完成的检查与已知范围。
- [MCP 接入说明](../packages/mcp/README.md)：外部客户端连接与工具能力。

## 目录约定

```text
docs/
  readme.md          文档入口
  team/              团队共用、持续更新的信息
    handoff.md       当前工作、阻塞点、交接方法
    projectMap.md    启动方式、模块职责、代码入口
  plans/             每个独立需求一份方案，随工作推进更新
    malaysiaDemo.md  马来西亚演示版待选方案
  development.md     开发与扩展指南
  readme/            各语言项目介绍
  images/            标识、认证与社区图片
    screenshots/     产品截图
    sponsors/        赞助商图片
```

各子包的实现与维护说明保留在对应 `packages/` 目录。更新项目介绍时，以根目录 `README.md` 为准同步其余二十份译版；图片统一复用 `images/`，移动文件时同时更新 Markdown 和 HTML 中的相对链接。
