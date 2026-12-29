# Shared ShellUI hook API proposal for nexHEN

This is a proposal for upstream discussion, not a supported feature in stock
nexHEN or the KFC client. It describes the two hook points needed for the
current KFC Store implementation to coexist with nexHEN's ShellUI features.

## Why an API is needed

On a firmware 13.20 console, nexHEN v1.50 build 240 had already detoured
`ReactNative.JavaScriptCore.Executor.JSJavaScriptExecutor.RunScript/1` in
`ReactNative.PUI.dll` when KFC started. KFC recognized the foreign jump and
left the method untouched. With nexHEN's ShellUI injection disabled and a full
PS5 restart, the user confirmed that KFC Store works. That workaround also
removes nexHEN's toolbox and other ShellUI features.

nexHEN also detours `Sce.PlayStation.PUI.Application.Update/0`. KFC's native
Install gate uses that UI-thread callback to obtain a fresh focused-scene
sample before each install decision. Freeing only `RunScript` would make the
catalog, Search and Cart possible but would leave Install unavailable. Simply
disabling nexHEN's `Update` hook would remove much of its frame-driven UI.

## Proposed contract

1. nexHEN owns the inline detours for `RunScript` and `Application.Update`.
   Other ShellUI payloads register callbacks with a versioned interface and
   never patch either entry point directly while nexHEN owns it.
2. Offer **before-original** and **after-original** `RunScript` callbacks on
   the same ShellUI managed thread, passing the executor and bundle for that
   invocation. nexHEN calls the original method exactly once. KFC needs a
   before-original callback so it can identify the Store executor and install
   its cold-profile bootstrap before the Store bundle runs.
3. Offer an **after-original** `Application.Update` callback on the UI thread,
   passing the application instance. KFC uses it to sample the focused scene
   and answer its fresh, per-request foreground check. The callback must run
   even when no nexHEN toolbox page is visible.
4. Give each registration an owner token and ShellUI generation. Unregister
   waits for any in-flight callback to finish. Before nexHEN restores hooks
   or unmaps its old image, it stops dispatch, quiesces callbacks and
   invalidates that generation. A client can then register with the new
   generation. A stale callback must never be invoked after its code unloads.
5. Document callback order, reentrancy, exception handling, and the lifetime
   of the managed objects passed to callbacks. Return an explicit refusal on
   an ABI mismatch or when an entry point is already owned by an unknown
   payload. Do not chain arbitrary inline jumps.

The registration transport could be a ShellUI-local exported C ABI, a nexHEN
plugin interface, or a small broker managed by its daemon. The contract above
is more important than the transport: the callback must execute in the same
ShellUI process and on the existing managed/UI thread, with safe teardown on
reinjection.

## Smaller upstream option

A config option that skips nexHEN's `RunScript` hook while keeping its other
ShellUI code would allow visual Store, Search and Cart coexistence. It would
disable nexHEN's folder and related RNPS scripts. It would **not** provide
full KFC Install support because nexHEN would still own `Application.Update`.

## Source locations

- [nexHEN `RunScript` and `ConsoleLog` detours](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/source/shellui/folders/source/scripts.cpp#L604-L652)
- [nexHEN `Application.Update` detour](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/source/shellui/source/detours.cpp#L333-L345)
- [nexHEN frame work performed by that detour](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/source/shellui/mono/source/frame.cpp#L347-L399)
- [nexHEN hook restoration and image unload](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/source/shellui/source/unload.cpp#L77-L145)

No protected Store bundle is included in this proposal.
