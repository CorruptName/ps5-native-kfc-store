#pragma once

#include <cstdint>

namespace homebrew_tab {

// Keep the two console-tested adapters separate. Every other version only
// observes the Store and writes a bounded FTP support report.
enum class StoreFirmwareRoute {
  legacy_1320,
  native_1020,
  native_generic_candidate,
  native_dynamic_candidate,
  diagnostic,
};

inline StoreFirmwareRoute store_firmware_route(
    std::uint32_t firmware_code, bool enable_1360_native_candidate = false,
    bool enable_generic_native_candidate = false) {
  if (enable_generic_native_candidate && firmware_code != 0)
    return StoreFirmwareRoute::native_generic_candidate;
  switch (firmware_code & 0xffffff00u) {
    case 0x13200000u: return StoreFirmwareRoute::legacy_1320;
    case 0x10200000u: return StoreFirmwareRoute::native_1020;
    case 0x13600000u:
      return enable_1360_native_candidate
          ? StoreFirmwareRoute::native_dynamic_candidate
          : StoreFirmwareRoute::diagnostic;
    default: return StoreFirmwareRoute::diagnostic;
  }
}

inline bool use_native_store_capability_path(std::uint32_t firmware_code) {
  return store_firmware_route(firmware_code) == StoreFirmwareRoute::native_1020;
}

// The standalone launcher must admit a candidate firmware before ShellUI can
// apply its stricter live Store checks. The visual runtime-family trial is
// explicit and never enables Install. Other scene experiments stay on 10.20.
inline bool allow_native_scene_launcher_firmware(
    std::uint32_t firmware_code, bool enable_1360_native_candidate,
    bool enable_generic_native_candidate = false,
    bool enable_runtime_family_visual_candidate = false) {
  const auto family = firmware_code & 0xffff0000u;
  return (enable_generic_native_candidate && firmware_code != 0) ||
      (enable_runtime_family_visual_candidate && firmware_code != 0) ||
      family == 0x10200000u ||
      (enable_1360_native_candidate && family == 0x13600000u);
}

// The PUI FocusActiveScene/superScene walk has only been exercised as an
// install foreground guard on 13.20. On 10.20 and unrecognized firmware the
// worker must leave that managed UI graph alone while Store is starting.
// Until another firmware has a console-validated native foreground source,
// direct install fails closed there.
inline bool allow_worker_managed_store_scene_walk(
    std::uint32_t firmware_code) {
  return (firmware_code & 0xffffff00u) == 0x13200000u;
}

inline bool is_ten20_firmware_code(std::uint32_t firmware_code) {
  return (firmware_code & 0xffffff00u) == 0x10200000u;
}

} // namespace homebrew_tab
