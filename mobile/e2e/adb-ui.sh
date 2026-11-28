#!/usr/bin/env bash
# Tiny UI driver for the emulator: find views by text / accessibility label and tap them.
set -u
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml 2>/dev/null; }

# center of the first node whose text or content-desc matches (regex)
find_center() {
  dump | python3 -c '
import re, sys
xml = sys.stdin.read()
pat = re.compile(sys.argv[1])
for m in re.finditer(r"<node [^>]*>", xml):
    n = m.group(0)
    t = re.search(r" text=\"([^\"]*)\"", n).group(1)
    d = re.search(r" content-desc=\"([^\"]*)\"", n).group(1)
    cls = re.search(r" class=\"([^\"]*)\"", n).group(1)
    if pat.search(t) or pat.search(d) or pat.search(cls):
        b = list(map(int, re.findall(r"\d+", re.search(r" bounds=\"([^\"]*)\"", n).group(1))))
        print((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)
        break
' "$1"
}

tap() { # tap <regex> [tries]
  local tries=${2:-15}
  for _ in $(seq 1 "$tries"); do
    local c; c=$(find_center "$1")
    if [ -n "$c" ]; then adb shell input tap $c; echo "tap '$1' at $c"; return 0; fi
    sleep 2
  done
  echo "NOT FOUND: $1"; return 1
}

has() { dump | grep -qE "$1"; }

wait_for() { # wait_for <regex> [seconds]
  local secs=${2:-40}
  for _ in $(seq 1 $((secs / 2))); do has "$1" && { echo "seen '$1'"; return 0; }; sleep 2; done
  echo "TIMEOUT waiting for: $1"; return 1
}

typetext() { adb shell input text "$1"; }
shot() { adb exec-out screencap -p > "$1"; }
