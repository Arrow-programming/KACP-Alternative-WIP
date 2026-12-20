#!/usr/bin/env python3
"""Upload a Vite build to the FTP account rooted at public_html."""

from ftplib import FTP_TLS, error_perm
import os
from pathlib import Path
import ssl
import sys


HOST = "server210-2.web-hosting.com"
USER = "githubactions@clovercode.org"


def ensure_directory(ftp, root, parts):
    ftp.cwd(root)
    for part in parts:
        try:
            ftp.cwd(part)
        except error_perm:
            ftp.mkd(part)
            ftp.cwd(part)


def upload(ftp, root, build, path):
    relative = path.relative_to(build)
    ensure_directory(ftp, root, relative.parts[:-1])
    with path.open("rb") as data:
        ftp.storbinary(f"STOR {relative.name}", data, blocksize=256 * 1024)
    ftp.voidcmd("TYPE I")
    remote_size = ftp.size(relative.name)
    if remote_size != path.stat().st_size:
        raise RuntimeError(f"uploaded size differs for {relative.as_posix()}")


def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: deploy_ftps.py BUILD_DIRECTORY")
    build = Path(sys.argv[1]).resolve(strict=True)
    if not build.is_dir():
        raise SystemExit("build directory is missing")
    if not (build / "index.html").is_file() or not (build / "app/index.html").is_file():
        raise SystemExit("production build must include both site pages")
    password = os.environ.get("CLOVERCODE_FTPS_PASSWORD")
    if not password:
        raise SystemExit("CLOVERCODE_FTPS_PASSWORD is not set")

    files = sorted(path for path in build.rglob("*") if path.is_file())
    if any(path.is_symlink() for path in build.rglob("*")):
        raise SystemExit("build contains a symbolic link")
    assets = [path for path in files if path.suffix.lower() != ".html"]
    pages = [path for path in files if path.suffix.lower() == ".html"]
    pages.sort(key=lambda path: path.relative_to(build).as_posix() == "index.html")

    # Namecheap's separate FTP account is jailed to public_html. Work only
    # below the directory shown after login; never delete remote files.
    with FTP_TLS(context=ssl.create_default_context(), timeout=30) as ftp:
        ftp.connect(HOST, 21)
        ftp.login(USER, password)
        ftp.prot_p()
        ftp.set_pasv(True)
        root = ftp.pwd()
        for path in assets + pages:
            upload(ftp, root, build, path)
    print(f"Uploaded {len(files)} files ({sum(p.stat().st_size for p in files)} bytes) to the hosted site")


if __name__ == "__main__":
    main()
