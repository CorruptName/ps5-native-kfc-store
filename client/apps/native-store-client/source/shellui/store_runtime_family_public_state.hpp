#pragma once

#include <cstdint>
#include <string>
#include <string_view>

namespace homebrew_tab {

// These are already validated, public helper projections. Each field is
// copied under its own worker mutex; the epochs prevent an old account's
// queue or saved list from being shown after an account transition.
struct StoreRuntimeFamilyPublicState {
  std::uint32_t epoch_before = 0;
  std::uint32_t epoch_after = 0;
  std::uint32_t account_epoch = 0;
  std::uint32_t queue_epoch = 0;
  std::uint32_t saved_epoch = 0;
  bool account_ready = false;
  std::string account_script;
  std::string queue_script;
  std::string saved_script;
};

inline std::string runtime_family_public_state_script(
    const StoreRuntimeFamilyPublicState &state) {
  constexpr std::string_view error =
      "globalThis.__kfcStoreAccountStateV1={state:'error'};";
  constexpr std::string_view empty_queue =
      "globalThis.__kfcStoreQueueStateV1=null;";
  constexpr std::string_view empty_saved =
      "globalThis.__kfcStoreSavedStateV1=null;";
  constexpr std::string_view account_prefix =
      "globalThis.__kfcStoreAccountStateV1={\"state\":\"";
  constexpr std::string_view queue_prefix =
      "globalThis.__kfcStoreQueueStateV1={";
  constexpr std::string_view saved_prefix =
      "globalThis.__kfcStoreSavedStateV1={";

  const bool consistent = state.epoch_before != 0 &&
      state.epoch_before == state.epoch_after &&
      state.account_epoch == state.epoch_before && state.account_ready &&
      state.account_script.size() <= 256 &&
      state.account_script.rfind(account_prefix, 0) == 0 &&
      state.account_script.ends_with(';');
  const bool signed_in = consistent && state.account_script.rfind(
      "globalThis.__kfcStoreAccountStateV1={\"state\":\"signed_in\"", 0) == 0;
  const bool queue_valid = signed_in &&
      state.queue_epoch == state.epoch_before &&
      state.queue_script.size() <= 16 * 1024 + 48 &&
      state.queue_script.rfind(queue_prefix, 0) == 0 &&
      state.queue_script.ends_with(';');
  const bool saved_valid = signed_in &&
      state.saved_epoch == state.epoch_before &&
      state.saved_script.size() <= 16 * 1024 + 48 &&
      state.saved_script.rfind(saved_prefix, 0) == 0 &&
      state.saved_script.ends_with(';');

  std::string script;
  script.reserve((consistent ? state.account_script.size() : error.size()) +
      (queue_valid ? state.queue_script.size() : empty_queue.size()) +
      (saved_valid ? state.saved_script.size() : empty_saved.size()));
  script += consistent ? state.account_script : error;
  script += queue_valid ? state.queue_script : empty_queue;
  script += saved_valid ? state.saved_script : empty_saved;
  return script;
}

} // namespace homebrew_tab
