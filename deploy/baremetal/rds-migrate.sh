#!/bin/sh
# RDS MySQL 迁移（多租户 SQLite → MySQL）：登录 → database/test → database/migrate。
# 这是入库模板：连接信息全部来自环境变量，真实凭据只存在于服务器上的运行副本，绝不提交进仓库。
# 用法（服务器上）：
#   DB_HOST=<RDS地址> DB_USER=<账号> DB_PASSWORD=<密码> sh rds-migrate.sh
# 可选：DB_PORT（默认 3306）、DB_NAME（默认 toonflow）。
# 前置条件：
#   1) RDS 侧已建好空库（utf8mb4）并授权本账号读写：
#      CREATE DATABASE toonflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
#      GRANT ALL PRIVILEGES ON toonflow.* TO '<账号>'@'%';
#   2) start.sh 已加载 TOONFLOW_MULTI_TENANT_SECRET（做法见 mt.env.example）且服务以它重启过；
#   3) run/login-admin.sh（服务器本地件，内含管理员密码与验证码解码，不入库）可正常拿到会话。
# 等价的图形化路径：管理后台「数据库」页填写连接后点「迁移到这里」，两者调同一组 REST。
set -e
DB_HOST=${DB_HOST:?请在环境变量提供 RDS 地址}
DB_PORT=${DB_PORT:-3306}
DB_NAME=${DB_NAME:-toonflow}
DB_USER=${DB_USER:?请在环境变量提供 RDS 账号}
DB_PASSWORD=${DB_PASSWORD:?请在环境变量提供 RDS 密码}
# adminPath 每个实例随机生成，从服务器数据目录读，不硬编码。
AP=$(jq -r .adminPath /root/toonflow/data/startup.json)
BASE=http://127.0.0.1:13000
JAR=/root/toonflow/run/jar.txt
BODY=$(jq -nc --arg host "$DB_HOST" --argjson port "$DB_PORT" --arg database "$DB_NAME" \
      --arg user "$DB_USER" --arg password "$DB_PASSWORD" \
      '{settings:{driver:"mysql",config:{host:$host,port:$port,database:$database,user:$user,password:$password}}}')
sh /root/toonflow/run/login-admin.sh || { echo LOGIN_FAILED; exit 1; }
echo '--- database/test ---'
curl -s -b "$JAR" -X POST "$BASE$AP/api/multiTenant/database/test" -H 'content-type: application/json' -H "Origin: $BASE" -d "$BODY"; echo
echo '--- database/migrate ---'
curl -s -b "$JAR" -X POST "$BASE$AP/api/multiTenant/database/migrate" -H 'content-type: application/json' -H "Origin: $BASE" -d "$BODY"; echo
echo '完成后：sh /root/toonflow/restart.sh 生效；再验证管理员登录、后台「数据库」显示 MySQL、重启后仍是 MySQL。'
