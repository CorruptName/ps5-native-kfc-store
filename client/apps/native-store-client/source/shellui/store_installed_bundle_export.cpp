#include "store_installed_bundle_export.hpp"

#include "../../../kfc-shop/native/self-updater/self_update_sha256.h"

#include <atomic>
#include <cerrno>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <string>

#include <fcntl.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <unistd.h>

namespace homebrew_tab {
namespace {

constexpr const char *kSystemBundle =
    "/system_ex/rnps/apps/NPXS40047/application.ps.bundle";
constexpr const char *kOtaBundle =
    "/mnt/rnps/apps/NPXS40047/application.ps.bundle";
#if defined(HBT_STORE_DIAGNOSTIC_ONLY) && HBT_STORE_DIAGNOSTIC_ONLY
constexpr const char *kOutputDirectory =
    "/user/data/KfcStoreFirmwareDiagnostic";
#else
constexpr const char *kOutputDirectory = "/user/data/KfcStoreProbe";
#endif
constexpr const char *kReportName = "installed-store-bundles.txt";
constexpr std::uint64_t kMaximumBundleBytes = 32ull * 1024ull * 1024ull;
constexpr std::size_t kMaximumReportBytes = 2048;
std::atomic<unsigned> next_temporary_suffix{0};

enum class CopyStatus { copied, missing, unsafe, too_large, read_error,
                        write_error };

const char *status_name(CopyStatus status) {
  switch (status) {
    case CopyStatus::copied: return "copied";
    case CopyStatus::missing: return "missing";
    case CopyStatus::unsafe: return "unsafe";
    case CopyStatus::too_large: return "too_large";
    case CopyStatus::read_error: return "read_error";
    case CopyStatus::write_error: return "write_error";
  }
  return "write_error";
}

// Inspect each fixed path component, then open the final directory with the
// same flags used by the support writer on PS5. No parent is created or
// followed through a symlink; only the last output directory may be created.
int open_absolute_directory(const char *path, bool create_last) {
  if (!path || path[0] != '/') return -1;
  const std::size_t length = std::strlen(path);
  if (length < 2 || length > 512 || path[length - 1] == '/') return -1;
  const std::string absolute(path);
  std::string prefix;
  std::size_t offset = 1;
  while (offset < length) {
    const std::size_t end = absolute.find('/', offset);
    const std::size_t limit = end == std::string::npos ? length : end;
    const std::string component(path + offset, limit - offset);
    if (component.empty() || component == "." || component == "..") {
      errno = EINVAL;
      return -1;
    }
    prefix.push_back('/');
    prefix += component;
    const bool last = limit == length;
    if (last && create_last && mkdir(prefix.c_str(), 0755) != 0 &&
        errno != EEXIST)
      return -1;
    struct stat st{};
    if (lstat(prefix.c_str(), &st) != 0) return -1;
    if (S_ISLNK(st.st_mode) || !S_ISDIR(st.st_mode)) {
      errno = S_ISLNK(st.st_mode) ? ELOOP : ENOTDIR;
      return -1;
    }
    offset = limit + 1;
  }
  return open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
}

CopyStatus open_source(const char *path, int &fd, std::uint64_t &size,
                       struct stat &before) {
  fd = -1;
  if (!path || path[0] != '/') return CopyStatus::unsafe;
  const std::string source(path);
  const std::size_t slash = source.rfind('/');
  if (slash == std::string::npos || slash == 0 || slash + 1 == source.size())
    return CopyStatus::unsafe;
  const std::string parent = source.substr(0, slash);
  const std::string name = source.substr(slash + 1);
  if (name == "." || name == "..") return CopyStatus::unsafe;
  const int parent_fd = open_absolute_directory(parent.c_str(), false);
  if (parent_fd < 0) return errno == ENOENT ? CopyStatus::missing
                                            : CopyStatus::unsafe;
  fd = openat(parent_fd, name.c_str(), O_RDONLY | O_NOFOLLOW);
  const int open_error = errno;
  close(parent_fd);
  if (fd < 0) return open_error == ENOENT ? CopyStatus::missing
                                          : CopyStatus::unsafe;
  if (fstat(fd, &before) != 0 || !S_ISREG(before.st_mode) ||
      before.st_size < 0) {
    close(fd);
    fd = -1;
    return CopyStatus::unsafe;
  }
  size = static_cast<std::uint64_t>(before.st_size);
  if (size == 0 || size > kMaximumBundleBytes) {
    close(fd);
    fd = -1;
    return CopyStatus::too_large;
  }
  return CopyStatus::copied;
}

bool safe_replace_target(int directory, const char *name) {
  struct stat st{};
  const int fd = openat(directory, name, O_RDONLY | O_NOFOLLOW);
  if (fd < 0) return errno == ENOENT;
  const bool stat_ok = fstat(fd, &st) == 0;
  const int error = errno;
  const bool safe = stat_ok && S_ISREG(st.st_mode);
  close(fd);
  if (!safe) errno = stat_ok ? EINVAL : error;
  return safe;
}

void remove_stale_regular_target(int directory, const char *name) {
  struct stat st{};
  const int fd = openat(directory, name, O_RDONLY | O_NOFOLLOW);
  if (fd < 0) return;
  const bool regular = fstat(fd, &st) == 0 && S_ISREG(st.st_mode);
  close(fd);
  if (regular) (void)unlinkat(directory, name, 0);
}

int temporary_file(int directory, const char *prefix, std::string &name) {
  for (unsigned attempt = 0; attempt < 8; ++attempt) {
    name = std::string(prefix) + ".tmp." + std::to_string(getpid()) + "." +
        std::to_string(next_temporary_suffix.fetch_add(1));
    const int fd = openat(directory, name.c_str(),
        O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0644);
    if (fd >= 0) return fd;
    if (errno != EEXIST) return -1;
  }
  return -1;
}

bool write_all(int fd, const void *data, std::size_t size) {
  const auto *bytes = static_cast<const unsigned char *>(data);
  std::size_t offset = 0;
  while (offset < size) {
    const ssize_t count = write(fd, bytes + offset, size - offset);
    if (count < 0 && errno == EINTR) continue;
    if (count <= 0) return false;
    offset += static_cast<std::size_t>(count);
  }
  return true;
}

bool publish_file(int directory, int file, const std::string &temporary,
                  const char *name) {
  const bool synced_file = fsync(file) == 0;
  const bool closed = close(file) == 0;
  if (!synced_file || !closed || !safe_replace_target(directory, name) ||
      renameat(directory, temporary.c_str(), directory, name) != 0) {
    (void)unlinkat(directory, temporary.c_str(), 0);
    return false;
  }
  return fsync(directory) == 0;
}

struct CopiedFile {
  CopyStatus status = CopyStatus::missing;
  std::uint64_t bytes = 0;
  std::string sha256;
};

CopiedFile copy_source(int directory, const char *source, const char *target) {
  CopiedFile result{};
  int source_fd = -1;
  struct stat before{};
  result.status = open_source(source, source_fd, result.bytes, before);
  if (result.status != CopyStatus::copied) {
    if (result.status != CopyStatus::too_large) result.bytes = 0;
    remove_stale_regular_target(directory, target);
    return result;
  }
  if (!safe_replace_target(directory, target)) {
    close(source_fd);
    result.status = CopyStatus::unsafe;
    result.bytes = 0;
    return result;
  }
  std::string temporary;
  const int output_fd = temporary_file(directory, target, temporary);
  if (output_fd < 0) {
    close(source_fd);
    result.status = CopyStatus::write_error;
    result.bytes = 0;
    remove_stale_regular_target(directory, target);
    return result;
  }
  self_update_sha256 hash{};
  self_update_sha256_start(&hash);
  unsigned char buffer[16384];
  std::uint64_t remaining = result.bytes;
  bool read_ok = true;
  bool write_ok = true;
  while (remaining > 0) {
    const std::size_t requested = remaining < sizeof(buffer)
        ? static_cast<std::size_t>(remaining) : sizeof(buffer);
    const ssize_t count = read(source_fd, buffer, requested);
    if (count < 0 && errno == EINTR) continue;
    if (count <= 0) {
      read_ok = false;
      break;
    }
    self_update_sha256_add(&hash, buffer, static_cast<std::size_t>(count));
    if (!write_all(output_fd, buffer, static_cast<std::size_t>(count))) {
      write_ok = false;
      break;
    }
    remaining -= static_cast<std::uint64_t>(count);
  }
  struct stat after{};
  if (read_ok && (fstat(source_fd, &after) != 0 ||
      !S_ISREG(after.st_mode) || before.st_dev != after.st_dev ||
      before.st_ino != after.st_ino || before.st_size != after.st_size ||
      before.st_mtime != after.st_mtime || before.st_ctime != after.st_ctime))
    read_ok = false;
  close(source_fd);
  if (!read_ok || !write_ok) {
    close(output_fd);
    (void)unlinkat(directory, temporary.c_str(), 0);
    remove_stale_regular_target(directory, target);
    result.status = read_ok ? CopyStatus::write_error : CopyStatus::read_error;
    result.bytes = 0;
    return result;
  }
  if (!publish_file(directory, output_fd, temporary, target)) {
    remove_stale_regular_target(directory, target);
    result.status = CopyStatus::write_error;
    result.bytes = 0;
    return result;
  }
  unsigned char digest[32];
  char hex[65];
  self_update_sha256_finish(&hash, digest);
  self_update_sha256_hex(digest, hex);
  result.sha256 = hex;
  return result;
}

void append_candidate(std::string &report, const char *label,
                      const char *source, const char *target,
                      const CopiedFile &copied) {
  report += label;
  report += "_status=";
  report += status_name(copied.status);
  report += '\n';
  report += label;
  report += "_installed_source=";
  report += source;
  report += '\n';
  report += label;
  report += "_export_file=";
  report += copied.status == CopyStatus::copied ? target : "none";
  report += '\n';
  report += label;
  report += "_bytes=";
  report += std::to_string(copied.bytes);
  report += '\n';
  report += label;
  report += "_installed_file_sha256=";
  report += copied.sha256.empty() ? "unknown" : copied.sha256;
  report += '\n';
}

bool write_report(int directory, const std::string &report) {
  if (report.size() > kMaximumReportBytes) {
    errno = EOVERFLOW;
    return false;
  }
  if (!safe_replace_target(directory, kReportName)) return false;
  std::string temporary;
  const int fd = temporary_file(directory, kReportName, temporary);
  if (fd < 0) return false;
  if (!write_all(fd, report.data(), report.size())) {
    close(fd);
    (void)unlinkat(directory, temporary.c_str(), 0);
    return false;
  }
  return publish_file(directory, fd, temporary, kReportName);
}

StoreInstalledBundleExportSummary export_candidates(const char *system_bundle,
    const char *ota_bundle, const char *directory, int shellui_pid,
    std::uint64_t shellui_generation) {
  StoreInstalledBundleExportSummary summary{};
  const int output = open_absolute_directory(directory, true);
  if (output < 0) {
    summary.failure_errno = errno;
    return summary;
  }
  summary.directory_opened = true;
  constexpr const char *system_name = "installed-system-NPXS40047.bundle";
  constexpr const char *ota_name = "installed-ota-NPXS40047.bundle";
  const CopiedFile system = copy_source(output, system_bundle, system_name);
  const CopiedFile ota = copy_source(output, ota_bundle, ota_name);
  summary.exported_files = unsigned(system.status == CopyStatus::copied) +
                           unsigned(ota.status == CopyStatus::copied);
  std::string report =
      "report_version=1\n";
  report += "pid=" + std::to_string(shellui_pid) + "\n";
  report += "generation=" + std::to_string(shellui_generation) + "\n";
  report +=
      "scope=installed_NPXS40047_bundle_candidates_only\n"
      "active_bundle_identity=unknown\n"
      "active_decrypted_hbc_sha256=unknown\n"
      "note=Installed_file_digests_do_not_identify_the_active_Hermes_bundle\n";
  append_candidate(report, "system", system_bundle, system_name, system);
  append_candidate(report, "ota", ota_bundle, ota_name, ota);
  summary.report_written = write_report(output, report);
  if (!summary.report_written) summary.failure_errno = errno;
  close(output);
  return summary;
}

} // namespace

StoreInstalledBundleExportSummary export_installed_store_bundle_candidates(
    int shellui_pid, std::uint64_t shellui_generation) {
  return export_candidates(kSystemBundle, kOtaBundle, kOutputDirectory,
      shellui_pid, shellui_generation);
}

#if defined(STORE_BUNDLE_EXPORT_HOST_TEST)
StoreInstalledBundleExportSummary export_installed_store_bundle_candidates_for_test(
    const char *system_bundle, const char *ota_bundle,
    const char *output_directory, int shellui_pid,
    std::uint64_t shellui_generation) {
  return export_candidates(system_bundle, ota_bundle, output_directory,
      shellui_pid, shellui_generation);
}
#endif

} // namespace homebrew_tab
