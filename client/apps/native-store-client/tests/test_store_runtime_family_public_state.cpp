#include "../source/shellui/store_runtime_family_public_state.hpp"

#include <cassert>
#include <string>

int main() {
  using homebrew_tab::StoreRuntimeFamilyPublicState;
  using homebrew_tab::runtime_family_public_state_script;
  StoreRuntimeFamilyPublicState state{};
  state.epoch_before = state.epoch_after = state.account_epoch =
      state.queue_epoch = state.saved_epoch = 7;
  state.account_ready = true;
  state.account_script =
      "globalThis.__kfcStoreAccountStateV1={\"state\":\"signed_in\"};";
  state.queue_script =
      "globalThis.__kfcStoreQueueStateV1={\"version\":1};";
  state.saved_script =
      "globalThis.__kfcStoreSavedStateV1={\"version\":1};";
  const std::string complete = runtime_family_public_state_script(state);
  assert(complete == state.account_script + state.queue_script +
                     state.saved_script);

  state.queue_epoch = 6;
  assert(runtime_family_public_state_script(state) ==
         state.account_script +
         "globalThis.__kfcStoreQueueStateV1=null;" + state.saved_script);
  state.queue_epoch = 7;
  state.saved_epoch = 6;
  assert(runtime_family_public_state_script(state) ==
         state.account_script + state.queue_script +
         "globalThis.__kfcStoreSavedStateV1=null;");
  state.saved_epoch = 7;
  state.epoch_after = 8;
  assert(runtime_family_public_state_script(state) ==
         "globalThis.__kfcStoreAccountStateV1={state:'error'};"
         "globalThis.__kfcStoreQueueStateV1=null;"
         "globalThis.__kfcStoreSavedStateV1=null;");
  state.epoch_after = 7;
  state.account_script =
      "globalThis.__kfcStoreAccountStateV1={\"state\":\"signed_out\"};";
  assert(runtime_family_public_state_script(state) ==
         state.account_script +
         "globalThis.__kfcStoreQueueStateV1=null;"
         "globalThis.__kfcStoreSavedStateV1=null;");
  state.account_ready = false;
  assert(runtime_family_public_state_script(state).find("signed_out") ==
         std::string::npos);
  state.account_ready = true;
  state.account_script =
      "globalThis.__kfcStoreAccountStateV1={\"state\":\"signed_in\"};";
  state.queue_script = "globalThis.__kfcStoreQueueStateV1={" +
      std::string(16 * 1024 + 48, 'x') + "};";
  assert(runtime_family_public_state_script(state).find(
      "globalThis.__kfcStoreQueueStateV1=null;") != std::string::npos);
}
