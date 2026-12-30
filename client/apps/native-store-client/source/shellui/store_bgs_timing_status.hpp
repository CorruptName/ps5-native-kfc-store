#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kStoreBgsTimingStatusFields = 25;

// A fixed, count-only line from the Store executor. No text fields, IDs,
// URLs, names or cache contents may cross the ConsoleLog bridge.
inline bool parse_store_bgs_timing_status(
    const std::uint16_t *input, int length,
    std::array<std::uint32_t, kStoreBgsTimingStatusFields> &output) {
  static constexpr char prefix[] = "kfcbgst1|";
  if (!input || length < 9 + static_cast<int>(2 * kStoreBgsTimingStatusFields - 1) ||
      length > 128) return false;
  std::size_t cursor = 0;
  for (std::size_t i = 0; i < sizeof(prefix) - 1; ++i, ++cursor)
    if (input[cursor] != static_cast<std::uint16_t>(prefix[i]))
      return false;
  std::array<std::uint32_t, kStoreBgsTimingStatusFields> parsed{};
  for (std::size_t field = 0; field < parsed.size(); ++field) {
    std::uint32_t value = 0;
    std::size_t digits = 0;
    while (cursor < static_cast<std::size_t>(length) &&
           input[cursor] >= '0' && input[cursor] <= '9') {
      if (++digits > 3) return false;
      value = value * 10 + (input[cursor++] - '0');
    }
    if (!digits || value > 999) return false;
    parsed[field] = value;
    if (field + 1 < parsed.size()) {
      if (cursor >= static_cast<std::size_t>(length) ||
          input[cursor++] != '|') return false;
    }
  }
  if (cursor != static_cast<std::size_t>(length)) return false;
  if (parsed[5] > 1 || parsed[18] > 1 || parsed[19] > 1 ||
      parsed[20] > 1 || parsed[21] > 1 || parsed[22] > 1 ||
      parsed[23] > 1) return false;
  if (parsed[11] > 3 || parsed[12] > 3) return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
