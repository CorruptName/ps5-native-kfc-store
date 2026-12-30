#pragma once

#include <array>
#include <cstdint>

namespace homebrew_tab {

inline bool parse_runtime_public_feed_status(
    const std::uint16_t *text, int length,
    std::array<std::uint32_t, 5> &out) {
  constexpr char prefix[] = "kfcpub1|";
  if (!text || length < 17 || length > 37) return false;
  for (unsigned i = 0; i < sizeof(prefix) - 1; ++i)
    if (text[i] != static_cast<std::uint16_t>(prefix[i])) return false;
  int pos = static_cast<int>(sizeof(prefix) - 1);
  std::array<std::uint32_t, 5> parsed{};
  for (std::size_t field = 0; field < parsed.size(); ++field) {
    if (pos >= length || text[pos] < '0' || text[pos] > '9') return false;
    unsigned digits = 0;
    while (pos < length && text[pos] >= '0' && text[pos] <= '9') {
      if (++digits > 5) return false;
      parsed[field] = parsed[field] * 10 + text[pos++] - '0';
    }
    if (parsed[field] > 65535) return false;
    if (field + 1 < parsed.size()) {
      if (pos >= length || text[pos++] != '|') return false;
    }
  }
  if (pos != length) return false;
  out = parsed;
  return true;
}

} // namespace homebrew_tab
