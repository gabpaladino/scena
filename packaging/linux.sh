#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export LC_ALL=C
umask 022

rust_target=$(rustc -vV | sed -n 's/^host: //p')
if [[ $(uname -s) != Linux || $rust_target != *-linux-* ]]; then
  printf '%s\n' "A native Linux Rust toolchain is required." >&2
  exit 1
fi

npm --prefix web ci
npm --prefix web run build
cargo build --locked --release --target "$rust_target" --target-dir target

binary="target/$rust_target/release/scena"
version=$("$binary" --version)
package="scena-${version#scena }-linux-${rust_target%%-*}"
stage=$(mktemp -d target/.package.XXXXXXXX)
trap 'rm -rf -- "$stage"' EXIT

mkdir -p "$stage/$package"/{bin,skills,fixtures}
install -m 755 "$binary" "$stage/$package/bin/scena"
cp -RH skills/scena "$stage/$package/skills/"
install -m 644 tests/fixtures/proposal.html "$stage/$package/fixtures/proposal.html"
install -m 644 README.md "$stage/$package/README.md"
find "$stage/$package" -type d -exec chmod 755 {} +
find "$stage/$package/skills" -type f -exec chmod 644 {} +

tar --sort=name --format=gnu --mtime=@0 --numeric-owner --owner=0 --group=0 \
  -C "$stage" -cf - "$package" | gzip -n > "$stage/$package.tar.gz"
mv -f -- "$stage/$package.tar.gz" "target/$package.tar.gz"
printf '%s\n' "target/$package.tar.gz"
