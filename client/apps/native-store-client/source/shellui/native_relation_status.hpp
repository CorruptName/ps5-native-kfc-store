#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeRelationStatusFields = 11;
inline constexpr std::uint32_t kNativeRelationUnknown = 99999;

// Field order of native-capability-classifier.js relationLine(). This is
// read-only numeric evidence about cached classes and their live owner; it
// never authorizes a Store hook or an Install action on its own.
enum NativeRelationField : std::size_t {
  kRelationEntryId = 0,
  kRelationModuleCount,
  kRelationOwnerCount,
  kRelationClientCount,
  kRelationClientMatchCount,
  kRelationClientMatchModule,
  kRelationDeliveryCount,
  kRelationDeliveryMatchCount,
  kRelationDeliveryMatchModule,
  kRelationFacadeCount,
  kRelationState,
};
static_assert(kRelationState + 1 == kNativeRelationStatusFields);

inline constexpr std::array<const char *, kNativeRelationStatusFields>
    kNativeRelationFieldNames = {
      "entry_id", "module_count", "owner_count", "client_count",
      "client_match_count", "client_match_module", "delivery_count",
      "delivery_match_count", "delivery_match_module", "facade_count",
      "state"};

inline bool parse_native_relation_status(
    const std::uint16_t *input, int length,
    std::array<std::uint32_t, kNativeRelationStatusFields> &output) {
  static constexpr char prefix[] = "kfcnrel1|";
  if (!input || length < 9 + static_cast<int>(kNativeRelationStatusFields) ||
      length > 128) return false;
  std::size_t cursor = 0;
  for (std::size_t i = 0; i < sizeof(prefix) - 1; ++i, ++cursor)
    if (input[cursor] != static_cast<std::uint16_t>(prefix[i]))
      return false;
  std::array<std::uint32_t, kNativeRelationStatusFields> parsed{};
  for (std::size_t field = 0; field < parsed.size(); ++field) {
    std::uint32_t value = 0;
    std::size_t digits = 0;
    while (cursor < static_cast<std::size_t>(length) &&
           input[cursor] >= '0' && input[cursor] <= '9') {
      if (++digits > 5) return false;
      value = value * 10 + (input[cursor++] - '0');
    }
    if (!digits || (value > 65535 && value != kNativeRelationUnknown))
      return false;
    parsed[field] = value;
    if (field + 1 < parsed.size()) {
      if (cursor >= static_cast<std::size_t>(length) ||
          input[cursor++] != '|') return false;
    }
  }
  if (cursor != static_cast<std::size_t>(length)) return false;
  const auto count_valid = [](std::uint32_t value) { return value <= 4096; };
  const auto module_valid = [&](std::uint32_t value) {
    return value == kNativeRelationUnknown ||
        (value < 4096 &&
         (parsed[kRelationModuleCount] == kNativeRelationUnknown ||
          value < parsed[kRelationModuleCount]));
  };
  if (parsed[kRelationState] > 5 ||
      (parsed[kRelationModuleCount] != kNativeRelationUnknown &&
       (parsed[kRelationModuleCount] == 0 ||
        parsed[kRelationModuleCount] > 4096)) ||
      !module_valid(parsed[kRelationEntryId]) ||
      !module_valid(parsed[kRelationClientMatchModule]) ||
      !module_valid(parsed[kRelationDeliveryMatchModule]) ||
      !count_valid(parsed[kRelationOwnerCount]) ||
      !count_valid(parsed[kRelationClientCount]) ||
      !count_valid(parsed[kRelationDeliveryCount]) ||
      !count_valid(parsed[kRelationFacadeCount]) ||
      parsed[kRelationClientMatchCount] > parsed[kRelationClientCount] ||
      parsed[kRelationDeliveryMatchCount] > parsed[kRelationDeliveryCount] ||
      (parsed[kRelationOwnerCount] != 1 &&
       (parsed[kRelationClientMatchCount] != 0 ||
        parsed[kRelationDeliveryMatchCount] != 0)) ||
      (parsed[kRelationClientMatchCount] == 1) !=
          (parsed[kRelationClientMatchModule] != kNativeRelationUnknown) ||
      (parsed[kRelationDeliveryMatchCount] == 1) !=
          (parsed[kRelationDeliveryMatchModule] != kNativeRelationUnknown) ||
      (parsed[kRelationState] == 2 &&
       (parsed[kRelationOwnerCount] != 1 ||
        parsed[kRelationClientMatchCount] != 1 ||
        parsed[kRelationDeliveryMatchCount] != 1 ||
        parsed[kRelationFacadeCount] != 1))) return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
