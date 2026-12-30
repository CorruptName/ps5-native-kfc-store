#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeDynamicLateFactoryStatusFields = 6;

// Candidate-only counters for naturally evaluated Webpack factories. The
// ConsoleLog bridge carries no module source, account data, or user input.
// An absent line remains unknown to the report writer.
inline bool parse_native_dynamic_late_factory_status(
    const std::uint16_t *chars, int length,
    std::array<std::uint32_t, kNativeDynamicLateFactoryStatusFields> &out) {
  static constexpr char prefix[] = "kfcdyn5|";
  if (!chars || length < 19 || length > 34) return false;
  for (int i = 0; i < 8; ++i)
    if (chars[i] != static_cast<std::uint16_t>(prefix[i])) return false;
  std::array<std::uint32_t, kNativeDynamicLateFactoryStatusFields> parsed{};
  int at = 8;
  for (std::size_t i = 0; i < parsed.size(); ++i) {
    if (at >= length || chars[at] < '0' || chars[at] > '9') return false;
    std::uint32_t value = 0;
    unsigned digits = 0;
    while (at < length && chars[at] >= '0' && chars[at] <= '9') {
      if (++digits > 4) return false;
      value = value * 10 + static_cast<std::uint32_t>(chars[at++] - '0');
    }
    if (i + 1 == parsed.size() ? value > 1 : value > 4096)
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
