# Native PlayStation Store client source

This project builds the ELF that overlays the original PS5 PlayStation Store with a self-hosted catalog. It needs the **separately distributed native Store backend**. No games, PKGs, or hostable game media are included or distributed. This archive contains source code only; a matching compiled ELF may be offered as a separate release asset.

For normal setup, use the release `NativeStore.elf`; building from source is
optional. Some internal build targets and console state paths still use the
older `HomebrewTab` name. They belong to this same Native Store client. Load
`NativeStore.elf`, not the intermediate `HomebrewTabShell.elf`.

## Quick start

1. Start the separate backend on a PC or NAS reachable by your jailbroken PS5. Complete its browser setup first. Keep the backend running.
2. Download `NativeStore.elf` from the matching client release. On a fresh PS5 boot, start your jailbreak and ELF loader, leave the original Store closed, and load the ELF.
3. The PS5 keyboard asks for your backend address. Enter its LAN IP and port, such as `<backend-LAN-IP>:4178`. If the backend uses its default port, you can enter just the IP. Public hosts require an `https://` URL. The ELF checks `/api/health` and reports whether it connected. Correct the address in the keyboard if it cannot connect.
4. Wait for **Hook armed** and **catalog ready**, then open the original PlayStation Store. Look for **Store script received catalog**, then check that the art, tabs, and shelves actually change. The first load saves the address on the console; later boots skip the keyboard.

To change the backend later, close the Store and **send `NativeStore.elf` again** while its hook is already loaded. Wait for installs and the queue to finish first; the editor declines to open while either is active. The PS5 keyboard opens for a new address. After **server connected** and **server saved** appear, reboot the PS5, load the ELF once, and open the Store after **catalog ready**. The new server is applied after reboot so an active install or saved pairing cannot cross over to a different server. Press Circle to cancel and keep the current server, including cancelling any previously staged change. If the first-run keyboard is cancelled, times out, or fails, send the ELF again to reopen it without rebooting.

## PS5 notifications

The payload reports major startup steps on the console. These messages describe different stages:

| Notification | Meaning |
| --- | --- |
| Checking ShellUI and firmware; loading hook into ShellUI | Startup is in progress. |
| Enter the backend IP and port | First-run PS5 keyboard is open. Enter a LAN IP or `IP:port`; the default port is 4178. |
| Server connected | `/api/health` answered. The ELF will save this address and continue startup on first run. |
| Invalid address; server did not answer | Correct the address in the keyboard and retry. Check that the backend is running and reachable from the PS5. |
| Cannot save address (step, error) | The PS5 reports the failing file operation. Check the backend URL and `/data/kfcstore` through FTP. If the step says `unsafe-existing-file`, preserve that file before replacing it; otherwise use the reported step and error number to diagnose the filesystem. Send the ELF again after fixing it. |
| Wait for installs and queue to finish | The change editor was deferred. Send the ELF again once the queue is empty. |
| Server saved. Reboot, then load the ELF again | A change is staged. The current Store session keeps its original server until the next boot. |
| Hook armed. Waiting for catalog and Store. | The hook is ready to intercept a fresh Store script. It does **not** mean the Store layout was applied. |
| Catalog ready (number of packages). Open or reopen Store. | The console helper received and validated the catalog from your backend. |
| Store script received catalog. Check artwork. | The catalog reached the Store's JavaScript. This does not confirm that its data cache or visible layout changed. Check the Store itself. |
| Unsupported Store bundle. FTP: `/user/data/KfcStoreProbe/support.txt` | A different Store loader was observed after the original Store opened, and the strict hook did not apply. Copy the small report through FTP for diagnosis. |
| No notification, but `support.txt` appears after the Store has stayed open for 30 seconds | The client saved a neutral `status=render_unverified` snapshot. This does not mean the Store failed or succeeded: the client has no independent proof of visible pixels. Copy the file with `visual.txt` if the Store is blank or keeps its stock tabs. |
| Still waiting for catalog. Check backend if it persists. | If this remains, check that the backend is running, the PS5 can reach it, and `/data/kfcstore/server-origin.txt` contains the correct origin. |
| Store setup did not finish. Reopen after catalog is ready. | The Store script did not finish accepting the catalog. Close the original Store completely and reopen it once after **catalog ready**. If it is still blank, reboot and load the ELF before opening Store. A Store script already cached on this boot may not run again just by returning Home. |
| Open the PS5 keyboard to change Store server | The hook is already loaded. A second ELF send requests the server editor without reinstalling the hook. |

Catalog and layout status messages appear once per ShellUI load. These are startup notifications, not download progress messages. A second ELF send opens the server editor; it does not repair a missed Store startup.

The newer shared runtime family development build adds one-time launch notices
for **Payload loaded; Store hook armed**, **Catalog ready**, and the detected
**Native Store route** or **Legacy Store route**. A failed startup reports
**Startup failed. See /user/data/KfcStoreProbe.** The route notice is based on
the observed Store runtime family; it does not prove the layout rendered.
If **RunScript already hooked; Store hook not armed** appears, another ShellUI
hook owns the method the client needs. The client leaves that hook untouched;
reloading the Store or sending the ELF again in the same ShellUI session will
not resolve the conflict. Check `/user/data/HomebrewTabRuntime/status.txt` for
the bounded target report before changing either payload's configuration.
See [nexHEN compatibility](NEXHEN_COMPATIBILITY.md) for the confirmed
RunScript conflict and the available ShellUI configuration workaround.
These notices are optional and cannot block payload startup if the notification
service is unavailable. This notification update has passed host checks and a
PS5 build; its new ELF has not yet been checked on a console.

If **Store script received catalog** appears but the original Store still has
stock tabs and empty placeholder shelves, the script ran without a visible
layout replacement. A different active Store bundle or data path may be the
cause. The published v0.2.0 client writes stage counters to
`/user/data/KfcStoreProbe/visual.txt` after the Store opens; those counters can
locate the failed stage without loading another ELF. Leave the original Store
open for 30 seconds, then download `/user/data/KfcStoreProbe/` through FTP.
The new `session.txt` and `support.txt` contain matching non-secret session
markers when the report belongs to this ShellUI run. A mismatched or missing
marker means the report's freshness has not been established. Its small
`support.txt` reports firmware, installed encrypted bundle hashes,
an active Hermes digest when a bounded Store RunScript byte array is available,
and numeric hook observations. `status=render_unverified` is a neutral
diagnostic, including on a working Store. `status=unsupported` means the
strict loader check observed a mismatch. The optional capture below can
provide the system and OTA decrypted files for private analysis.

If the Store still stays blank after these checks, the
[optional Store bundle diagnostic](apps/store-rnps-probe/README.md) captures
the installed system and OTA bundles for private analysis. It does not prove
which one the Store executed. Download its separate, hash-checked
`StoreRnpsProbe.elf` release asset. It is a capture tool and does not replace
`NativeStore.elf` or make the blank Store render. Keep its Sony bundle files
out of public issues and Git. If available, first copy
`/user/data/KfcStoreProbe/session.txt`, `support.txt`, and `visual.txt` through FTP; the
bounded support report can identify the failed stage without sharing a bundle.

On one earlier **13.60** test, the backend connected and the startup/catalog
messages appeared, yet the original Store kept its stock tabs and empty
placeholder shelves. The shared runtime family ELF has not been tested on
13.60. A notification that the Store script received the catalog is not proof
that artwork or shelves rendered.
See [firmware compatibility and support reports](FIRMWARE_COMPATIBILITY.md)
for the separate startup, ShellUI, Store bundle, data, and backend gates.

The same shared runtime family development ELF was subsequently checked on
**10.20, 13.20, and 14.42**. On one console running each firmware, the
configured layout, Search, Cart/Back, and game details worked. See the
[validation matrix](FIRMWARE_COMPATIBILITY.md) for the exact Install and queue
evidence. This source update does not itself replace the v0.2.0 release ELF.
For this development build, use
`/user/data/KfcStoreProbe/runtime-family-visual.txt` and the matching
`/data/HomebrewTabRuntime/loaded.pid` to inspect the current run. The older
`support.txt` and `session.txt` files may belong to a previous ELF session.

In one timed firmware 13.20 run with ShellUI already settled, **Hook armed**
appeared about 2.3 seconds after ELF execution began and **Catalog ready**
about 6.7 seconds after it began. A newly started ShellUI uses a longer safety
wait before injection. The Store-script message appears only after the original
Store runs a fresh script. Network and backend response time can vary.

## Build from source (optional)

For normal setup, use the release `NativeStore.elf`. Building from source is optional. On Windows, install MSYS2 CLANG64, LLVM 18, the PS5 Payload SDK, Ninja, CMake, Python 3, and Node.js. For firmware 13.60, use PS5 Payload SDK **v0.43 or newer**: older CRT startup code may let an ELF reach the loader without actually starting it. That is separate from a running ELF whose Store layout does not render. The build also uses the pinned OnionHEN v1.0.0 beta 2 **source** as a library dependency; it does not install OnionHEN, kstuff, or an exploit.

The PowerShell build helper expects these directories relative to `client`:

```text
toolchains/msys64/                 MSYS2 with CLANG64
toolchains/llvm18/                 LLVM 18
toolchains/ps5-payload-sdk/        PS5 Payload SDK
references/onionhen-v1-homebrew/   official OnionHEN checkout
```

These dependencies are not included in this repository. The OnionHEN checkout must be at commit `286de65a797f6420dbb84da1d201704d9c70bf6a`; CMake checks the pin. The helper sets `PS5_PAYLOAD_SDK` to the path above, so setting that variable alone does not change the helper's SDK location. The SDK installation has no reliable version metadata for this build script to check; verify its source release before building for 13.60. You can select an external OnionHEN checkout with `ONIONHEN_SOURCE_DIR` set to its absolute MSYS path ending in `/source`.

From the `client` directory in PowerShell, run:

```powershell
./scripts/invoke-msys2.ps1 -UseLlvm18 -Command 'bash apps/native-store-client/tools/build-store-public.sh'
```

The build produces `apps/native-store-client/build-store-public/NativeStore.elf`, `HomebrewTabShell.elf`, and `store-public-build.json` in the same output directory. `NativeStore.elf` is the file to load on the PS5. The ShellUI ELF is embedded in it and is not sent separately. `store-public-build.json` lists SHA-256 hashes of the linked components. The build checks for embedded private LAN addresses and the required server-origin config marker.

The server's `publicOrigin` must match the console-reachable origin saved in `/data/kfcstore/server-origin.txt`. The PS5 keyboard creates this file on first run. It accepts a private LAN IP with an optional port, adding `http://` and default port 4178 when needed. A public host must use HTTPS. The address must be an origin without a path, credentials, or query parameters. The saved directory and file are private; the reader rejects symlinks, hard links, writable-by-others files, and invalid origins. A missing or invalid file opens the keyboard before Store hooks are installed.

The helper keeps a private copy at `/user/data/KfcStoreRuntime/server-origin.txt` and will not overwrite a different value while running. The console editor stages a change in `/data/kfcstore/server-origin.next`. On the next boot, the ELF moves the old private runtime to a private backup, removes its saved pairing and console identity, binds the new origin, and starts the Store hook. An active session is never silently switched. If activation fails, it leaves the Store hook unloaded and reports the error rather than using an old pairing with the new server.

If the public address file was changed manually and no longer matches the helper's private selection, the ELF stages a repair and asks for one reboot. Load it again after reboot; the new private selection will be bound before hooks start.

This public build keeps the PS5 keyboard adapter for Store Search but does not send typed usernames or passwords. The self-hosted server manages console-ID authorization and package permissions. Review and test the ELF against the intended firmware before distributing it.

The v0.2.0 client and a freshly configured standalone backend were tested
together on one PS5 running firmware 13.20. Without separately loading
OnionHEN, the first-run keyboard saved the backend address, the original Store
loaded its catalog, Search opened, and a PS5 base game reached Installed with
navigation still responsive. The change-server flow remains unverified, and
the 13.20 result does not establish compatibility on other firmware. An
earlier public build completed two queued base game installs. See
[NOTICE.md](NOTICE.md) for dependency credits.
