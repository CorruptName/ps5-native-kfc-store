#pragma once

#include <cstddef>
#include <cstdint>
#include <sys/types.h>

namespace homebrew_tab {

enum class StoreDiagnosticPreflightStatus : unsigned {
  started = 0,
  firmware_unavailable = 1,
  profile_refused = 2,
  profile_accepted = 3,
  shell_ready = 4,
};

struct StoreDiagnosticPreflight {
  std::uint64_t run_id = 0;
  pid_t launcher_pid = 0;
  std::uint32_t live_firmware_raw = 0;
  std::uint32_t sdk_firmware_raw = 0;
  bool kernel_data_present = false;
  bool kernel_allproc_present = false;
  pid_t shellui_pid = 0;
  std::uint64_t shellui_generation = 0;
  StoreDiagnosticPreflightStatus status =
      StoreDiagnosticPreflightStatus::started;
};

std::uint64_t new_store_diagnostic_run_id();
bool format_store_diagnostic_preflight(
    const StoreDiagnosticPreflight &report, char *out, std::size_t capacity,
    std::size_t &written);
bool write_store_diagnostic_preflight(const StoreDiagnosticPreflight &report);

} // namespace homebrew_tab
