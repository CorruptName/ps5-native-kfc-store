#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeDiagnosticDetailStatusFields = 8;

// Private 10.20 records contain only bounded numeric counters. The first
// field is a schema version; neither record carries a product ID or account
// data. Parse them before publishing to the FTP report.
inline bool parse_native_diagnostic_detail_status(
    const std::uint16_t *input, int length, char kind,
    std::array<std::uint32_t, kNativeDiagnosticDetailStatusFields> &output) {
  if (!input || (kind != 's' && kind != 'a' && kind != 'i' &&
                  kind != 'p' && kind != 'x') ||
      length < 23 || length > 31) return false;
  static constexpr char prefix[] = "kfct20";
  std::size_t cursor = 0;
  for (char ch : prefix) {
    if (ch == '\0') break;
    if (input[cursor++] != static_cast<std::uint16_t>(ch)) return false;
  }
  if (input[cursor++] != static_cast<std::uint16_t>(kind) ||
      input[cursor++] != '|') return false;
  std::array<std::uint32_t, kNativeDiagnosticDetailStatusFields> parsed{};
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
