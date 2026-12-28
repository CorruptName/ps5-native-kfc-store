#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kSystemExperienceStatusFields = 15;

// The system Store observer emits counts and shape flags only. Reject any
// extra fields, text, or values outside the bounded probe's vocabulary.
inline bool parse_system_experience_status(
    const std::uint16_t *input, int length,
    std::array<std::int32_t, kSystemExperienceStatusFields> &output) {
  static constexpr char prefix[] = "kfcsysbgs1|";
  if (!input || length < 11 + static_cast<int>(kSystemExperienceStatusFields)
      || length > 128) return false;
  std::size_t cursor = 0;
  for (std::size_t i = 0; i < sizeof(prefix) - 1; ++i, ++cursor)
    if (input[cursor] != static_cast<std::uint16_t>(prefix[i]))
      return false;
  std::array<std::int32_t, kSystemExperienceStatusFields> parsed{};
  for (std::size_t field = 0; field < parsed.size(); ++field) {
    bool unknown = false;
    if (cursor < static_cast<std::size_t>(length) && input[cursor] == '-') {
      unknown = true;
      ++cursor;
    }
    std::int32_t value = 0;
    std::size_t digits = 0;
    while (cursor < static_cast<std::size_t>(length) &&
           input[cursor] >= '0' && input[cursor] <= '9') {
      if (++digits > 5) return false;
      value = value * 10 + (input[cursor++] - '0');
    }
    if (!digits || value > 65535 ||
        (unknown && (value != 1 || field < 9 || field > 13)))
      return false;
    parsed[field] = unknown ? -1 : value;
    if (field + 1 < parsed.size()) {
      if (cursor >= static_cast<std::size_t>(length) ||
          input[cursor++] != '|') return false;
    }
  }
  if (cursor != static_cast<std::size_t>(length)) return false;
  if (parsed[0] > 3 || parsed[1] > 5 || parsed[6] > 3 ||
      parsed[7] > 1 || parsed[8] > 1 || parsed[14] > 1)
    return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
