#!/usr/bin/env python3
"""Publish the public API contract alongside the hosted website."""

from ftplib import FTP_TLS
import json
import os
from pathlib import Path
import ssl
import sys

from deploy_ftps import HOST, USER, upload


ROOT = Path(__file__).resolve().parents[1]
FILES = (
    Path("contracts/storage-api/openapi-v2.json"),
    Path("contracts/storage-api/contract.md"),
    Path("docs/clovercode-api-v2.md"),
)


def check_contract():
    for relative in FILES:
        if not (ROOT / relative).is_file():
            raise SystemExit(f"missing contract file: {relative}")
    try:
        contract = json.loads((ROOT / FILES[0]).read_text(encoding="utf-8"))
    except (ValueError, OSError) as exc:
        raise SystemExit("OpenAPI contract is invalid JSON") from exc
    if contract.get("openapi") != "3.1.0" or not contract.get("paths"):
        raise SystemExit("OpenAPI contract is missing version or paths")


def main():
    if len(sys.argv) > 2 or len(sys.argv) == 2 and sys.argv[1] != "--check":
        raise SystemExit("usage: publish_api_contract.py [--check]")
    check_contract()
    if len(sys.argv) == 2:
        print("API contract files are valid")
        return
    password = os.environ.get("CLOVERCODE_FTPS_PASSWORD")
    if not password:
        raise SystemExit("CLOVERCODE_FTPS_PASSWORD is not set")
    with FTP_TLS(context=ssl.create_default_context(), timeout=30) as ftp:
        ftp.connect(HOST, 21)
        ftp.login(USER, password)
        ftp.prot_p()
        ftp.set_pasv(True)
        root = ftp.pwd()
        for relative in FILES:
            upload(ftp, root, ROOT, ROOT / relative)
    print("Published the API contract and guide")


if __name__ == "__main__":
    main()
