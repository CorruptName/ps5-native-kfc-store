#pragma once

#include "store_native_install_confirmation.hpp"
#include "store_ui_update_probe.hpp"

#include <array>
#include <chrono>
#include <condition_variable>
#include <cstddef>
#include <cstdint>
#include <mutex>
#include <optional>
#include <thread>

namespace homebrew_tab {

// A Store AppScene is necessary but insufficient when a system modal is
// focused inside that app. Unknown leaves fail closed until a console trace
// proves they belong to the interactive Store catalog or product detail.
inline bool store_ui_scene_is_install_foreground(
    StoreUiSceneObservation observation) {
  if (observation.status != StoreUiSceneStatus::ok ||
      observation.nearest_app != StoreUiSceneKind::store_app)
    return false;
  return (observation.leaf == StoreUiSceneKind::store_main_react ||
          observation.leaf == StoreUiSceneKind::store_standalone_react) &&
      observation.app_depth > 0 && observation.app_depth <= 8;
}

// Every call requests a new UI-thread observation; a previous Store sample
// never authorizes another check. The fixed queue allows concurrent worker
// and dispatcher callers without sharing a stale result. The UI callback
// claims one ticket per invocation and must call publish_sample after taking
// the current native scene reading. No managed work or file I/O happens here.
class StoreUiSceneChallengeForeground final : public StoreInstallForeground {
public:
  struct Ticket {
    std::uint64_t generation = 0;
    std::uint64_t sequence = 0;
  };

  static constexpr std::size_t max_pending = 8;
  static constexpr auto max_age = std::chrono::milliseconds(500);

  explicit StoreUiSceneChallengeForeground(
      std::chrono::milliseconds timeout = max_age)
      : timeout_(timeout > max_age ? max_age : timeout) {}

  void arm(std::uint64_t generation) {
    std::lock_guard<std::mutex> lock(mutex_);
    generation_ = generation;
    armed_ = generation != 0;
    for (auto &request : requests_) request = {};
    condition_.notify_all();
  }

  void invalidate() { arm(0); }

  // Call on each PUI Update invocation. A foreground query accidentally
  // invoked on the UI callback thread must refuse instead of waiting on itself.
  void mark_ui_thread() {
    std::lock_guard<std::mutex> lock(mutex_);
    ui_thread_id_ = std::this_thread::get_id();
  }

  std::optional<Ticket> claim_pending() {
    std::lock_guard<std::mutex> lock(mutex_);
    ui_thread_id_ = std::this_thread::get_id();
    if (!armed_) return std::nullopt;
    Request *oldest = nullptr;
    for (auto &request : requests_)
      if (request.active && !request.claimed &&
          (!oldest || request.sequence < oldest->sequence))
        oldest = &request;
    if (!oldest) return std::nullopt;
    oldest->claimed = true;
    return Ticket{generation_, oldest->sequence};
  }

  bool publish_sample(Ticket ticket, StoreUiSceneObservation observation) {
    const auto now = std::chrono::steady_clock::now();
    std::lock_guard<std::mutex> lock(mutex_);
    if (!armed_ || ticket.generation != generation_) return false;
    for (auto &request : requests_) {
      if (!request.active || !request.claimed || request.complete ||
          request.sequence != ticket.sequence) continue;
      if (now < request.requested_at ||
          now - request.requested_at > timeout_) return false;
      request.observation = observation;
      request.sampled_at = now;
      request.complete = true;
      condition_.notify_all();
      return true;
    }
    return false;
  }

  bool is_current_store() override {
    std::unique_lock<std::mutex> lock(mutex_);
    if (!armed_ || timeout_ <= std::chrono::milliseconds(0) ||
        std::this_thread::get_id() == ui_thread_id_)
      return false;
    Request *slot = nullptr;
    for (auto &request : requests_)
      if (!request.active) { slot = &request; break; }
    if (!slot) return false;
    ++sequence_;
    if (sequence_ == 0) ++sequence_;
    const auto expected_generation = generation_;
    const auto expected_sequence = sequence_;
    *slot = {};
    slot->active = true;
    slot->sequence = expected_sequence;
    slot->requested_at = std::chrono::steady_clock::now();
    const bool answered = condition_.wait_for(lock, timeout_, [&] {
      return slot->complete || !armed_ ||
          generation_ != expected_generation ||
          slot->sequence != expected_sequence || !slot->active;
    });
    const auto now = std::chrono::steady_clock::now();
    const bool allowed = answered && armed_ && slot->active &&
        slot->complete && generation_ == expected_generation &&
        slot->sequence == expected_sequence &&
        slot->sampled_at >= slot->requested_at &&
        slot->sampled_at <= now &&
        now - slot->sampled_at <= timeout_ &&
        store_ui_scene_is_install_foreground(slot->observation);
    if (generation_ == expected_generation &&
        slot->sequence == expected_sequence) *slot = {};
    return allowed;
  }

private:
  struct Request {
    bool active = false;
    bool claimed = false;
    bool complete = false;
    std::uint64_t sequence = 0;
    std::chrono::steady_clock::time_point requested_at{};
    std::chrono::steady_clock::time_point sampled_at{};
    StoreUiSceneObservation observation{};
  };

  const std::chrono::milliseconds timeout_;
  std::mutex mutex_;
  std::condition_variable condition_;
  std::array<Request, max_pending> requests_{};
  std::thread::id ui_thread_id_{};
  std::uint64_t generation_ = 0;
  std::uint64_t sequence_ = 0;
  bool armed_ = false;
};

} // namespace homebrew_tab
