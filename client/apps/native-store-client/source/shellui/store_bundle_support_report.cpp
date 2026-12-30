#include "store_bundle_support_report.hpp"

#include <atomic>
#include <cstddef>
#include <cstdint>
#include <string>

#if defined(_WIN32)
#include <windows.h>
#else
#include <cerrno>
#include <fcntl.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <unistd.h>
#endif

namespace homebrew_tab {
namespace {

constexpr std::size_t kMaximumReportBytes = 2048;
std::atomic<unsigned> next_temporary_suffix{0};

const char *stage_name(StoreSupportStage stage) {
  switch (stage) {
    case StoreSupportStage::preflight: return "preflight";
    case StoreSupportStage::bundle: return "bundle";
    case StoreSupportStage::loader: return "loader";
    case StoreSupportStage::module: return "module";
    case StoreSupportStage::delivery: return "delivery";
    case StoreSupportStage::experience: return "experience";
    case StoreSupportStage::overlay: return "overlay";
    case StoreSupportStage::action: return "action";
    case StoreSupportStage::unknown: return "unknown";
  }
  return "unknown";
}

const char *reason_name(StoreUnsupportedReason reason) {
  switch (reason) {
    case StoreUnsupportedReason::firmware_unrecognized:
      return "firmware_unrecognized";
    case StoreUnsupportedReason::diagnostic_only:
      return "diagnostic_only";
    case StoreUnsupportedReason::active_bundle_unverified:
      return "active_bundle_unverified";
    case StoreUnsupportedReason::loader_not_seen:
      return "loader_not_seen";
    case StoreUnsupportedReason::loader_ambiguous:
      return "loader_ambiguous";
    case StoreUnsupportedReason::delivery_method_missing:
      return "delivery_method_missing";
    case StoreUnsupportedReason::delivery_method_ambiguous:
      return "delivery_method_ambiguous";
    case StoreUnsupportedReason::experience_shape_changed:
      return "experience_shape_changed";
    case StoreUnsupportedReason::overlay_not_applied:
      return "overlay_not_applied";
    case StoreUnsupportedReason::action_path_unverified:
      return "action_path_unverified";
    case StoreUnsupportedReason::store_sign_in_gate:
      return "store_sign_in_gate";
    case StoreUnsupportedReason::capability_scan_failed:
      return "capability_scan_failed";
    case StoreUnsupportedReason::unknown: return "unknown";
  }
  return "unknown";
}

const char *observation_reason_name(StoreObservationReason reason) {
  switch (reason) {
    case StoreObservationReason::awaiting_store_prelude:
      return "awaiting_store_prelude";
    case StoreObservationReason::no_store_prelude:
      return "no_store_prelude";
    case StoreObservationReason::none:
      return "none";
  }
  return "none";
}

const char *active_capture_status_name(StoreActiveCaptureStatus status) {
  switch (status) {
    case StoreActiveCaptureStatus::not_observed:
      return "not_observed";
    case StoreActiveCaptureStatus::unavailable_ijsbundle:
      return "unavailable_ijsbundle";
    case StoreActiveCaptureStatus::unavailable_byte_array:
      return "unavailable_byte_array";
    case StoreActiveCaptureStatus::validated_byte_array:
      return "validated_byte_array";
    case StoreActiveCaptureStatus::unknown:
      return "unknown";
  }
  return "unknown";
}

void field(std::string &out, const char *key, const std::string &value) {
  out += key;
  out += '=';
  out += value;
  out += '\n';
}

void field(std::string &out, const char *key, const char *value) {
  field(out, key, std::string(value));
}

std::string version_or_unknown(const std::string &value) {
  if (value.empty() || value.size() > 40) return "unknown";
  for (unsigned char ch : value) {
    if (!((ch >= '0' && ch <= '9') ||
          (ch >= 'A' && ch <= 'Z') ||
          (ch >= 'a' && ch <= 'z') || ch == '.' || ch == '+' ||
          ch == '-' || ch == '_')) return "unknown";
  }
  return value;
}

std::string digest_or_unknown(const std::string &value) {
  if (value.size() != 64) return "unknown";
  std::string normalized;
  normalized.reserve(64);
  for (unsigned char ch : value) {
    if (ch >= '0' && ch <= '9') normalized.push_back(char(ch));
    else if (ch >= 'a' && ch <= 'f') normalized.push_back(char(ch));
    else if (ch >= 'A' && ch <= 'F')
      normalized.push_back(char(ch - 'A' + 'a'));
    else return "unknown";
  }
  return normalized;
}

void number_field(std::string &out, const char *key, int value, int maximum) {
  field(out, key, value >= 0 && value <= maximum ?
      std::to_string(value) : "unknown");
}

#if defined(_WIN32)
std::string child_path(const char *directory, const std::string &name) {
  std::string path(directory);
  if (!path.empty() && path.back() != '/' && path.back() != '\\')
    path.push_back('/');
  path += name;
  return path;
}

bool write_atomic(const char *directory, const std::string &body) {
  if (!CreateDirectoryA(directory, nullptr) &&
      GetLastError() != ERROR_ALREADY_EXISTS) return false;
  const DWORD attributes = GetFileAttributesA(directory);
  if (attributes == INVALID_FILE_ATTRIBUTES ||
      !(attributes & FILE_ATTRIBUTE_DIRECTORY) ||
      (attributes & FILE_ATTRIBUTE_REPARSE_POINT)) return false;

  const std::string final_path = child_path(directory, "support.txt");
  for (unsigned attempt = 0; attempt < 8; ++attempt) {
    const std::string temporary_name = "support.txt.tmp." +
        std::to_string(GetCurrentProcessId()) + "." +
        std::to_string(next_temporary_suffix.fetch_add(1));
    const std::string temporary_path = child_path(directory, temporary_name);
    HANDLE file = CreateFileA(temporary_path.c_str(), GENERIC_WRITE, 0,
        nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) {
      if (GetLastError() == ERROR_FILE_EXISTS ||
          GetLastError() == ERROR_ALREADY_EXISTS) continue;
      return false;
    }
    DWORD written = 0;
    const bool complete = WriteFile(file, body.data(),
        static_cast<DWORD>(body.size()), &written, nullptr) &&
        written == body.size() && FlushFileBuffers(file);
    const bool closed = CloseHandle(file) != 0;
    if (!complete || !closed ||
        !MoveFileExA(temporary_path.c_str(), final_path.c_str(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
      (void)DeleteFileA(temporary_path.c_str());
      return false;
    }
    return true;
  }
  return false;
}
#else
bool write_all(int fd, const std::string &body) {
  std::size_t offset = 0;
  while (offset < body.size()) {
    const ssize_t count = write(fd, body.data() + offset,
                                body.size() - offset);
    if (count < 0 && errno == EINTR) continue;
    if (count <= 0) return false;
    offset += static_cast<std::size_t>(count);
  }
  return true;
}

bool write_atomic(const char *directory, const std::string &body) {
  if (mkdir(directory, 0755) != 0 && errno != EEXIST) return false;
  // ShellUI has faulted in a file-close path on 10.20. Keep this report
  // replacement atomic without opening or syncing the directory itself.
  struct stat directory_stat{};
  if (lstat(directory, &directory_stat) != 0 ||
      !S_ISDIR(directory_stat.st_mode)) return false;
  const std::string final_path = std::string(directory) + "/support.txt";
  for (unsigned attempt = 0; attempt < 8; ++attempt) {
    const std::string temporary_path = std::string(directory) +
        "/support.txt.tmp." +
        std::to_string(getpid()) + "." +
        std::to_string(next_temporary_suffix.fetch_add(1));
    const int fd = open(temporary_path.c_str(),
        O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0644);
    if (fd < 0) {
      if (errno == EEXIST) continue;
      return false;
    }
    const bool complete = write_all(fd, body) && fsync(fd) == 0;
    const bool closed = close(fd) == 0;
    if (!complete || !closed ||
        rename(temporary_path.c_str(), final_path.c_str()) != 0) {
      (void)unlink(temporary_path.c_str());
      return false;
    }
    return true;
  }
  return false;
}
#endif

} // namespace

bool format_store_bundle_support_report(
    const StoreBundleSupportReport &report, std::string &out) {
  std::string body;
  body.reserve(1024);
  field(body, "report_version", "1");
  const bool store_not_observed = report.observation_reason ==
          StoreObservationReason::awaiting_store_prelude ||
      report.observation_reason == StoreObservationReason::no_store_prelude;
  const bool ready = report.status == StoreReportStatus::ready;
  if (ready && (store_not_observed ||
                report.unsupported_reason != StoreUnsupportedReason::unknown ||
                report.failure_stage != StoreSupportStage::unknown ||
                report.failure_status != -1))
    return false;
  field(body, "status", ready ? "ready" :
        store_not_observed ? "not_observed" : "unsupported");
  field(body, "observation_reason",
        observation_reason_name(report.observation_reason));
  field(body, "unsupported_reason", store_not_observed ? "unknown" :
        reason_name(report.unsupported_reason));
  field(body, "failure_stage", stage_name(report.failure_stage));
  number_field(body, "failure_status", report.failure_status, 65535);
  number_field(body, "shellui_pid", report.shellui_pid, 65535);
  field(body, "shellui_generation", report.shellui_generation ?
      std::to_string(report.shellui_generation) : "unknown");
  number_field(body, "runscript_total", report.runscript_total, 65535);
  number_field(body, "runscript_exact_store", report.runscript_exact_store, 65535);
  number_field(body, "runscript_title_variant", report.runscript_title_variant, 65535);
  number_field(body, "runscript_other", report.runscript_other, 65535);
  number_field(body, "runscript_invalid", report.runscript_invalid, 65535);
  field(body, "firmware_version", version_or_unknown(report.firmware_version));
  field(body, "system_manifest_version",
        version_or_unknown(report.system_manifest_version));
  field(body, "ota_manifest_version",
        version_or_unknown(report.ota_manifest_version));
  field(body, "active_hbc_sha256", digest_or_unknown(report.active_hbc_sha256));
  field(body, "active_capture_status",
        active_capture_status_name(report.active_capture_status));
  field(body, "installed_system_hbc_sha256",
        digest_or_unknown(report.installed_system_hbc_sha256));
  field(body, "installed_ota_hbc_sha256",
        digest_or_unknown(report.installed_ota_hbc_sha256));

  number_field(body, "loader_entry_id", report.loader_entry_id, 8191);
  number_field(body, "loader_state", report.loader_state, 5);
  number_field(body, "loader_module_count", report.loader_module_count, 16384);
  number_field(body, "cached_module_count", report.cached_module_count, 16384);
  number_field(body, "owner_candidate_count", report.owner_candidate_count, 8192);
  number_field(body, "owner_candidate_module", report.owner_candidate_module, 8191);
  number_field(body, "client_candidate_count", report.client_candidate_count, 8192);
  number_field(body, "client_candidate_module", report.client_candidate_module, 8191);
  number_field(body, "legacy_candidate_count", report.legacy_candidate_count, 8192);
  number_field(body, "legacy_candidate_module", report.legacy_candidate_module, 8191);
  number_field(body, "delivery_candidate_count", report.delivery_candidate_count, 8192);
  number_field(body, "delivery_candidate_module", report.delivery_candidate_module, 8191);
  number_field(body, "facade_candidate_count", report.facade_candidate_count, 8192);
  number_field(body, "facade_candidate_module", report.facade_candidate_module, 8191);
  number_field(body, "capability_flags", report.capability_flags, 65535);
  number_field(body, "capability_scans", report.capability_scans, 65535);
  number_field(body, "capability_errors", report.capability_errors, 65535);
  number_field(body, "console_bridge_available", report.console_bridge_available, 1);
  number_field(body, "discovery_state", report.discovery_state, 5);
  number_field(body, "factory_candidate_count", report.factory_candidate_count, 4096);
  number_field(body, "profile_factory_candidate_count", report.profile_factory_candidate_count, 4096);
  number_field(body, "experience_factory_candidate_count", report.experience_factory_candidate_count, 4096);
  number_field(body, "profile_factory_module", report.profile_factory_module, 8191);
  number_field(body, "experience_factory_module", report.experience_factory_module, 8191);
  number_field(body, "factory_evidence", report.factory_evidence, 2);
  number_field(body, "relationship_flags", report.relationship_flags, 63);
  number_field(body, "client_relation_match_count",
               report.client_relation_match_count, 4096);
  number_field(body, "client_relation_module",
               report.client_relation_module, 8191);
  number_field(body, "delivery_relation_match_count",
               report.delivery_relation_match_count, 4096);
  number_field(body, "delivery_relation_module",
               report.delivery_relation_module, 8191);

  number_field(body, "profile_status", report.profile_status, 65535);
  number_field(body, "experience_calls", report.experience_calls, 65535);
  number_field(body, "experience_resolved", report.experience_resolved, 65535);
  number_field(body, "experience_rejected", report.experience_rejected, 65535);
  number_field(body, "overlay_applied", report.overlay_applied, 65535);
  if (body.size() > kMaximumReportBytes) return false;
  out.swap(body);
  return true;
}

bool write_store_bundle_support_report(
    const StoreBundleSupportReport &report, const char *directory) {
  if (!directory || !directory[0]) return false;
  std::size_t length = 0;
  while (length <= 512 && directory[length]) ++length;
  if (length == 0 || length > 512) return false;
  std::string body;
  if (!format_store_bundle_support_report(report, body)) return false;
  return write_atomic(directory, body);
}

} // namespace homebrew_tab
