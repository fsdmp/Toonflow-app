#!/bin/sh
# toonflow 启动（对齐 mistsee 惯例：nohup setsid + pid + 健康门禁）。
# 管理员已持久化在数据库里；忘记密码时临时加回 TOONFLOW_ADMIN_USER/PASSWORD 重启一次即可重置。
# TOONFLOW_MULTI_TENANT_SECRET 在 /root/toonflow/run/mt.env（内容 = 数据目录 multiTenant/modelSecret.key），
# 是 MySQL 多实例共用主密钥，切换 RDS 前必须配置；SQLite 阶段配同一把钥无任何变化。
set -e
DIR=/root/toonflow; REPO=$DIR/repo; PORT=13000; PID=$DIR/run/toonflow.pid
mkdir -p "$DIR/run" "$DIR/logs" "$DIR/data"
[ -f "$DIR/run/mt.env" ] || { echo '✗ 缺少 /root/toonflow/run/mt.env'; exit 1; }
. "$DIR/run/mt.env"
cd "$REPO"
nohup setsid env TOONFLOW_MULTI_TENANT_SECRET="$TOONFLOW_MULTI_TENANT_SECRET" \
    TOONFLOW_MODE=multiTenant TOONFLOW_SERVER_PORT=$PORT \
    TOONFLOW_SERVER_LOOPBACK=1 TOONFLOW_DATA_DIR=$DIR/data NODE_ENV=production \
    /root/.bun/bin/bun build/server/index.js >> "$DIR/logs/output.log" 2>&1 &
echo $! > "$PID"
sleep 4
kill -0 $(cat "$PID") 2>/dev/null || { echo '✗ 进程未起'; tail -20 "$DIR/logs/output.log"; exit 1; }
curl -sf "http://127.0.0.1:$PORT/" >/dev/null || { sleep 4; curl -sf "http://127.0.0.1:$PORT/" >/dev/null || { echo '✗ 健康检查不通'; tail -20 "$DIR/logs/output.log"; exit 1; }; }
echo "✓ toonflow 已启动（127.0.0.1:$PORT）"
