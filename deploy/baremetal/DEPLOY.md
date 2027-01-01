# 裸机部署（单台 Linux · 多租户模式）

对应生产实例：`8.140.235.234` / `https://tf.offiai.cn/`（与 mistsee 同机不同目录）。2027-01-01 首次部署实录，本目录 `start.sh` / `stop.sh` / `restart.sh` 与服务器上的文件逐字一致；`rds-migrate.sh` 是去凭据模板版（服务器上的运行副本另存于 `run/`），`mt.env.example` 是密钥占位模板。

## 一、服务器布局（`/root/toonflow`）

```
/root/toonflow/
├── repo/        # 代码检出（GitHub master），build/ 为构建产物
├── data/        # 数据目录（TOONFLOW_DATA_DIR）
│   ├── startup.json          # 模式、adminPath（管理入口，随机生成，勿外泄/勿写进文档）
│   └── multiTenant/          # multiTenant.sqlite、modelSecret.key、projects/
├── logs/        # output.log（nohup 汇聚日志）
├── run/         # toonflow.pid、mt.env(600)、login-admin.sh + captcha-solve.ts（含凭据，不入库）、
│                # rds-migrate.sh（含真实连接信息的运行副本）、apisix-setup*.sh、构建包装脚本
├── build.bak/   # restart.sh 自动备份的上一版产物（回滚用）
└── start.sh / stop.sh / restart.sh
```

脚本里的 `/root/toonflow` 硬编码是有意保持与服务器现状一致，换机器时全局替换即可。

## 二、端口与进程

- 仅监听 `127.0.0.1:13000`（`TOONFLOW_SERVER_LOOPBACK=1`），公网一律走 APISIX 反代，不直接暴露；
- 进程管理对齐同机 mistsee 惯例：`nohup setsid` + pid 文件 + 启动健康门禁（curl 首页），**不用 systemd**（mistsee 生产同样未启用）；未提供 toonflow.service；
- SIGTERM 优雅退出；日常重启/升级用 `restart.sh`（备份 build → stop → start，新起失败自动回退，秒级中断、无蓝绿）。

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

## 五、构建与升级：混合流程（1.8G 内存机器的 OOM 规避）

服务器 2C/1.8G+6G swap：vite 浏览器端构建峰值 RSS 超 1.3G 会被内核 OOM 杀（exit 137），因此拆成两端：

1. **本机**（内存宽裕的 mac，同 commit 检出）：`bun --bun run build` 产出 `build/{web,tools,ext}` → 打 tar scp 上去。
   必须 `bun --bun`（或把 PATH 限制为只剩 bun）：系统 node 会经 .bin/vite 抢跑且加载不了 .ts 的 vite 配置。
2. **服务器**（受限 `PATH=/root/.bun/bin:/usr/local/bin` 包装脚本跑 `make build`）：产出 modules、server bundle 等；
   解开 scp 来的 web/tools/ext 放进 build/，再跑 `apps/server` 的 `stageModules` 把 build/multiTenant 合成官方交付布局
   （其中 `adminShell.mt.js` / `memberShell.mt.js` 来自 apps/web 的 build:modules，属本机构建产物，服务器构建缺了它首启会 ENOENT）。
3. `sh /root/toonflow/restart.sh` 生效（自动备份上一版，失败回退）。

**升级 = 同一流程换新 commit。**数据目录 `/root/toonflow/data` 升级不动。

首次开荒工具链（一次性）：bun 1.4.5（/root/.bun）、ffmpeg/ffprobe 静态版（/usr/local/bin）、whisper.cpp 源码编译出 whisper-cli（/usr/local/bin，Linux 无 Windows 那套运行时回退）、google-noto-sans-cjk-ttc 字体 + fontconfig。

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
