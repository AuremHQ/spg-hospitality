#!/usr/bin/env python3
"""Restore SPG binary assets from base64 text files.

Why: the GitHub connector used to push this repo is UTF-8 only, so the
14 binary assets (logos, role photos, restaurant photos, PWA icons)
could not be committed as binaries. They live in app/assets-b64/ as
base64 text and this script decodes them back to their real paths,
verifying size + sha256 for every file. Run before any Flutter build
or test:

    python3 tool/decode_assets.py
    flutter build web --release

Aurem Deploy runs this automatically (see aurem-deploy.yml frontend
build). When a binary-safe push route exists, commit the real binaries,
delete assets-b64/ and this script, and drop the decode step.
"""
import base64
import hashlib
import os
import sys

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MANIFEST = [
 {
  "target": "assets/restaurants/brewtally-cp.webp",
  "source": "assets-b64/restaurants/brewtally-cp.webp.b64",
  "bytes": 46022,
  "sha256": "1cc4beed039b637771503dd09dfb1a771797c3a03ed4ae493b819ff0d332a8ba"
 },
 {
  "target": "assets/restaurants/dramz-delhi.webp",
  "source": "assets-b64/restaurants/dramz-delhi.webp.b64",
  "bytes": 54708,
  "sha256": "b0cacd512791f81941cee942728d6e7ba7cef6a7ba4e29471ea617f56b3c62ef"
 },
 {
  "target": "assets/restaurants/moets-cp.webp",
  "source": "assets-b64/restaurants/moets-cp.webp.b64",
  "bytes": 55472,
  "sha256": "b7a987d828691e61b6fc93e10d642c861282c2f974dfb902184456d2905a2f2e"
 },
 {
  "target": "assets/role-photos/company-towers.png",
  "source": "assets-b64/role-photos/company-towers.png.b64",
  "bytes": 151191,
  "sha256": "f6c6757c72ca926bce741491f5ade78a1aaa8aedf31098c66875fd006e56a519"
 },
 {
  "target": "assets/role-photos/driver-flyover.jpg",
  "source": "assets-b64/role-photos/driver-flyover.jpg.b64",
  "bytes": 81659,
  "sha256": "1dbe40b5e8a9347aac8c87c22d34bfd35df8972d2269cc0c5e7237980bfbc6b3"
 },
 {
  "target": "assets/role-photos/guest-tourist.jpg",
  "source": "assets-b64/role-photos/guest-tourist.jpg.b64",
  "bytes": 30994,
  "sha256": "75910949c0affef63066c2fb39bf1001c2c0d35e98ceab5bf666b419599ba1b7"
 },
 {
  "target": "assets/role-photos/guide-india-gate.jpg",
  "source": "assets-b64/role-photos/guide-india-gate.jpg.b64",
  "bytes": 173390,
  "sha256": "0ee32099d84f0b7bef4d5d6cb30465a041e6b4cf00ec1755377388065aafb9a2"
 },
 {
  "target": "assets/spg-logo-mark.png",
  "source": "assets-b64/spg-logo-mark.png.b64",
  "bytes": 326909,
  "sha256": "b39a3716825419e0cf58b41a5430b2b94e1cc587623277f838acfc278b6b9942"
 },
 {
  "target": "assets/spg-logo.png",
  "source": "assets-b64/spg-logo.png.b64",
  "bytes": 408353,
  "sha256": "9db048ff493bba1a6156d62003443ce0227337766be80ad8307c047e3e68379b"
 },
 {
  "target": "web/icons/apple-touch-icon.png",
  "source": "assets-b64/icons/apple-touch-icon.png.b64",
  "bytes": 23056,
  "sha256": "034e8e76068fc0df8764ff87aa183e21e6da9a844670654868c92d64092f6b10"
 },
 {
  "target": "web/icons/favicon.png",
  "source": "assets-b64/icons/favicon.png.b64",
  "bytes": 1993,
  "sha256": "29477ea7ac440aafd16303c130b7b787699c514d9d63bf48d74d1656c240bd67"
 },
 {
  "target": "web/icons/icon-192.png",
  "source": "assets-b64/icons/icon-192.png.b64",
  "bytes": 25707,
  "sha256": "4870de670bdec273282d266754c9690c68aef8bedf86fed65e9973a9a00c2cff"
 },
 {
  "target": "web/icons/icon-512-maskable.png",
  "source": "assets-b64/icons/icon-512-maskable.png.b64",
  "bytes": 94147,
  "sha256": "776011e98a73bc09c59285ea5c9b8077b7e330ae41fa22c987bba65b563904c1"
 },
 {
  "target": "web/icons/icon-512.png",
  "source": "assets-b64/icons/icon-512.png.b64",
  "bytes": 141391,
  "sha256": "bc35b9fc82bd3b6b801360f9329d9c6c738322892dee6fab5dd5cd010107e561"
 }
]


def main() -> int:
    for entry in MANIFEST:
        src = os.path.join(APP_DIR, entry["source"])
        dst = os.path.join(APP_DIR, entry["target"])
        with open(src, "rb") as fh:
            data = base64.b64decode(fh.read())
        digest = hashlib.sha256(data).hexdigest()
        if len(data) != entry["bytes"] or digest != entry["sha256"]:
            print(f"FAIL {entry['target']}: {len(data)} bytes sha256={digest}")
            return 1
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "wb") as fh:
            fh.write(data)
        print(f"OK {entry['target']} {len(data)} bytes")
    print(f"Decoded {len(MANIFEST)} assets, all sha256 verified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
