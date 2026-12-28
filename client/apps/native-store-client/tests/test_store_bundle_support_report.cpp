#include "../source/shellui/store_bundle_support_report.hpp"

#include <cassert>
#include <chrono>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <string>

namespace fs = std::filesystem;
using homebrew_tab::StoreBundleSupportReport;
using homebrew_tab::StoreSupportStage;
using homebrew_tab::StoreUnsupportedReason;

static std::string read_file(const fs::path &path) {
  std::ifstream file(path, std::ios::binary);
  assert(file);
  return std::string(std::istreambuf_iterator<char>(file),
                     std::istreambuf_iterator<char>());
}

int main() {
  using homebrew_tab::StoreActiveCaptureStatus;
  using homebrew_tab::classify_store_active_capture;
  assert(classify_store_active_capture(false,
      "ReactNative.Bridge.BundleLoader.IJSBundle", false) ==
      StoreActiveCaptureStatus::not_observed);
  assert(classify_store_active_capture(true,
      "ReactNative.Bridge.BundleLoader.IJSBundle", false) ==
      StoreActiveCaptureStatus::unavailable_ijsbundle);
  assert(classify_store_active_capture(true, "System.Byte[]", false) ==
      StoreActiveCaptureStatus::unavailable_byte_array);
  assert(classify_store_active_capture(true, "System.Byte[]", true) ==
      StoreActiveCaptureStatus::validated_byte_array);
  assert(classify_store_active_capture(true, "unrecognized", false) ==
      StoreActiveCaptureStatus::unknown);

  StoreBundleSupportReport report;
  report.shellui_pid = 58;
  report.shellui_generation = 7722872839166497975ull;
  report.runscript_total = 4;
  report.runscript_exact_store = 1;
  report.runscript_title_variant = 2;
  report.runscript_other = 1;
  report.runscript_invalid = 0;
  report.active_capture_status =
      StoreActiveCaptureStatus::unavailable_ijsbundle;
  report.firmware_version = "10.20";
  report.system_manifest_version = "10.0.0+11385";
  report.ota_manifest_version = "10.4.0+11692";
  report.installed_ota_hbc_sha256 = std::string(64, 'A');
  report.loader_entry_id = 600;
  report.loader_state = 2;
  report.owner_candidate_module = 49;
  report.profile_factory_module = 882;
  report.loader_module_count = 1778;
  report.cached_module_count = 301;
  report.delivery_candidate_count = 1;
  report.delivery_candidate_module = 868;
  report.client_relation_match_count = 1;
  report.client_relation_module = 854;
  report.delivery_relation_match_count = 1;
  report.delivery_relation_module = 367;
  report.capability_flags = 6;
  report.capability_scans = 4;
  report.console_bridge_available = 1;
  report.profile_status = 1;
  report.experience_calls = 1;
  report.experience_rejected = 1;
  report.failure_stage = StoreSupportStage::delivery;
  report.unsupported_reason =
      StoreUnsupportedReason::experience_shape_changed;
  report.failure_status = 5;

  std::string formatted;
  assert(homebrew_tab::format_store_bundle_support_report(report, formatted));
  assert(formatted.size() <= 2048);
  assert(formatted.find("report_version=1\nstatus=unsupported\n") == 0);
  assert(formatted.find("unsupported_reason=experience_shape_changed\n") !=
         std::string::npos);
  assert(formatted.find("firmware_version=10.20\n") != std::string::npos);
  assert(formatted.find("shellui_pid=58\n") != std::string::npos);
  assert(formatted.find("shellui_generation=7722872839166497975\n") !=
         std::string::npos);
  assert(formatted.find("runscript_total=4\n") != std::string::npos);
  assert(formatted.find("runscript_title_variant=2\n") !=
         std::string::npos);
  assert(formatted.find("loader_entry_id=600\n") != std::string::npos);
  assert(formatted.find("loader_state=2\n") != std::string::npos);
  assert(formatted.find("owner_candidate_module=49\n") != std::string::npos);
  assert(formatted.find("profile_factory_module=882\n") != std::string::npos);
  assert(formatted.find("console_bridge_available=1\n") != std::string::npos);
  assert(formatted.find("loader_module_count=1778\n") != std::string::npos);
  assert(formatted.find("delivery_candidate_module=868\n") !=
         std::string::npos);
  assert(formatted.find("client_relation_match_count=1\n") !=
         std::string::npos);
  assert(formatted.find("client_relation_module=854\n") !=
         std::string::npos);
  assert(formatted.find("delivery_relation_match_count=1\n") !=
         std::string::npos);
  assert(formatted.find("delivery_relation_module=367\n") !=
         std::string::npos);
  assert(formatted.find("active_hbc_sha256=unknown\n") != std::string::npos);
  assert(formatted.find("active_capture_status=unavailable_ijsbundle\n") !=
         std::string::npos);
  assert(formatted.find("installed_ota_hbc_sha256=" +
         std::string(64, 'a') + "\n") != std::string::npos);

  report.firmware_version = "10.20\npassword=secret";
  report.ota_manifest_version = "https://example.invalid/pkg";
  report.active_hbc_sha256 = std::string(63, 'b') + "Z";
  report.loader_entry_id = 99999;
  assert(homebrew_tab::format_store_bundle_support_report(report, formatted));
  assert(formatted.find("password=") == std::string::npos);
  assert(formatted.find("https:") == std::string::npos);
  assert(formatted.find("secret") == std::string::npos);
  assert(formatted.find("firmware_version=unknown\n") != std::string::npos);
  assert(formatted.find("ota_manifest_version=unknown\n") != std::string::npos);
  assert(formatted.find("active_hbc_sha256=unknown\n") != std::string::npos);
  assert(formatted.find("active_capture_status=unavailable_ijsbundle\n") !=
         std::string::npos);
  assert(formatted.find("loader_entry_id=unknown\n") != std::string::npos);

  const fs::path directory = fs::temp_directory_path() /
      ("kfc-support-report-test-" + std::to_string(
        std::chrono::steady_clock::now().time_since_epoch().count()));
  assert(fs::create_directory(directory));
  const fs::path support = directory / "support.txt";
  {
    std::ofstream old(support, std::ios::binary);
    assert(old);
    old << "old report\n";
  }
  const std::string directory_text = directory.string();
  assert(homebrew_tab::write_store_bundle_support_report(
      report, directory_text.c_str()));
  assert(read_file(support) == formatted);
  report.unsupported_reason = StoreUnsupportedReason::loader_not_seen;
  report.failure_stage = StoreSupportStage::loader;
  assert(homebrew_tab::write_store_bundle_support_report(
      report, directory_text.c_str()));
  const std::string replaced = read_file(support);
  assert(replaced.find("unsupported_reason=loader_not_seen\n") !=
         std::string::npos);
  assert(replaced.find("failure_stage=loader\n") != std::string::npos);
  report.unsupported_reason = StoreUnsupportedReason::firmware_unrecognized;
  report.failure_stage = StoreSupportStage::preflight;
  assert(homebrew_tab::format_store_bundle_support_report(report, formatted));
  assert(formatted.find("unsupported_reason=firmware_unrecognized\n") !=
         std::string::npos);
  assert(formatted.find("failure_stage=preflight\n") != std::string::npos);
  report.unsupported_reason = StoreUnsupportedReason::diagnostic_only;
  assert(homebrew_tab::format_store_bundle_support_report(report, formatted));
  assert(formatted.find("unsupported_reason=diagnostic_only\n") !=
         std::string::npos);

  StoreBundleSupportReport no_prelude;
  no_prelude.shellui_pid = 58;
  no_prelude.shellui_generation = 7722872839166497975ull;
  no_prelude.firmware_version = "13.60";
  no_prelude.runscript_total = 0;
  no_prelude.runscript_exact_store = 0;
  no_prelude.runscript_title_variant = 0;
  no_prelude.runscript_other = 0;
  no_prelude.runscript_invalid = 0;
  no_prelude.active_capture_status =
      StoreActiveCaptureStatus::not_observed;
  no_prelude.observation_reason =
      homebrew_tab::StoreObservationReason::awaiting_store_prelude;
  assert(homebrew_tab::format_store_bundle_support_report(
      no_prelude, formatted));
  assert(formatted.find("report_version=1\nstatus=not_observed\n"
                        "observation_reason=awaiting_store_prelude\n") == 0);
  assert(formatted.find("shellui_generation=7722872839166497975\n") !=
         std::string::npos);
  assert(formatted.find("runscript_total=0\n") != std::string::npos);
  assert(formatted.find("active_capture_status=not_observed\n") !=
         std::string::npos);
  assert(homebrew_tab::write_store_bundle_support_report(
      no_prelude, directory_text.c_str()));
  assert(read_file(support) == formatted);
  StoreBundleSupportReport captured;
  captured.active_hbc_sha256 = std::string(64, 'c');
  captured.active_capture_status =
      StoreActiveCaptureStatus::validated_byte_array;
  assert(homebrew_tab::format_store_bundle_support_report(captured,
                                                          formatted));
  assert(formatted.find("active_hbc_sha256=" + std::string(64, 'c') + "\n")
         != std::string::npos);
  assert(formatted.find("active_capture_status=validated_byte_array\n") !=
         std::string::npos);
  no_prelude.observation_reason =
      homebrew_tab::StoreObservationReason::no_store_prelude;
  assert(homebrew_tab::format_store_bundle_support_report(
      no_prelude, formatted));
  assert(formatted.find("report_version=1\nstatus=not_observed\n"
                        "observation_reason=no_store_prelude\n") == 0);
  assert(formatted.find("unsupported_reason=unknown\n") !=
         std::string::npos);
  assert(formatted.find("active_hbc_sha256=unknown\n") !=
         std::string::npos);
  assert(formatted.find("loader_entry_id=unknown\n") !=
         std::string::npos);
  assert(homebrew_tab::write_store_bundle_support_report(
      no_prelude, directory_text.c_str()));
  assert(read_file(support) == formatted);
  StoreBundleSupportReport ready;
  ready.status = homebrew_tab::StoreReportStatus::ready;
  ready.shellui_generation = no_prelude.shellui_generation;
  ready.firmware_version = "10.20";
  ready.loader_state = 2;
  ready.client_relation_match_count = 1;
  ready.client_relation_module = 854;
  ready.delivery_relation_match_count = 1;
  ready.delivery_relation_module = 367;
  assert(homebrew_tab::format_store_bundle_support_report(ready, formatted));
  assert(formatted.find("report_version=1\nstatus=ready\n"
                        "observation_reason=none\n") == 0);
  assert(formatted.find("client_relation_match_count=1\n") !=
         std::string::npos);
  assert(homebrew_tab::write_store_bundle_support_report(
      ready, directory_text.c_str()));
  assert(read_file(support) == formatted);
  ready.unsupported_reason = StoreUnsupportedReason::loader_ambiguous;
  assert(!homebrew_tab::format_store_bundle_support_report(ready, formatted));
  ready.unsupported_reason = StoreUnsupportedReason::unknown;
  ready.observation_reason =
      homebrew_tab::StoreObservationReason::no_store_prelude;
  assert(!homebrew_tab::format_store_bundle_support_report(ready, formatted));
  assert(homebrew_tab::write_store_bundle_support_report(
      report, directory_text.c_str()));
  assert(read_file(support).find("status=unsupported\n") !=
         std::string::npos);
  for (const auto &entry : fs::directory_iterator(directory))
    assert(entry.path().filename() == "support.txt");

  assert(fs::remove(support));
  assert(fs::remove(directory));
}
