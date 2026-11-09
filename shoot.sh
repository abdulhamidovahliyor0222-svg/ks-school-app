#!/bin/bash
# usage: ./shoot.sh outdir/name "query" [width] [height]
W=${3:-390}; H=${4:-844}; mkdir -p "$(dirname shots/$1)"
google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=$W,$H --virtual-time-budget=6000 --screenshot=shots/$1.png "http://localhost:${PORT:-8788}/?demo=1&real=1&shot=1&$2" 2>/dev/null
