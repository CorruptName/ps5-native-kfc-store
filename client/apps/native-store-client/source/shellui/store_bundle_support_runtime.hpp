#pragma once

#include "native_capability_status.hpp"
#include "native_discovery_status.hpp"
#include "native_relation_status.hpp"
#include "store_bundle_support_report.hpp"
#include "ten20_bundle_gate.hpp"

#include <array>
#include <cstdint>

namespace homebrew_tab {

inline constexpr std::uint64_t kStorePreludeObservationWindowMs = 30000;

inline bool no_store_prelude_report_due(std::uint64_t hook_armed_ms,
                                        std::uint64_t now_ms,
                                        bool prelude_seen,
                                        bool report_attempted) {
  return !prelude_seen && !report_attempted && hook_armed_ms != 0 &&
      now_ms >= hook_armed_ms &&
      now_ms - hook_armed_ms >= kStorePreludeObservationWindowMs;
}

inline StoreBundleSupportReport make_no_store_prelude_report() {
  StoreBundleSupportReport report;
  report.observation_reason = StoreObservationReason::no_store_prelude;
  return report;
}

// The worker calls this after the native Store probe has had time to observe
// a loader. The inputs are already bounded numeric telemetry; no Store string
// or network data enters the support report. This is diagnostic evidence,
// not adapter authorization.
struct StoreBundleSupportObservation {
  bool capability_observed = false;
  std::array<std::uint32_t, kNativeCapabilityStatusFields> capability{};
  bool discovery_observed = false;
  std::array<std::uint32_t, kNativeDiscoveryStatusFields> discovery{};
  bool relation_observed = false;
  std::array<std::uint32_t, kNativeRelationStatusFields> relation{};
  int capability_scans = -1;
  std::uint32_t bundle_gate = 0;
  std::uint32_t module_shape_ok = 0;
  std::uint32_t native_phase = 0;
  std::uint32_t native_failure_stage = 0;
  std::uint32_t fetch_experience_calls = 0;
  std::uint32_t fetch_experience_errors = 0;
  std::uint32_t transformed_scene_ok = 0;
};

// The static loader scan can report an ambiguous owner even after the 10.20
// native Store has delivered a verified scene. Accept that case only with
// independent evidence from the native hook and a non-denied bundle gate.
// Other unrecognized shapes still produce a support report.
inline bool native_store_ready(std::uint32_t classifier_state,
    std::uint32_t native_phase, std::uint32_t module_shape_ok,
    std::uint32_t native_failure_stage, std::uint32_t experience_calls,
    std::uint32_t overlay_applied, std::uint32_t bundle_gate) {
  return (classifier_state == 2 || classifier_state == 4) &&
      native_phase == 3 &&
      module_shape_ok != 0 && native_failure_stage == 0 &&
      experience_calls != 0 && overlay_applied != 0 &&
      (bundle_gate == static_cast<unsigned>(Ten20VisualBundleGate::exact_hbc) ||
       bundle_gate == static_cast<unsigned>(
           Ten20VisualBundleGate::interface_shape_only));
}

inline int support_numeric(std::uint32_t value, std::uint32_t maximum) {
  return value <= maximum ? static_cast<int>(value) : -1;
}

inline StoreBundleSupportReport make_store_bundle_support_report(
    const StoreBundleSupportObservation &observation) {
  StoreBundleSupportReport report;
  if (observation.capability_observed) {
    const auto &capability = observation.capability;
    report.loader_state = support_numeric(capability[0], 5);
    report.loader_entry_id = support_numeric(capability[1], 8191);
    report.loader_module_count = support_numeric(capability[2], 16384);
    report.cached_module_count = support_numeric(capability[3], 16384);
    report.owner_candidate_count = support_numeric(capability[4], 8192);
    report.owner_candidate_module = support_numeric(capability[5], 8191);
    report.client_candidate_count = support_numeric(capability[6], 8192);
    report.client_candidate_module = support_numeric(capability[7], 8191);
    report.delivery_candidate_count = support_numeric(capability[8], 8192);
    report.delivery_candidate_module = support_numeric(capability[9], 8191);
    report.facade_candidate_count = support_numeric(capability[10], 8192);
    report.facade_candidate_module = support_numeric(capability[11], 8191);
    report.legacy_candidate_count = support_numeric(capability[12], 8192);
    report.legacy_candidate_module = support_numeric(capability[13], 8191);
    report.capability_flags = support_numeric(capability[14], 65535);
    report.capability_errors = support_numeric(capability[15], 65535);
  }
  report.capability_scans = observation.capability_scans;
  if (observation.discovery_observed) {
    const auto &discovery = observation.discovery;
    report.discovery_state = support_numeric(discovery[kDiscoveryState], 5);
    report.factory_candidate_count = support_numeric(
        discovery[kDiscoveryFactoryCount], 4096);
    report.profile_factory_candidate_count = support_numeric(
        discovery[kDiscoveryProfileCandidateCount], 4096);
    report.experience_factory_candidate_count = support_numeric(
        discovery[kDiscoveryExperienceCandidateCount], 4096);
    report.profile_factory_module = support_numeric(
        discovery[kDiscoveryProfileFactoryModule], 8191);
    report.experience_factory_module = support_numeric(
        discovery[kDiscoveryExperienceFactoryModule], 8191);
    report.factory_evidence = support_numeric(
        discovery[kDiscoveryFactoryEvidence], 2);
    report.relationship_flags = support_numeric(
        discovery[kDiscoveryRelationshipFlags], 63);
  }
  if (observation.relation_observed) {
    const auto &relation = observation.relation;
    report.client_relation_match_count = support_numeric(
        relation[kRelationClientMatchCount], 4096);
    report.client_relation_module = support_numeric(
        relation[kRelationClientMatchModule], 8191);
    report.delivery_relation_match_count = support_numeric(
        relation[kRelationDeliveryMatchCount], 4096);
    report.delivery_relation_module = support_numeric(
        relation[kRelationDeliveryMatchModule], 8191);
  }
  report.experience_calls = support_numeric(
      observation.fetch_experience_calls, 65535);
  report.experience_rejected = support_numeric(
      observation.fetch_experience_errors, 65535);
  report.overlay_applied = support_numeric(
      observation.transformed_scene_ok, 65535);

  // Report the most specific observed failure first. A seed/setup exception
  // can occur before the read-only loader classifier emits its first sample.
  if (observation.native_failure_stage != 0) {
    report.failure_stage = StoreSupportStage::overlay;
    report.unsupported_reason = StoreUnsupportedReason::overlay_not_applied;
    report.failure_status = support_numeric(
        observation.native_failure_stage, 65535);
  } else if (observation.bundle_gate == 2) {
    report.failure_stage = StoreSupportStage::bundle;
    report.unsupported_reason =
        StoreUnsupportedReason::active_bundle_unverified;
  } else if (!observation.capability_observed ||
             observation.capability[0] == 0) {
    report.failure_stage = StoreSupportStage::loader;
    report.unsupported_reason = StoreUnsupportedReason::loader_not_seen;
  } else if (observation.capability[0] == 5) {
    report.failure_stage = StoreSupportStage::module;
    report.unsupported_reason =
        StoreUnsupportedReason::capability_scan_failed;
    report.failure_status = support_numeric(observation.capability[15], 65535);
  } else if (observation.capability[0] == 4) {
    report.failure_stage = StoreSupportStage::module;
    report.unsupported_reason = StoreUnsupportedReason::loader_ambiguous;
  } else if (observation.capability[0] == 1 &&
             observation.capability[8] == 0) {
    report.failure_stage = StoreSupportStage::delivery;
    report.unsupported_reason =
        StoreUnsupportedReason::delivery_method_missing;
  } else if (observation.capability[0] == 2 &&
             observation.module_shape_ok != 0 &&
             observation.native_phase != 3) {
    report.failure_stage = StoreSupportStage::overlay;
    report.unsupported_reason = StoreUnsupportedReason::overlay_not_applied;
  } else {
    report.failure_stage = StoreSupportStage::bundle;
    report.unsupported_reason =
        StoreUnsupportedReason::active_bundle_unverified;
  }
  return report;
}

// A successful native delivery is established by native_store_ready before
// calling this helper. Clear the inferred failure fields while retaining the
// bounded module and relationship observations in the same report.
inline void mark_store_bundle_ready(StoreBundleSupportReport &report) {
  report.status = StoreReportStatus::ready;
  report.observation_reason = StoreObservationReason::none;
  report.failure_stage = StoreSupportStage::unknown;
  report.unsupported_reason = StoreUnsupportedReason::unknown;
  report.failure_status = -1;
}

} // namespace homebrew_tab
