# Store layout diagnostics

This opt-in profile records loader state and JavaScript exceptions when the
catalog is ready and the layout script installs, but the Store remains blank.
The diagnostic ELF has not yet been built or tested on firmware 13.60.

## Build

Use the Windows MSYS2 CLANG64 environment described in [README.md](README.md).
The SDK must include PS5-target `libjansson.a`, `libsodium.a`, and their headers
under `target/user/homebrew`. The pinned OnionHEN source is also required.
The existing build script is Windows-specific; an arbitrary Linux Docker image
is not a supported substitute for that environment.

From `client` in PowerShell:

```powershell
./scripts/invoke-msys2.ps1 -UseLlvm18 -Command 'NATIVE_STORE_DIAGNOSTICS=ON bash apps/native-store-client/tools/build-store-public.sh'
```

The resulting launcher is
`apps/native-store-client/build-store-public/NativeStore.elf`.
Check that the build completes, including its artifact checks, before loading it.
For a direct CMake build, set `HOMEBREW_TAB_STORE_DIAGNOSTICS=ON` alongside the
existing public Store profile. The option defaults to OFF.

## Capture

Reboot, start the existing jailbreak and loader, and load the diagnostic launcher
once with Store closed. After Catalog ready, open Store and wait at least
15 seconds. Read these files through PS5Upload:

* `/user/data/HomebrewTabRuntime/store-diagnostics.jsonl`
* `/user/data/KfcStoreProbe/visual.txt`
* `/user/data/KfcStoreProbe/native-search.txt`

The JSONL file contains up to 32 events and 32 KiB. It is replaced when this
payload session receives new events; an existing file without new events may
belong to a previous session. No new file is created if no diagnostic console
messages reach the hook. The native worker writes the file, not the log hook.

Events include immediate and 1/5/15-second samples, BGS decoration and load
stages, cache-shape mismatch, overlay activation, and caught exceptions.
Error names and messages are retained with URLs and known token formats
redacted and text length limited. Adapter snapshots include numeric and boolean
status fields plus the overlay's last error. Treat logs as diagnostic data and
review them before sharing publicly.

`Store layout script applied` confirms draft installation; it does not prove
that BGS called the decorated loader or activated the resulting overlay.
A missing `bgs-load-start` event is evidence to investigate loader selection,
not proof that the catalog or backend failed.

## Local validation

From the repository root:

```powershell
node --test client/apps/store-rnps-js-hook/diagnostics.test.js backend/test/store-artwork-fallback.test.js
```

These tests validate diagnostic behavior and artwork regression handling. They
do not validate native linking or console compatibility. No firmware-specific
fix for the remaining blank tabs has been established yet.
