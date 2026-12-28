// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once

#include "store_visual_probe.hpp"
#if defined(HBT_STORE_TEN20_DYNAMIC_SCENE) && HBT_STORE_TEN20_DYNAMIC_SCENE
#include "ten20_compact_visual.hpp"
#endif

#include <cstddef>
#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace homebrew_tab {

// The resident worker publishes complete, validated Store-safe projections.
// ShellUI's RunScript hook only takes an immutable, recent projection; it
// never waits for network I/O or reads a file containing older catalog data.
class StoreLiveVisual {
public:
  // The single resident reader also serves account, queue, and status reads.
  // A healthy catalog can therefore briefly miss its three-second refresh
  // slot while another helper request finishes. Installation still performs
  // its own fresh authenticated check before accepting a package.
  static constexpr std::uint64_t lease_ms = 12000;
  // Store may open while the single resident reader is refreshing account,
  // queue, or status. A previously validated projection from this ShellUI
  // session can seed the first page for a short grace period. Install still
  // performs its own fresh authenticated check.
  static constexpr std::uint64_t startup_lease_ms = 60000;
  static constexpr std::uint64_t expired_age_ms = startup_lease_ms + 1;
  static constexpr std::uint64_t absent_age_ms = startup_lease_ms + 2;

  struct Projection {
    std::vector<std::string> stage_scripts;
#if defined(HBT_STORE_TEN20_DYNAMIC_SCENE) && HBT_STORE_TEN20_DYNAMIC_SCENE
    std::vector<std::string> ten20_stage_scripts;
    std::size_t ten20_bytes = 0;
#endif
    std::string install_script;
    std::string category_id;
    unsigned product_count = 0;
    std::size_t bytes = 0;
    std::uint64_t fetched_ms = 0;
  };

  StoreVisualLoad publish(std::string_view body, std::string_view category_id,
                          unsigned product_count, std::uint64_t fetched_ms) {
    if (category_id.size() != 36 || product_count == 0 ||
        product_count > 1000 || fetched_ms == 0) {
      invalidate();
      return StoreVisualLoad::unsafe_shape;
    }
    for (std::size_t i = 0; i < category_id.size(); ++i) {
      const char ch = category_id[i];
      const bool dash = i == 8 || i == 13 || i == 18 || i == 23;
      if ((dash && ch != '-') || (!dash &&
          !((ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'f') ||
            (ch >= 'A' && ch <= 'F')))) {
        invalidate();
        return StoreVisualLoad::unsafe_shape;
      }
    }
    auto next = std::make_shared<Projection>();
    const StoreVisualLoad result = prepare_store_visual_json(
        body, next->stage_scripts, next->install_script, next->bytes);
    if (result != StoreVisualLoad::ready) {
      invalidate();
      return result;
    }
#if defined(HBT_STORE_TEN20_DYNAMIC_SCENE) && HBT_STORE_TEN20_DYNAMIC_SCENE
#if defined(HBT_STORE_TEN20_FULL_NATIVE_MODEL) && HBT_STORE_TEN20_FULL_NATIVE_MODEL
    // The native EMS model consumes the complete validated Store-safe
    // projection. Keep the small two-tab reduction only for older diagnostics.
    next->ten20_stage_scripts = next->stage_scripts;
    next->ten20_bytes = next->bytes;
#else
    if (!prepare_ten20_compact_visual(body, next->ten20_stage_scripts,
                                      next->ten20_bytes)) {
      invalidate();
      return StoreVisualLoad::unsafe_shape;
    }
#endif
#endif
    next->category_id.assign(category_id);
    next->product_count = product_count;
    next->fetched_ms = fetched_ms;
    std::lock_guard<std::mutex> lock(mutex_);
    current_ = std::move(next);
    return StoreVisualLoad::ready;
  }

  void invalidate() {
    std::lock_guard<std::mutex> lock(mutex_);
    current_.reset();
  }

  std::shared_ptr<const Projection> snapshot(std::uint64_t now_ms) const {
    return snapshot_with_lease(now_ms, lease_ms);
  }

  std::shared_ptr<const Projection> startup_snapshot(
      std::uint64_t now_ms) const {
    return snapshot_with_lease(now_ms, startup_lease_ms);
  }

  // Bounded diagnostic age: absent_age_ms means no valid projection is
  // currently published; expired_age_ms means its age exceeds startup grace.
  std::uint64_t projection_age_ms(std::uint64_t now_ms) const {
    std::lock_guard<std::mutex> lock(mutex_);
    if (!current_ || !now_ms || now_ms < current_->fetched_ms)
      return absent_age_ms;
    const auto age = now_ms - current_->fetched_ms;
    return age > startup_lease_ms ? expired_age_ms : age;
  }

private:
  std::shared_ptr<const Projection> snapshot_with_lease(
      std::uint64_t now_ms, std::uint64_t max_age_ms) const {
    std::lock_guard<std::mutex> lock(mutex_);
    if (!current_ || !now_ms || now_ms < current_->fetched_ms ||
        now_ms - current_->fetched_ms > max_age_ms) return {};
    return current_;
  }

  mutable std::mutex mutex_;
  std::shared_ptr<const Projection> current_;
};

} // namespace homebrew_tab
