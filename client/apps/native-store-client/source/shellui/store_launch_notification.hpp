// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once

#include <atomic>

namespace homebrew_tab {

// A process-lifetime latch for the small set of user-visible launch notices.
// Store preludes and projection refreshes can run repeatedly in one boot.
class StoreLaunchNotification {
 public:
  bool hook_armed() { return claim(1u); }
  bool catalog_ready() { return claim(2u); }
  bool startup_failed() { return claim(4u); }

  const char *claim_startup_failure_message(bool run_script_already_hooked) {
    if (!startup_failed()) return nullptr;
    return run_script_already_hooked
        ? "KFC Store: RunScript already hooked; Store hook not armed."
        : "KFC Store: Startup failed. See /user/data/KfcStoreProbe.";
  }

  // The numeric family comes from the validated, naturally observed Store
  // loader: 2 is native delivery and 3 is legacy BGS. Other values are not
  // identified and must not produce a misleading notification.
  bool family_detected(unsigned family) {
    return (family == 2u || family == 3u) && claim(8u);
  }

 private:
  bool claim(unsigned bit) {
    return (claimed_.fetch_or(bit, std::memory_order_acq_rel) & bit) == 0;
  }

  std::atomic<unsigned> claimed_{0};
};

} // namespace homebrew_tab
