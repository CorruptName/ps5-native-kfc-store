#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::size_t kNativeDiscoveryStatusFields = 17;
inline constexpr std::uint32_t kNativeDiscoveryUnknown = 99999;

// Field order of native-capability-classifier.js discoveryLine(). These are
// numeric structural observations only; none authorizes a Store hook, a
// package mapping, or an Install action.
enum NativeDiscoveryField : std::size_t {
  kDiscoveryState = 0,
  kDiscoveryEntryId,
  kDiscoveryModuleCount,
  kDiscoveryCacheCount,
  kDiscoveryOwnerModule,
  kDiscoveryClientModule,
  kDiscoveryDeliveryModule,
  kDiscoveryFacadeModule,
  kDiscoveryFactoryCount,
  kDiscoveryProfileCandidateCount,
  kDiscoveryExperienceCandidateCount,
  kDiscoveryOtherFactoryCount,
  kDiscoveryProfileFactoryModule,
  kDiscoveryExperienceFactoryModule,
  kDiscoveryFactoryEvidence,
  kDiscoveryRelationshipFlags,
  kDiscoveryErrors,
};
static_assert(kDiscoveryErrors + 1 == kNativeDiscoveryStatusFields,
              "discovery field count must match the wire schema");

inline constexpr std::array<const char *, kNativeDiscoveryStatusFields>
    kNativeDiscoveryFieldNames = {
      "state", "entry_id", "module_count", "cache_count",
      "owner_module", "client_module", "delivery_module", "facade_module",
      "factory_count", "profile_candidate_count",
      "experience_candidate_count", "other_factory_count",
      "profile_factory_module", "experience_factory_module",
      "factory_evidence", "relationship_flags", "errors"};

inline bool parse_native_discovery_status(
    const std::uint16_t *input, int length,
    std::array<std::uint32_t, kNativeDiscoveryStatusFields> &output) {
  static constexpr char prefix[] = "kfcndis2|";
  if (!input || length < 9 + static_cast<int>(kNativeDiscoveryStatusFields) ||
      length > 128) return false;
  std::size_t cursor = 0;
  for (std::size_t i = 0; i < sizeof(prefix) - 1; ++i, ++cursor)
    if (input[cursor] != static_cast<std::uint16_t>(prefix[i]))
      return false;
  std::array<std::uint32_t, kNativeDiscoveryStatusFields> parsed{};
  for (std::size_t field = 0; field < parsed.size(); ++field) {
    std::uint32_t value = 0;
    std::size_t digits = 0;
    while (cursor < static_cast<std::size_t>(length) &&
           input[cursor] >= '0' && input[cursor] <= '9') {
      if (++digits > 5) return false;
      value = value * 10 + (input[cursor++] - '0');
    }
    if (!digits || (value > 65535 && value != kNativeDiscoveryUnknown))
      return false;
    parsed[field] = value;
    if (field + 1 < parsed.size()) {
      if (cursor >= static_cast<std::size_t>(length) ||
          input[cursor++] != '|') return false;
    }
  }
  if (cursor != static_cast<std::size_t>(length)) return false;

  const auto module_id_valid = [&](std::uint32_t value) {
    return value == kNativeDiscoveryUnknown ||
        (value < 4096 && (parsed[kDiscoveryModuleCount] ==
            kNativeDiscoveryUnknown ||
            value < parsed[kDiscoveryModuleCount]));
  };
  if (parsed[kDiscoveryState] > 5 ||
      (parsed[kDiscoveryModuleCount] != kNativeDiscoveryUnknown &&
          (parsed[kDiscoveryModuleCount] == 0 ||
           parsed[kDiscoveryModuleCount] > 4096)) ||
      (parsed[kDiscoveryCacheCount] != kNativeDiscoveryUnknown &&
          parsed[kDiscoveryCacheCount] > 4096) ||
      !module_id_valid(parsed[kDiscoveryEntryId]) ||
      !module_id_valid(parsed[kDiscoveryOwnerModule]) ||
      !module_id_valid(parsed[kDiscoveryClientModule]) ||
      !module_id_valid(parsed[kDiscoveryDeliveryModule]) ||
      !module_id_valid(parsed[kDiscoveryFacadeModule]) ||
      !module_id_valid(parsed[kDiscoveryProfileFactoryModule]) ||
      !module_id_valid(parsed[kDiscoveryExperienceFactoryModule]) ||
      parsed[kDiscoveryFactoryCount] > 4096 ||
      parsed[kDiscoveryProfileCandidateCount] > 4096 ||
      parsed[kDiscoveryExperienceCandidateCount] > 4096 ||
      parsed[kDiscoveryOtherFactoryCount] > 4096 ||
      parsed[kDiscoveryProfileCandidateCount] +
          parsed[kDiscoveryExperienceCandidateCount] +
          parsed[kDiscoveryOtherFactoryCount] !=
          parsed[kDiscoveryFactoryCount] ||
      (parsed[kDiscoveryCacheCount] != kNativeDiscoveryUnknown &&
          parsed[kDiscoveryFactoryCount] > parsed[kDiscoveryCacheCount]) ||
      parsed[kDiscoveryFactoryEvidence] > 2 ||
      (parsed[kDiscoveryRelationshipFlags] != 0 &&
          parsed[kDiscoveryRelationshipFlags] != 3 &&
          parsed[kDiscoveryRelationshipFlags] != 15) ||
      parsed[kDiscoveryErrors] > 1) return false;

  const bool factory_ids_known =
      parsed[kDiscoveryProfileFactoryModule] != kNativeDiscoveryUnknown &&
      parsed[kDiscoveryExperienceFactoryModule] != kNativeDiscoveryUnknown &&
      parsed[kDiscoveryProfileFactoryModule] !=
          parsed[kDiscoveryExperienceFactoryModule];
  if ((parsed[kDiscoveryFactoryEvidence] == 0 &&
          (parsed[kDiscoveryProfileFactoryModule] != kNativeDiscoveryUnknown ||
           parsed[kDiscoveryExperienceFactoryModule] != kNativeDiscoveryUnknown)) ||
      (parsed[kDiscoveryFactoryEvidence] > 0 && !factory_ids_known) ||
      (parsed[kDiscoveryFactoryEvidence] == 1 &&
          (parsed[kDiscoveryProfileCandidateCount] != 1 ||
           parsed[kDiscoveryExperienceCandidateCount] != 1 ||
           parsed[kDiscoveryRelationshipFlags] != 3)) ||
      (parsed[kDiscoveryFactoryEvidence] == 2 &&
          parsed[kDiscoveryRelationshipFlags] != 15)) return false;
  output = parsed;
  return true;
}

} // namespace homebrew_tab
