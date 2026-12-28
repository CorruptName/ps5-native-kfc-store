#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeCachedRouteStatusFields = 12;

// Accept only the bounded counters emitted by the exact synthetic route
// bridge. No link IDs, account data, or Store response text enter this record.
inline bool parse_native_cached_route_status(
    const std::uint16_t *input, int length,
    std::array<std::uint32_t, kNativeCachedRouteStatusFields> &output) {
  static constexpr char prefix[] = "kfct20c|";
  if (!input || length < 31 || length > 43) return false;
  std::size_t cursor = 0;
  for (std::size_t i = 0; i < sizeof(prefix) - 1; ++i, ++cursor)
    if (input[cursor] != static_cast<std::uint16_t>(prefix[i]))
      return false;
  std::array<std::uint32_t, kNativeCachedRouteStatusFields> parsed{};
  for (std::size_t field = 0; field < parsed.size(); ++field) {
    if (cursor >= static_cast<std::size_t>(length) ||
        input[cursor] < '0' || input[cursor] > '9') return false;
    std::uint32_t value = 0;
    std::size_t digits = 0;
    while (cursor < static_cast<std::size_t>(length) &&
           input[cursor] >= '0' && input[cursor] <= '9') {
      if (++digits > 2) return false;
      value = value * 10 + (input[cursor++] - '0');
    }
    if (value > 99) return false;
    parsed[field] = value;
    if (field + 1 < parsed.size()) {
      if (cursor >= static_cast<std::size_t>(length) ||
          input[cursor++] != '|') return false;
    }
  }
  if (cursor != static_cast<std::size_t>(length) ||
      parsed[1] > 1 || parsed[2] > 1 || parsed[8] > 1) return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
