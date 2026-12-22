#!/usr/bin/env bash
set -euo pipefail

if [[ $(id -u) -ne 0 || $# -ne 2 ]]; then
  echo 'Usage: sudo install-receiver.sh deploy.py deployment-key.pub' >&2
  exit 2
fi

script=$1
public_key=$2
install -o root -g root -m 0755 "$script" /usr/local/sbin/clovercode-api-deploy

python3 - "$public_key" <<'PY'
from pathlib import Path
import os
import pwd
import sys

key = Path(sys.argv[1]).read_text(encoding='ascii').strip()
parts = key.split()
if len(parts) < 2 or parts[0] != 'ssh-ed25519' or len(key) > 512 or '\n' in key:
    raise SystemExit('Expected one Ed25519 public key')
account = pwd.getpwnam('ubuntu')
ssh_dir = Path(account.pw_dir) / '.ssh'
authorized = ssh_dir / 'authorized_keys'
if not ssh_dir.is_dir() or not authorized.is_file():
    raise SystemExit('Existing SSH authorization is missing')
line = ('restrict,command="sudo -n /usr/local/sbin/clovercode-api-deploy serve" '
        + key + '\n')
existing = authorized.read_text(encoding='utf-8')
if parts[1] not in existing:
    with authorized.open('a', encoding='utf-8') as stream:
        stream.write(line)
os.chown(authorized, account.pw_uid, account.pw_gid)
authorized.chmod(0o600)
print('Restricted API deployment key installed')
PY
