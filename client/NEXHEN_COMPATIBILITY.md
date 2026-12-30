# nexHEN ShellUI compatibility

## KFCHen cooperative hook

[KFCHen](https://github.com/Movinggun/KFCHen) adds a versioned ShellUI hook
broker for `JSJavaScriptExecutor.RunScript`, `PUI.Application.Update`, and
`JSJavaScriptExecutor.ConsoleLog`. The
client source now detects that broker and registers callbacks with it instead
of placing a second inline detour over KFCHen's hooks. The existing direct
detour path remains for sessions without a live KFCHen broker. KFCHen must be
loaded before this client on a fresh ShellUI session. A broker attached to an
older or different ShellUI process is rejected.

The ABI 2 client and KFCHen were live checked together on a PS5 with firmware
13.20 and the bundled Pharaoh2k kstuff. Latest/Browse, game detail, typed
Search, Cart/Back, and Install availability worked. The Install action was not
pressed in that check. Other KFCHen firmware combinations have not yet been
live checked. The observations below describe stock nexHEN.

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

## Stock nexHEN workaround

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
RunScript hook or an ownership contract. KFCHen adds the cooperative callback
contract; this stock nexHEN warning still applies when KFCHen is not loaded.

## Full ShellUI coexistence

nexHEN also owns `Sce.PlayStation.PUI.Application.Update/0` and the executor's
`ConsoleLog/4`, which the Store uses for its UI scene and native action paths.
KFCHen shares all three hooks through one broker, while the direct client path
remains available without KFCHen. [The original proposal](NEXHEN_HOOK_API_PROPOSAL.md)
records the design rationale.
