#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeDetailWaitStatusFields = 6;

// Exact 10.20 detail wait counts and a public account-state code only.
// No product, account identity, address, or Store content crosses this log.
inline bool parse_native_detail_wait_status(
    const std::uint16_t *input, int length,
    std::array<std::uint32_t, kNativeDetailWaitStatusFields> &output) {
  if (!input || length < 19 || length > 23) return false;
  static constexpr char prefix[] = "kfct20w|";
  std::size_t cursor = 0;
  for (char ch : prefix) {
    if (ch == '\0') break;
    if (input[cursor++] != static_cast<std::uint16_t>(ch)) return false;
  }
  std::array<std::uint32_t, kNativeDetailWaitStatusFields> parsed{};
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
  if (cursor != static_cast<std::size_t>(length) || parsed[0] != 1 ||
      parsed[5] > 4) return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
