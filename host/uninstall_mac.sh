#!/bin/sh
# Remove only the files installed by install_mac.sh.
set -eu

HOST_NAME='com.convenient_boj.runner'
INSTALL_DIR="$HOME/Library/Application Support/ConvenientBOJ"
CHROME_HOSTS="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"

rm -f "$CHROME_HOSTS/$HOST_NAME.json"
rm -f "$INSTALL_DIR/cboj_host.sh" "$INSTALL_DIR/cboj_host.py"
rmdir "$INSTALL_DIR" 2>/dev/null || true
rmdir "$CHROME_HOSTS" 2>/dev/null || true

printf '%s\n' 'Convenient BOJ Native Messaging 호스트를 제거했어요.'
printf '%s\n' 'Python, JDK, 컴파일러는 제거하지 않았어요.'
