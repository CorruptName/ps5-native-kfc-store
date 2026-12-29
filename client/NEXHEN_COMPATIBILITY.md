# nexHEN ShellUI compatibility

## KFCHen cooperative hook

[KFCHen](https://github.com/Movinggun/KFCHen) adds a versioned ShellUI hook
broker for `JSJavaScriptExecutor.RunScript` and `PUI.Application.Update`. The
client source now detects that broker and registers callbacks with it instead
of placing a second inline detour over KFCHen's hooks. The existing direct
detour path remains for sessions without a live KFCHen broker. KFCHen must be
loaded before this client on a fresh ShellUI session. A broker attached to an
older or different ShellUI process is rejected.

The client integration passed host checks and a PS5 build. The combined
broker and client have not yet been tested on a console. The observations below
describe stock nexHEN and still apply when its own ShellUI injection is used.

## What was observed

On one firmware 13.20 PS5 running nexHEN v1.50 build 240, nexHEN and the KFC
client targeted the same `JSJavaScriptExecutor.RunScript` method. The client
read an existing inline jump, reported `RunScript reason=foreign_jump`, and
left the method untouched. ShellUI kept the same process ID during the
observed sequence. This is a hook ownership conflict; that observation does
not establish that ShellUI restarted when the Store opened.

nexHEN's [ShellUI detour setup](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/source/shellui/source/detours.cpp#L286-L310)
installs its script hook as part of ShellUI injection. The KFC client refuses
to overwrite or blindly chain an existing RunScript hook.

## Current workaround

Set `inject_shellui=false` under `[general.debug]` in
`/data/nexHEN/config.ini`, then use **Restart PS5** to clear the already loaded
ShellUI hook. Start nexHEN and the ELF loader
again, leave the original Store closed, and load the KFC client after Home is
ready. Wait for its catalog-ready notification before opening Store. This
setting disables nexHEN's ShellUI features, including its toolbox and folders;
its daemon and HEN services remain available according to nexHEN's
[configuration guide](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/docs/configuration.md).
The user confirmed that the Store works on the firmware 13.20 console after
turning off nexHEN's ShellUI injection and restarting. That is one observed
console run; it does not validate simultaneous nexHEN ShellUI features.

## Why automatic chaining is disabled

nexHEN can [restore prior hooks](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/source/shellui/source/main.cpp#L131-L135)
and [unmap an older ShellUI image](https://github.com/ItsJokerZz/nexHEN/blob/c8c04e5f5341e568cd44eaf33918e67bade279f9/source/shellui/source/unload.cpp#L77-L145)
when its worker is injected again into the same process. A second detour
chained to that image could then call code that has been unmapped. Loading the
KFC client through nexHEN's ShellUI plugin autoload does not provide a shared
RunScript hook or an ownership contract. Safe simultaneous ShellUI support
requires a cooperative callback in nexHEN or a separate verified Store hook
point; neither is available in the current client.

## Full ShellUI coexistence

nexHEN also owns `Sce.PlayStation.PUI.Application.Update/0`, which the current
KFC Install gate uses to obtain a fresh UI-thread scene sample. A narrow
`RunScript` opt-out would restore the catalog, Search and Cart paths but would
not enable Install. Disabling nexHEN's `Update` detour would remove much of its
frame-driven toolbox behavior. [This proposal](NEXHEN_HOOK_API_PROPOSAL.md)
describes a shared callback API for both hooks and safe reinjection.
