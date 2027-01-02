#!/bin/sh
# 升级重启：有 build.next（CI 同步来的新产物）时先替换 build/；备份当前 build/，新起失败自动回退（无蓝绿，秒级中断）。
set -e
DIR=/root/toonflow; REPO=$DIR/repo; NEXT=$REPO/build.next
[ -f "$NEXT/server/index.js" ] || NEXT=    # 没有完整的新产物就只是重启
[ -d "$REPO/build/server" ] && { rm -rf "$DIR/build.bak"; cp -R "$REPO/build" "$DIR/build.bak"; }
sh "$DIR/stop.sh"
[ -n "$NEXT" ] && { rm -rf "$REPO/build"; mv "$NEXT" "$REPO/build"; }
sh "$DIR/start.sh" || {
  echo '✗ 新版本启动失败，回退上一版产物'; rm -rf "$REPO/build"; cp -R "$DIR/build.bak" "$REPO/build"
  sh "$DIR/start.sh"; exit 1
}
echo "✓ 升级完成 $(date '+%F %T')"
