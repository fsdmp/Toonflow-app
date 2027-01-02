# 裸机部署（单台 Linux · 多租户模式）

对应生产实例：`8.140.235.234` / `https://tf.offiai.cn/`（与 mistsee 同机不同目录）。2027-01-01 首次部署实录，2027-01-02 起构建与升级改为 GitHub Actions（见五）。本目录 `start.sh` / `stop.sh` / `restart.sh` 与服务器上的文件逐字一致；CI 只同步 `repo/build/`，不同步脚本，改了脚本要手动复制到 `/root/toonflow/`。`rds-migrate.sh` 是去凭据模板版（服务器上的运行副本另存于 `run/`），`mt.env.example` 是密钥占位模板。

## 一、服务器布局（`/root/toonflow`）

```
/root/toonflow/
├── repo/
│   ├── build/        # 当前运行的构建产物（CI 同步）
│   └── build.next/   # CI 刚同步、尚未切换的新产物，restart.sh 切换后消失
├── data/        # 数据目录（TOONFLOW_DATA_DIR）
│   ├── startup.json          # 模式、adminPath（管理入口，随机生成，勿外泄/勿写进文档）
│   └── multiTenant/          # multiTenant.sqlite、modelSecret.key、projects/
├── logs/        # output.log（nohup 汇聚日志）
├── run/         # toonflow.pid、mt.env(600)、login-admin.sh + captcha-solve.ts（含凭据，不入库）、
│                # rds-migrate.sh（含真实连接信息的运行副本）、apisix-setup*.sh
├── build.bak/   # restart.sh 自动备份的上一版产物（回滚用）
└── start.sh / stop.sh / restart.sh
```

脚本里的 `/root/toonflow` 硬编码是有意保持与服务器现状一致，换机器时全局替换即可。`repo/` 原是 GitHub master 的代码检出，CI 部署后运行时只读 `repo/build/`；目录里的 `toonflow-web.tgz`、`toonflow-tools-ext.tgz`、`run-build.sh`、`run-server-build.sh`、`build*.log`、`*.pid` 是手动构建时期的遗留，不再使用。

## 二、端口与进程

- 仅监听 `127.0.0.1:13000`（`TOONFLOW_SERVER_LOOPBACK=1`），公网一律走 APISIX 反代，不直接暴露；
- 进程管理对齐同机 mistsee 惯例：`nohup setsid` + pid 文件 + 启动健康门禁（curl 首页），**不用 systemd**（mistsee 生产同样未启用）；未提供 toonflow.service；
- SIGTERM 优雅退出（有在线用户时服务端等不到长连接关闭，`stop.sh` 会在 4 秒后强杀）；日常重启/升级用 `restart.sh`：存在 `repo/build.next` 时备份 build → stop → 等多实例租约过期（13 秒，见五）→ 换成新产物 → start，否则只是 stop → start；新起失败自动回退 `build.bak`，无蓝绿。

## 三、环境变量与凭据

| 变量 | 说明 |
|---|---|
| `TOONFLOW_MULTI_TENANT_SECRET` | 多实例共用主密钥，来自 `run/mt.env`（做法见 `mt.env.example`）。迁 MySQL 前必须配置并重启 |
| `TOONFLOW_MODE=multiTenant` | 多租户模式 |
| `TOONFLOW_SERVER_PORT=13000` / `TOONFLOW_SERVER_LOOPBACK=1` | 端口与仅回环 |
| `TOONFLOW_DATA_DIR=/root/toonflow/data` | 数据目录 |
| `TOONFLOW_ADMIN_USER/PASSWORD` | **仅首次开荒用**：确认管理员能登录后必须从 start.sh 移除，否则每次重启都会把 UI 里改过的管理员密码重置回环境变量的值；忘记密码时临时加回重启一次即重置 |

管理入口 adminPath 在 `data/startup.json`，每实例随机生成；管理员账号体系（含验证码登录）由应用自己管理。

## 四、APISIX 反代（80/443 由同机 APISIX 掌管）

admin key 复用同机 mistsee 的 `.deploy.env`（只读）。三件套（id 均为 `toonflow`）：

```sh
KEY=$(grep -oP '^APISIX_ADMIN_KEY=\K.*' /root/mistsee/api/.deploy.env)
API=http://127.0.0.1:9180/apisix/admin
# 1) ssl：复用 acme.sh 泛域名证书 *.offiai.cn，snis=["tf.offiai.cn"]
jq -n --arg cert "$(cat /root/.acme.sh/offiai.cn_ecc/fullchain.cer)" \
      --arg key  "$(cat /root/.acme.sh/offiai.cn_ecc/offiai.cn.key)" \
      '{cert:$cert, key:$key, snis:["tf.offiai.cn"]}' > /tmp/tf-ssl.json
curl -s -X PUT "$API/ssls/toonflow" -H "X-API-KEY: $KEY" -H 'content-type: application/json' -d @/tmp/tf-ssl.json; rm -f /tmp/tf-ssl.json
# 2) upstream：本机回环 13000，长超时（LLM 生成与媒体任务耗时长）。注意字段是 read，写 recv 会被校验拒绝
curl -s -X PUT "$API/upstreams/toonflow" -H "X-API-KEY: $KEY" -H 'content-type: application/json' \
  -d '{"type":"roundrobin","nodes":{"127.0.0.1:13000":1},"timeout":{"connect":5,"send":300,"read":300}}'
# 3) route：host 路由 + WebSocket（画布协作/插件网关的 WS Upgrade 必需；SSE 默认透传，生产已实证）
curl -s -X PUT "$API/routes/toonflow" -H "X-API-KEY: $KEY" -H 'content-type: application/json' \
  -d '{"uri":"/*","host":"tf.offiai.cn","upstream_id":"toonflow","enable_websocket":true}'
```

- ⚠ **证书续期联动**：acme.sh cron 只更新磁盘文件，不更新 etcd；泛域名证书续期后必须重 PUT 一次 ssl 对象（mistsee 各域名同样机制）。当前证书 2027-02-22 到期。
- 大文件上传遇 413 时，在 route 上调大 `client_max_body_size`。

## 五、构建与升级：GitHub Actions（`.github/workflows/deploy.yml`）

构建全部在 GitHub runner 上完成，服务器只做"收产物、重启"，不再在服务器上构建（1.8G 内存跑 vite 会被 OOM 杀）。

**触发**：push `master` 自动部署，也可在 Actions 页手动触发。同一时间只跑一个部署，进行中的不会被取消（重启步骤被中断会让站点停在已停止状态），多次推送按顺序依次部署。

**流程**：

1. runner（ubuntu-24.04，Bun 1.4.5）`bun install` → `buildStandalone.ts` 全量构建 → `stageModules` 把 `build/multiTenant` 合成运行时读取的交付布局（与 Dockerfile 的 delivery 目录一致）。
2. `rsync --checksum --link-dest` 把 `build/` 同步到服务器 `repo/build.next/`：与正在运行的 `repo/build/` 逐文件比对，内容相同的在服务器本地硬链接，只传变化的文件。首次实测（2027-01-02，对着手动构建的产物比对）：2059 个文件只传 249 个，压缩后发送 15.5MB、10 秒完成。校验完成前服务器不碰当前 `build/`。
3. `ssh` 执行 `restart.sh`：备份 → stop → 等租约过期 → 把 `build.next` 换成 `build` → start，新起失败自动回退。切换版本时站点中断约 20 秒；仅重启（没有 `build.next`）时秒级。

**为什么切换要等 13 秒**：多实例协调器（`apps/server/src/utils/multiTenant/deployment.ts`）给每个进程 12 秒租约、每秒续租，正常退出时注销。旧进程被 `stop.sh` 强杀时来不及注销，新版本启动看到未过期的旧成员租约会报"其他版本仍在运行"（409）并退出。等租约过期再起是 README「已部署站点如何升级」写明的做法。

**Secrets**（仓库 Settings → Secrets and variables → Actions，与 cc-excel-web 同名同值）：`ALIYUN_HOST`（`8.140.235.234`）、`ALIYUN_SSH_KEY`（root 登录私钥）。服务器主机指纹固定写在 workflow 里，不接受首次连接自动信任。

**版本号**：每次部署 `appVersion` 取 `2.0.<run_number>`，逐次递增。服务端用 `data/tools/initialized` 与版本号比较，决定是否把内置 tools/ext 重新同步到数据目录（`apps/server/src/utils/plugins/initialize.ts`），版本号不变时改了插件也不会更新。

**系统 node**：runner 自带 node v20，`.bin/vite` 带 `#!/usr/bin/env node` shebang，系统 node 加载不了 `.ts` 的 vite 配置。workflow 把 `node → bun` 垫片放在 PATH 最前面，与 Dockerfile 的 `oven/bun` 环境一致。

**升级**：合并或推送到 master 即可。数据目录 `/root/toonflow/data` 不动，多租户启动时自动执行模块迁移；跨版本升级涉及表结构变更时仍需维护窗口（见 README「已部署站点如何升级」）。

**回滚**：新版本在接管前失败（租约冲突、缺文件、起不来）时 `restart.sh` 自动回退到 `build.bak`，2027-01-02 首次部署时实际触发过一次，站点中断 26 秒后恢复。

**注意新版本一旦成功接管就不能直接退版**：接管会把版本号写进数据库并执行迁移，之后再用旧版本启动会被"该数据库已由更高版本接管，不能用旧程序直接启动"拒绝，`restart.sh` 的自动回退在这种情况下也救不回来。需要退版时按 README「已部署站点如何升级」第 4 条，用升级前的数据目录备份处理。所以涉及表结构变更的升级，动手前先冷备 `data/`（见七）。

手动回到上一版（仅限新版本尚未接管时）：

```sh
rm -rf /root/toonflow/repo/build && cp -R /root/toonflow/build.bak /root/toonflow/repo/build
sh /root/toonflow/restart.sh
```

只回滚程序，不回滚数据库迁移。

首次开荒工具链（一次性）：bun 1.4.5（/root/.bun）、ffmpeg/ffprobe 静态版（/usr/local/bin）、whisper.cpp 源码编译出 whisper-cli（/usr/local/bin，Linux 无 Windows 那套运行时回退）、google-noto-sans-cjk-ttc 字体 + fontconfig。服务器只需要这些运行时依赖，不再需要编译工具链。

## 六、RDS MySQL 迁移

0) 前置：RDS 建好**空库**（utf8mb4）并授权账号读写（迁移要求目标库为空）；`TOONFLOW_MULTI_TENANT_SECRET` 已配置且服务以它重启过。
1) 服务器上 `DB_HOST=... DB_USER=... DB_PASSWORD=... sh rds-migrate.sh`（或管理后台「数据库」页图形化操作，两者等价）：
   `database/test` 校验连通与空库；`database/migrate` 暂停写操作、全量拷贝、把目标库写进 startup.json；进度可查 `database/get`。
2) `sh /root/toonflow/restart.sh` 生效；验证管理员登录正常、后台「数据库」显示 MySQL、再次重启仍是 MySQL。

坑（实录）：账号能登录但 `database/test` 报 `这个账号没有访问这个库的权限`（MySQL `ER_DBACCESS_DENIED_ERROR`）= 没建库或没授权（RDS 控制台「数据库管理」建库时勾选授权该账号读写）；白名单/密码问题在连接层就会报别的错。

## 七、备份

- 全部状态集中在 `/root/toonflow/data`：停服后 `tar` 整目录即冷备（SQLite、modelSecret.key、projects/、startup.json）；
- `modelSecret.key` 丢失 = 加密存储的供应商凭据等永远解不开，**必须**随备份保存；上了 MySQL 后同样保留（环境变量取的就是它的值）；
- 上量后建议 cron 定期备份到本机另一目录或 OSS；数据库切到 RDS 后由 RDS 自动备份/快照接管数据库部分，startup.json（含 database 连接配置）仍需文件级备份。
