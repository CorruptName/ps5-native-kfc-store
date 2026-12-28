// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once

#include "store_executor_name.hpp"

#include <array>
#include <atomic>
#include <cstddef>
#include <string_view>

namespace homebrew_tab {

// These classes deliberately contain no executor name or hash. A different
// Store GetName shape remains visible without exporting the name itself.
enum class StoreDiagnosticExecutorClass : unsigned {
  exact_store = 1,
  title_variant = 2,
  other = 3,
  invalid = 4,
};

inline StoreDiagnosticExecutorClass classify_store_diagnostic_executor(
    std::string_view name) {
  if (is_store_executor(name))
    return StoreDiagnosticExecutorClass::exact_store;
  if (name.empty() || name.size() > 256)
    return StoreDiagnosticExecutorClass::invalid;
  for (unsigned char ch : name) {
    if (ch < 32 || ch > 126)
      return StoreDiagnosticExecutorClass::invalid;
  }
  return name.find("NPXS40047") != std::string_view::npos
      ? StoreDiagnosticExecutorClass::title_variant
      : StoreDiagnosticExecutorClass::other;
}

class StoreDiagnosticExecutorCounts {
public:
  static constexpr unsigned kMaximum = 65535;

  struct Observation {
    StoreDiagnosticExecutorClass executor_class;
    bool first_in_class;
  };

  struct Snapshot {
    unsigned total = 0;
    unsigned exact_store = 0;
    unsigned title_variant = 0;
    unsigned other = 0;
    unsigned invalid = 0;
  };

  Observation observe(std::string_view name) {
    const auto cls = classify_store_diagnostic_executor(name);
    (void)increment(counts_[0]);
    const unsigned previous = increment(counts_[static_cast<unsigned>(cls)]);
    return {cls, previous == 0};
  }

  Snapshot snapshot() const {
    return {counts_[0].load(std::memory_order_acquire),
            counts_[1].load(std::memory_order_acquire),
            counts_[2].load(std::memory_order_acquire),
            counts_[3].load(std::memory_order_acquire),
            counts_[4].load(std::memory_order_acquire)};
  }

private:
  static unsigned increment(std::atomic<unsigned> &value) {
    unsigned previous = value.load(std::memory_order_relaxed);
    while (previous < kMaximum &&
           !value.compare_exchange_weak(previous, previous + 1,
               std::memory_order_acq_rel, std::memory_order_relaxed)) {}
    return previous;
  }

  std::array<std::atomic<unsigned>, 5> counts_{};
};

} // namespace homebrew_tab
