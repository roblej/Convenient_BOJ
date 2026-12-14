#!/bin/sh
# Install the Convenient BOJ Native Messaging host for this macOS user.
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PYTHON3="$(command -v python3 || true)"
if [ -z "$PYTHON3" ]; then
  for candidate in /opt/homebrew/bin/python3 /usr/local/bin/python3 /usr/bin/python3; do
    if [ -x "$candidate" ]; then
      PYTHON3="$candidate"
      break
    fi
  done
fi
if [ -z "$PYTHON3" ] || [ ! -x "$PYTHON3" ]; then
  printf '%s\n' 'Python 3를 찾지 못했어요. Python 3를 설치한 뒤 다시 실행해 주세요.' >&2
  exit 1
fi
PYTHON3="$(PYTHONDONTWRITEBYTECODE=1 "$PYTHON3" -c 'import os, sys; print(os.path.abspath(sys.executable) if sys.version_info[0] == 3 else "")' 2>/dev/null || true)"
if [ -z "$PYTHON3" ] || [ ! -x "$PYTHON3" ]; then
  printf '%s\n' '실행 가능한 Python 3를 확인하지 못했어요. Python 3를 설치한 뒤 다시 실행해 주세요.' >&2
  exit 1
fi

HOST_NAME='com.convenient_boj.runner'
INSTALL_DIR="$HOME/Library/Application Support/ConvenientBOJ"
CHROME_HOSTS="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
HOST_SCRIPT="$INSTALL_DIR/cboj_host.py"
LAUNCHER="$INSTALL_DIR/cboj_host.sh"
MANIFEST="$CHROME_HOSTS/$HOST_NAME.json"

mkdir -p "$INSTALL_DIR" "$CHROME_HOSTS"
cp "$SCRIPT_DIR/cboj_host.py" "$HOST_SCRIPT"

PYTHONDONTWRITEBYTECODE=1 "$PYTHON3" - "$LAUNCHER" "$PYTHON3" "$HOST_SCRIPT" <<'PY'
import os
import shlex
import sys
import tempfile

launcher_path, python_path, host_script = sys.argv[1:]
with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=os.path.dirname(launcher_path), delete=False) as output:
    output.write('#!/bin/sh\nPYTHONDONTWRITEBYTECODE=1\nexport PYTHONDONTWRITEBYTECODE\nexec ' + shlex.quote(python_path) + ' -u ' + shlex.quote(host_script) + ' "$@"\n')
    temporary_path = output.name
os.chmod(temporary_path, 0o755)
os.replace(temporary_path, launcher_path)
PY

PYTHONDONTWRITEBYTECODE=1 "$PYTHON3" - "$MANIFEST" "$LAUNCHER" <<'PY'
import json
import os
import sys
import tempfile

manifest_path, launcher_path = sys.argv[1:]
manifest = {
    'name': 'com.convenient_boj.runner',
    'description': 'Convenient BOJ local runner',
    'path': launcher_path,
    'type': 'stdio',
    'allowed_origins': [
        'chrome-extension://mabfdombglhmfnjklbnoglebinejifdi/',
        'chrome-extension://pljhagfdkkdpgjmkkdpalhdihpopjgem/',
    ],
}
with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=os.path.dirname(manifest_path), delete=False) as output:
    json.dump(manifest, output, ensure_ascii=False, indent=2)
    output.write('\n')
    temporary_path = output.name
os.replace(temporary_path, manifest_path)
PY

printf '설치했어요. Chrome을 다시 시작하거나 백준 탭을 새로고침해 주세요.\n'
printf '  Native Messaging 등록: %s\n' "$MANIFEST"
printf '  Python: %s\n' "$PYTHON3"
printf '%s\n' '  JDK가 설치되어 있으면 Java도 내 PC에서 실행할 수 있어요.'
