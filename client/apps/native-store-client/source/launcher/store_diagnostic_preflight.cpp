#include "store_diagnostic_preflight.hpp"

#include <cerrno>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

namespace homebrew_tab {
namespace {

constexpr const char *kDirectory = "/data/KfcStoreFirmwareDiagnostic";
constexpr const char *kReport =
    "/data/KfcStoreFirmwareDiagnostic/launcher-preflight.txt";

const char *status_name(StoreDiagnosticPreflightStatus status) {
  switch (status) {
    case StoreDiagnosticPreflightStatus::started: return "started";
    case StoreDiagnosticPreflightStatus::firmware_unavailable:
      return "firmware_unavailable";
    case StoreDiagnosticPreflightStatus::profile_refused:
      return "profile_refused";
    case StoreDiagnosticPreflightStatus::profile_accepted:
      return "profile_accepted";
    case StoreDiagnosticPreflightStatus::shell_ready: return "shell_ready";
  }
  return "firmware_unavailable";
}

bool write_all(int fd, const char *data, std::size_t size) {
  std::size_t offset = 0;
  while (offset < size) {
    const ssize_t count = write(fd, data + offset, size - offset);
    if (count < 0 && errno == EINTR) continue;
    if (count <= 0) return false;
    offset += static_cast<std::size_t>(count);
  }
  return true;
}

bool safe_target() {
  struct stat st{};
  if (lstat(kReport, &st) == 0)
    return S_ISREG(st.st_mode) && (st.st_uid == 0 || st.st_uid == geteuid());
  return errno == ENOENT;
}

} // namespace

std::uint64_t new_store_diagnostic_run_id() {
  struct timespec now{};
  if (clock_gettime(CLOCK_MONOTONIC, &now) != 0 || now.tv_sec < 0 ||
      now.tv_nsec < 0) return static_cast<std::uint64_t>(getpid());
  const auto ticks = static_cast<std::uint64_t>(now.tv_sec) * 1000000000ULL +
      static_cast<std::uint64_t>(now.tv_nsec);
  return ticks ^ (static_cast<std::uint64_t>(getpid()) << 32);
}

bool format_store_diagnostic_preflight(
    const StoreDiagnosticPreflight &report, char *out, std::size_t capacity,
    std::size_t &written) {
  written = 0;
  if (!out || capacity == 0 || report.run_id == 0 || report.launcher_pid <= 0)
    return false;
  const int count = std::snprintf(out, capacity,
      "report_version=1\nscope=launcher_preflight\n"
      "launcher_run_id=%llu\nlauncher_pid=%d\nstatus=%s\n"
      "live_firmware_raw=%u\nsdk_firmware_raw=%u\n"
      "kernel_data_present=%u\nkernel_allproc_present=%u\n"
      "shellui_pid=%d\nshellui_generation=%llu\n",
      static_cast<unsigned long long>(report.run_id), report.launcher_pid,
      status_name(report.status), report.live_firmware_raw,
      report.sdk_firmware_raw, report.kernel_data_present ? 1u : 0u,
      report.kernel_allproc_present ? 1u : 0u, report.shellui_pid,
      static_cast<unsigned long long>(report.shellui_generation));
  if (count <= 0 || static_cast<std::size_t>(count) >= capacity) return false;
  written = static_cast<std::size_t>(count);
  return true;
}

bool write_store_diagnostic_preflight(const StoreDiagnosticPreflight &report) {
  struct stat parent{};
  if (lstat("/data", &parent) != 0 || !S_ISDIR(parent.st_mode) ||
      S_ISLNK(parent.st_mode)) return false;
  if (mkdir(kDirectory, 0755) != 0 && errno != EEXIST) return false;
  struct stat dir_st{};
  if (lstat(kDirectory, &dir_st) != 0 || !S_ISDIR(dir_st.st_mode) ||
      S_ISLNK(dir_st.st_mode) ||
      (dir_st.st_uid != 0 && dir_st.st_uid != geteuid())) return false;
  const int directory = open(kDirectory, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
  if (directory < 0) return false;
  char body[512]{};
  std::size_t length = 0;
  if (!format_store_diagnostic_preflight(report, body, sizeof(body), length) ||
      !safe_target()) { close(directory); return false; }
  char temporary[] =
      "/data/KfcStoreFirmwareDiagnostic/launcher-preflight.txt.XXXXXX";
  const int fd = mkstemp(temporary);
  if (fd < 0) { close(directory); return false; }
  const bool complete = write_all(fd, body, length) && fsync(fd) == 0;
  const bool closed = close(fd) == 0;
  if (!complete || !closed || !safe_target() ||
      rename(temporary, kReport) != 0) {
    (void)unlink(temporary);
    close(directory);
    return false;
  }
  const bool synced = fsync(directory) == 0;
  close(directory);
  return synced;
}

} // namespace homebrew_tab
