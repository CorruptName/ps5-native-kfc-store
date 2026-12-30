#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeCategoryStatusFields = 4;

// Only bounded counts from the synthetic 10.20 category shim are accepted.
// No category IDs, package names, URLs, or response bodies are recorded.
inline bool parse_native_category_status(
    const std::uint16_t *input, int length,
    std::array<std::uint32_t, kNativeCategoryStatusFields> &output) {
  static constexpr char prefix[] = "kfct20d|";
  if (!input || length < 15 || length > 19) return false;
  std::size_t cursor = 0;
  for (std::size_t i = 0; i < sizeof(prefix) - 1; ++i, ++cursor)
    if (input[cursor] != static_cast<std::uint16_t>(prefix[i]))
      return false;
  std::array<std::uint32_t, kNativeCategoryStatusFields> parsed{};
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
  if (cursor != static_cast<std::size_t>(length) || parsed[0] != 1)
    return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
