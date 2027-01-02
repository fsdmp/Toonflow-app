#!/bin/sh
# 升级重启：有 build.next（CI 同步来的新产物）时先替换 build/；备份当前 build/，新起失败自动回退（无蓝绿；仅重启秒级中断，切换版本约 20 秒）。
set -e
DIR=/root/toonflow; REPO=$DIR/repo; NEXT=$REPO/build.next
[ -f "$NEXT/server/index.js" ] || NEXT=    # 没有完整的新产物就只是重启
[ -d "$REPO/build/server" ] && { rm -rf "$DIR/build.bak"; cp -R "$REPO/build" "$DIR/build.bak"; }
sh "$DIR/stop.sh"
# ACT: 旧进程常被 stop.sh 强杀（SIGTERM 路径等不到长连接关闭），来不及注销多实例租约，新版本启动会报
# "其他版本仍在运行"退出。租约为 12 秒（apps/server/src/utils/multiTenant/deployment.ts 的 lease），统一等它过期再起。
# 上限：每次切换固定多等十几秒；stop.sh 能保证优雅退出后可改为仅强杀时等待。
[ -n "$NEXT" ] && { sleep 13; rm -rf "$REPO/build"; mv "$NEXT" "$REPO/build"; }
sh "$DIR/start.sh" || {
  echo '✗ 新版本启动失败，回退上一版产物'; rm -rf "$REPO/build"; cp -R "$DIR/build.bak" "$REPO/build"
  sh "$DIR/start.sh"; exit 1
}
echo "✓ 升级完成 $(date '+%F %T')"
