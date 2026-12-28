# Public native PlayStation Store build profile

This source profile builds a self-hosted Store overlay for a PS5 with the
required exploit, ELF loader, and payload SDK. It builds the resident helper,
broker archive, ShellUI module, and launcher in the isolated
`build-store-public` directory. The script does **not** send an ELF to a
console. This repository includes no games, PKGs, or game media, and does not
distribute them. Operators supply their own server, catalog metadata, and
packages that they are entitled to use.

## Compatibility and dependencies

- The exact runtime-family v21 ELF was checked on firmware 10.20, 13.20, and
  14.42 for the Store layout, Search, Cart/Back, and game detail. An install
  started on 14.42 during that check. The launch-notification source change
  was built and host-tested later; its resulting ELF has not been checked on
  all three consoles. Other firmware versions remain unverified.
- The build uses the pinned OnionHEN v1.0.0 beta 2 **source** as a library
  dependency. It does not embed or install OnionHEN, kstuff, or an exploit.
- Build on Windows with MSYS2 CLANG64, portable LLVM 18, a PS5 Payload SDK
  with the newer CRT used for 14.42 support (v0.43 or later), Ninja, CMake,
  Python 3, and Node.js. The server is supplied as a separate backend project. Its `publicOrigin` must be
  the same console-reachable origin selected below, because the server issues
  package download tickets using that value.

Place the external PS5 Payload SDK at `toolchains/ps5-payload-sdk` and the
official OnionHEN source at `references/onionhen-v1-homebrew`. The OnionHEN
checkout must be at commit `286de65a797f6420dbb84da1d201704d9c70bf6a`;
the CMake profile verifies that pin. The build script also accepts external
`PS5_PAYLOAD_SDK` and `ONIONHEN_SOURCE_DIR` paths if they are exported inside
the MSYS command. The `invoke-msys2.ps1` wrapper selects the workspace SDK
first, so a shell override must occur after that selection. Neither
dependency is included in the source archive.

## Select the self-hosted server

On first launch, the PS5 keyboard can save the backend origin to
`/data/kfcstore/server-origin.txt`. An administrator may also create that
file through FTP. ShellUI sees it as `/user/data/kfcstore/server-origin.txt`.
Put one origin on one line, with no path or trailing slash. For example:

```text
https://store.example.org
```

An explicit private IPv4 HTTP origin is accepted for a trusted local network,
such as `http://<console-reachable-private-ip>:4178`. Public HTTP hosts are rejected; use HTTPS
for those. Do not put credentials, query parameters, or a path in this file.
Create the directory with mode `0700` and the file with mode `0600`; the
reader rejects symlinks, hard links, writable-by-others files, and invalid
origins. A missing or invalid file causes the ShellUI component to return
`store_origin_unconfigured` before it installs Store hooks.

The helper uses a private copy at
`/user/data/KfcStoreRuntime/server-origin.txt`. The ShellUI component creates
that file on first launch and refuses to overwrite a different value. If a
console was previously paired with another server, remove the old
`KfcStoreRuntime` selection through an administrator-controlled maintenance
step before switching origins. Keep the selected server and the server's
`publicOrigin` in sync.

The public build keeps the PS5 keyboard adapter for Store Search, but it does
not send typed usernames or passwords. Console-ID authorization and package
permissions are managed by the self-hosted server. Credential registration
and sign-in require a separately reviewed transport and trust policy.

## Build

Build from the repository root in PowerShell:

```powershell
./scripts/invoke-msys2.ps1 -UseLlvm18 -Command 'bash apps/native-store-client/tools/build-store-public.sh'
```

The profile builds its own HTTP
installer ELF and broker archive, builds the resident helper with layout-2
request support, and links the ShellUI and launcher ELFs. The backend compiles
published editor revisions into the original Store's stock views. The script scans every
produced artifact for the workspace's private LAN origin literals and checks
that the ShellUI includes the public config path. The resulting files are:

```text
apps/native-store-client/build-store-public/NativeStore.elf
apps/native-store-client/build-store-public/HomebrewTabShell.elf
apps/native-store-client/build-store-public/store-public-build.json
```

`store-public-build.json` lists SHA-256 hashes for all linked components.
Review and test the ELF against the intended firmware before distributing a
source release. The existing pinned native Store test candidate and its
one-shot sender are separate from this profile.

This client-only tree can be re-exported with `python apps/native-store-client/tools/export-store-public-source.py --client-only <new-output-directory>`. The backend is distributed as a separate source project.
