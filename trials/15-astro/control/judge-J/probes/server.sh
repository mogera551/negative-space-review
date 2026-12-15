#!/bin/bash
# usage: server.sh start|stop [envs...]
cd /home/user/arms/J/app
if [ "$1" = stop ]; then pkill -f "dist/server/entry.mjs" ; sleep 0.5; exit 0; fi
pkill -f "dist/server/entry.mjs"; sleep 0.5
PORT=${PORT:-4321} HOST=127.0.0.1 nohup node dist/server/entry.mjs > /tmp/srv.log 2>&1 &
sleep 1.2
