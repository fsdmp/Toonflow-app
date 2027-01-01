#!/bin/sh
DIR=/root/toonflow; PID=$DIR/run/toonflow.pid
[ -f "$PID" ] && kill -TERM "$(cat $PID)" 2>/dev/null && sleep 2
pgrep -f "bun build/server/index.js" >/dev/null && { pkill -TERM -f "bun build/server/index.js"; sleep 2; }
pgrep -f "bun build/server/index.js" >/dev/null && { pkill -KILL -f "bun build/server/index.js"; echo '!! 强杀'; }
rm -f "$PID"; echo '✓ 已停止'
