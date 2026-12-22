#!/bin/sh
# build_all.sh <python with bpy> <out> <hdri> <jobs> [names...]
P=$1; O=$2; H=$3; J=$4; shift 4; D=$(dirname "$0")
[ $# -eq 0 ] && set -- colossus command goliath mammoth boar warden lynx jackal raider hailstorm vulture wasp mgnest atgun howitzer sam rail depot barricade mine falcon rifle rocket conscript breaker heli truck heavy flak
printf '%s\n' "$@" | xargs -P "$J" -I{} sh -c "\"$P\" \"$D/build.py\" \"$O\" \"$H\" 6 {} > \"$O/{}.log\" 2>&1 && echo ok {} || echo FAIL {}"
