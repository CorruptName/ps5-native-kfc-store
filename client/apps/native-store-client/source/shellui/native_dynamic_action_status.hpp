#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeDynamicActionStatusFields = 8;
inline constexpr std::size_t kNativeDynamicCatalogStatusFields = 3;
inline constexpr std::size_t kNativeDynamicRequestStatusFields = 6;
inline constexpr std::size_t kNativeDynamicOptionalRoleStatusFields = 8;

// Candidate-only, fixed booleans. No Store text or account data crosses the
// ConsoleLog bridge. An absent message remains unknown to the report writer.
inline bool parse_native_dynamic_action_status(
    const std::uint16_t *chars, int length,
    std::array<std::uint32_t, kNativeDynamicActionStatusFields> &out) {
  static constexpr char prefix[] = "kfcdyn1|";
  if (!chars || length != 23) return false;
  for (int i = 0; i < 8; ++i)
    if (chars[i] != static_cast<std::uint16_t>(prefix[i])) return false;
  std::array<std::uint32_t, kNativeDynamicActionStatusFields> parsed{};
  for (std::size_t i = 0; i < parsed.size(); ++i) {
    const int at = 8 + static_cast<int>(i) * 2;
    if (chars[at] != '0' && chars[at] != '1') return false;
    parsed[i] = static_cast<std::uint32_t>(chars[at] - '0');
    if (i + 1 != parsed.size() && chars[at + 1] != '|') return false;
  }
  out = parsed;
  return true;
}

inline bool parse_native_dynamic_catalog_status(
    const std::uint16_t *chars, int length,
    std::array<std::uint32_t, kNativeDynamicCatalogStatusFields> &out) {
  static constexpr char prefix[] = "kfcdyn2|";
  if (!chars || length < 13 || length > 16) return false;
  for (int i = 0; i < 8; ++i)
    if (chars[i] != static_cast<std::uint16_t>(prefix[i])) return false;
  std::array<std::uint32_t, kNativeDynamicCatalogStatusFields> parsed{};
  int at = 8;
  for (std::size_t i = 0; i < parsed.size(); ++i) {
    if (at >= length || chars[at] < '0' || chars[at] > '9')
      return false;
    unsigned value = static_cast<unsigned>(chars[at++] - '0');
    if (at < length && chars[at] >= '0' && chars[at] <= '9')
      value = value * 10 + static_cast<unsigned>(chars[at++] - '0');
    parsed[i] = value;
    if (i + 1 != parsed.size()) {
      if (at >= length || chars[at++] != '|') return false;
    }
  }
  if (at != length) return false;
  out = parsed;
  return true;
}

// Dynamic catalog discovery reports only numeric role counts and module IDs.
// 99999 means a module was not observed; it is not a failed runtime contract.
inline bool parse_native_dynamic_request_status(
    const std::uint16_t *chars, int length,
    std::array<std::uint32_t, kNativeDynamicRequestStatusFields> &out) {
  static constexpr char prefix[] = "kfcdyn3|1|";
  if (!chars || length < 22 || length > 43) return false;
  for (int i = 0; i < 10; ++i)
    if (chars[i] != static_cast<std::uint16_t>(prefix[i])) return false;
  std::array<std::uint32_t, kNativeDynamicRequestStatusFields> parsed{};
  int at = 10;
  for (std::size_t i = 0; i < parsed.size(); ++i) {
    if (at >= length || chars[at] < '0' || chars[at] > '9') return false;
    std::uint32_t value = 0;
    unsigned digits = 0;
    while (at < length && chars[at] >= '0' && chars[at] <= '9') {
      if (++digits > 5) return false;
      value = value * 10 + static_cast<std::uint32_t>(chars[at++] - '0');
    }
    const bool module_id = i == 3 || i == 5;
    if (module_id ? (value > 4095 && value != 99999) : value > 99)
      return false;
    parsed[i] = value;
    if (i + 1 < parsed.size() && (at >= length || chars[at++] != '|'))
      return false;
  }
  if (at != length) return false;
  out = parsed;
  return true;
}

// A deferred optional-action scan reports bounded role candidate counts.
// Module 9999 means no Entity factory was related to the live seed cache.
inline bool parse_native_dynamic_optional_role_status(
    const std::uint16_t *chars, int length,
    std::array<std::uint32_t, kNativeDynamicOptionalRoleStatusFields> &out) {
  static constexpr char prefix[] = "kfcdyn4|";
  if (!chars || length < 23 || length > 33) return false;
  for (int i = 0; i < 8; ++i)
    if (chars[i] != static_cast<std::uint16_t>(prefix[i])) return false;
  std::array<std::uint32_t, kNativeDynamicOptionalRoleStatusFields> parsed{};
  int at = 8;
  for (std::size_t i = 0; i < parsed.size(); ++i) {
    if (at >= length || chars[at] < '0' || chars[at] > '9') return false;
    std::uint32_t value = 0;
    unsigned digits = 0;
    while (at < length && chars[at] >= '0' && chars[at] <= '9') {
      if (++digits > 4) return false;
      value = value * 10 + static_cast<std::uint32_t>(chars[at++] - '0');
    }
    if (i == 0 ? value > 4 : i == 1 ? value > 6 :
        i == 7 ? (value > 4095 && value != 9999) : value > 99)
      return false;
    parsed[i] = value;
    if (i + 1 < parsed.size() && (at >= length || chars[at++] != '|'))
      return false;
  }
  if (at != length) return false;
  out = parsed;
  return true;
}

} // namespace homebrew_tab
