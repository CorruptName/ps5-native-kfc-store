#pragma once

#include <cstdint>
#include <string>
#include <string_view>

namespace homebrew_tab {

inline constexpr const char *kStoreBundleSupportReportPath =
#if defined(HBT_STORE_DIAGNOSTIC_ONLY) && HBT_STORE_DIAGNOSTIC_ONLY
    "/user/data/KfcStoreFirmwareDiagnostic/support.txt";
#else
    "/user/data/KfcStoreProbe/support.txt";
#endif

enum class StoreSupportStage {
  unknown,
  preflight,
  bundle,
  loader,
  module,
  delivery,
  experience,
  overlay,
  action,
};

enum class StoreUnsupportedReason {
  unknown,
  firmware_unrecognized,
  diagnostic_only,
  active_bundle_unverified,
  loader_not_seen,
  loader_ambiguous,
  delivery_method_missing,
  delivery_method_ambiguous,
  experience_shape_changed,
  overlay_not_applied,
  action_path_unverified,
  store_sign_in_gate,
  capability_scan_failed,
};

enum class StoreObservationReason {
  none,
  awaiting_store_prelude,
  no_store_prelude,
};

enum class StoreReportStatus {
  unsupported,
  ready,
};

// The diagnostic does not inspect arbitrary managed objects. A Store
// IJSBundle argument therefore has no supported active-byte capture path.
enum class StoreActiveCaptureStatus {
  unknown,
  not_observed,
  unavailable_ijsbundle,
  unavailable_byte_array,
  validated_byte_array,
};

inline StoreActiveCaptureStatus classify_store_active_capture(
    bool store_prelude_observed, std::string_view run_arg_name,
    bool validated_active_hbc) {
  if (!store_prelude_observed)
    return StoreActiveCaptureStatus::not_observed;
  if (run_arg_name == "ReactNative.Bridge.BundleLoader.IJSBundle")
    return StoreActiveCaptureStatus::unavailable_ijsbundle;
  if (run_arg_name == "System.Byte[]")
    return validated_active_hbc
        ? StoreActiveCaptureStatus::validated_byte_array
        : StoreActiveCaptureStatus::unavailable_byte_array;
  return StoreActiveCaptureStatus::unknown;
}

// capability_flags from a read-only runtime scan; independent bits may be
// set together. A method name is evidence for triage, not hook permission.
inline constexpr int kStoreCapabilityLegacyBgs = 1;
inline constexpr int kStoreCapabilityGetExperience = 2;
inline constexpr int kStoreCapabilityGetProfile = 4;

// Supply only version strings, fixed-size digests, and numeric observations.
// Every field may be unavailable. The formatter writes "unknown" instead of
// admitting arbitrary text or guessing which installed bundle was active.
struct StoreBundleSupportReport {
  StoreReportStatus status = StoreReportStatus::unsupported;
  int shellui_pid = -1;
  std::uint64_t shellui_generation = 0;
  int runscript_total = -1;
  int runscript_exact_store = -1;
  int runscript_title_variant = -1;
  int runscript_other = -1;
  int runscript_invalid = -1;
  std::string firmware_version;
  std::string system_manifest_version;
  std::string ota_manifest_version;
  std::string active_hbc_sha256;
  std::string installed_system_hbc_sha256;
  std::string installed_ota_hbc_sha256;
  StoreActiveCaptureStatus active_capture_status =
      StoreActiveCaptureStatus::unknown;

  int loader_entry_id = -1;
  int loader_state = -1;
  int loader_module_count = -1;
  int cached_module_count = -1;
  int owner_candidate_count = -1;
  int owner_candidate_module = -1;
  int client_candidate_count = -1;
  int client_candidate_module = -1;
  int legacy_candidate_count = -1;
  int legacy_candidate_module = -1;
  int delivery_candidate_count = -1;
  int delivery_candidate_module = -1;
  int facade_candidate_count = -1;
  int facade_candidate_module = -1;
  int capability_flags = -1;
  int capability_scans = -1;
  int capability_errors = -1;
  int console_bridge_available = -1;

  int discovery_state = -1;
  int factory_candidate_count = -1;
  int profile_factory_candidate_count = -1;
  int experience_factory_candidate_count = -1;
  int profile_factory_module = -1;
  int experience_factory_module = -1;
  int factory_evidence = -1;
  int relationship_flags = -1;

  // Separate kfcnrel1 observation. These are match counts against the one
  // naturally populated owner, not the raw cached-class counts above.
  int client_relation_match_count = -1;
  int client_relation_module = -1;
  int delivery_relation_match_count = -1;
  int delivery_relation_module = -1;

  int profile_status = -1;
  int experience_calls = -1;
  int experience_resolved = -1;
  int experience_rejected = -1;
  int overlay_applied = -1;

  StoreSupportStage failure_stage = StoreSupportStage::unknown;
  StoreUnsupportedReason unsupported_reason = StoreUnsupportedReason::unknown;
  StoreObservationReason observation_reason = StoreObservationReason::none;
  int failure_status = -1;
};

// Output is ASCII, bounded to 2 KiB, and contains no free-form runtime text.
bool format_store_bundle_support_report(
    const StoreBundleSupportReport &report, std::string &out);

// Atomic replacement of support.txt in the fixed probe directory. The
// directory override exists only for the host fixture test.
bool write_store_bundle_support_report(
    const StoreBundleSupportReport &report,
    const char *directory = "/user/data/KfcStoreProbe");

} // namespace homebrew_tab
