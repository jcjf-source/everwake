#!/bin/sh
# usage: run.sh <outfile> <command...>   (run from the repo root)
D=$(dirname "$0"); out=$1; shift
s=$(date +%s)
"$@" > "$D/$out" 2>&1
rc=$?
e=$(date +%s)
echo "$out | $* | exit $rc | $((e-s))s" >> "$D/commands.txt"
