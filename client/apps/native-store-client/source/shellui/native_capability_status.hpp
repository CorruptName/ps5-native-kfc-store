#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeCapabilityStatusFields = 16;
inline constexpr std::uint32_t kNativeCapabilityUnknown = 99999;

// Accept only the classifier's bounded numeric ConsoleLog record. The
// caller can write these fields to an FTP support file without admitting
// arbitrary Store strings, URLs, account data, or bundle bytes.
inline bool parse_native_capability_status(
    const std::uint16_t *input, int length,
    std::array<std::uint32_t, kNativeCapabilityStatusFields> &output) {
  static constexpr char prefix[] = "kfcncap1|";
  if (!input || length < 9 + static_cast<int>(kNativeCapabilityStatusFields)
      || length > 128) return false;
  std::size_t cursor = 0;
  for (std::size_t i = 0; i < sizeof(prefix) - 1; ++i, ++cursor)
    if (input[cursor] != static_cast<std::uint16_t>(prefix[i]))
      return false;
  std::array<std::uint32_t, kNativeCapabilityStatusFields> parsed{};
  for (std::size_t field = 0; field < parsed.size(); ++field) {
    std::uint32_t value = 0;
    std::size_t digits = 0;
    while (cursor < static_cast<std::size_t>(length) &&
           input[cursor] >= '0' && input[cursor] <= '9') {
      if (++digits > 5) return false;
      value = value * 10 + (input[cursor++] - '0');
    }
    if (!digits || (value > 65535 && value != kNativeCapabilityUnknown))
      return false;
    parsed[field] = value;
    if (field + 1 < parsed.size()) {
      if (cursor >= static_cast<std::size_t>(length) ||
          input[cursor++] != '|') return false;
    }
  }
  if (cursor != static_cast<std::size_t>(length)) return false;
  if (parsed[0] > 5 ||
      (parsed[2] > 4096 && parsed[2] != kNativeCapabilityUnknown) ||
      (parsed[3] > 4096 && parsed[3] != kNativeCapabilityUnknown) ||
      parsed[14] > 63 || parsed[15] > 1) return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
