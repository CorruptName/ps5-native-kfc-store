#pragma once

#include <cstddef>
#include <string>
#include <string_view>
#include <vector>

namespace homebrew_tab {

// Derive a small, action-free initial scene from a resident-validated
// Store-safe projection. The output uses the existing bounded stage format.
bool prepare_ten20_compact_visual(std::string_view validated_body,
                                  std::vector<std::string> &stage_scripts,
                                  std::size_t &compact_bytes);

} // namespace homebrew_tab
