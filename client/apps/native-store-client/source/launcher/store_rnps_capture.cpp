#include "store_rnps_capture.hpp"

extern "C" {
#include "../../../kfc-shop/native/self-updater/self_update_sha256.h"
}

#include <cerrno>
#include <climits>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <sys/ioctl.h>
#include <sys/stat.h>
#include <unistd.h>

namespace homebrew_tab {
namespace {

constexpr const char *kOutputDir = "/data/KfcStoreFirmwareDiagnostic";
constexpr const char *kSystemBundle =
    "/system_ex/rnps/apps/NPXS40047/application.ps.bundle";
constexpr const char *kOtaBundle =
    "/mnt/rnps/apps/NPXS40047/application.ps.bundle";
constexpr std::uint64_t kMaxBundleBytes = 32ull * 1024ull * 1024ull;
constexpr unsigned long kDecryptIoctl = 0xC0105203UL;
constexpr unsigned char kHermesMagic[8] =
    {0xc6, 0x1f, 0xbc, 0x03, 0xc1, 0x03, 0x19, 0x1f};
constexpr unsigned char kRamMagic[4] = {0xe5, 0xd1, 0x0b, 0xfb};

struct RnpsDecryptArgs {
  void *buffer;
  std::int32_t size;
  std::int32_t error;
};

enum class CaptureStatus {
  copied,
  missing,
  open_error,
  size_error,
  read_error,
  device_error,
  decrypt_error,
  payload_error,
  write_error,
};

struct CaptureFile {
  CaptureStatus status = CaptureStatus::missing;
  const char *name = "none";
  std::size_t bytes = 0;
  char sha256[65] = "unknown";
};

const char *status_name(CaptureStatus status) {
  switch (status) {
    case CaptureStatus::copied: return "copied";
    case CaptureStatus::missing: return "missing";
    case CaptureStatus::open_error: return "open_error";
    case CaptureStatus::size_error: return "size_error";
    case CaptureStatus::read_error: return "read_error";
    case CaptureStatus::device_error: return "device_error";
    case CaptureStatus::decrypt_error: return "decrypt_error";
    case CaptureStatus::payload_error: return "payload_error";
    case CaptureStatus::write_error: return "write_error";
  }
  return "write_error";
}

std::uint32_t read_u32le(const unsigned char *p) {
  return std::uint32_t(p[0]) | (std::uint32_t(p[1]) << 8) |
      (std::uint32_t(p[2]) << 16) | (std::uint32_t(p[3]) << 24);
}

bool write_all(int fd, const void *data, std::size_t size) {
  const auto *bytes = static_cast<const unsigned char *>(data);
  std::size_t done = 0;
  while (done < size) {
    const ssize_t count = write(fd, bytes + done, size - done);
    if (count < 0 && errno == EINTR) continue;
    if (count <= 0) return false;
    done += static_cast<std::size_t>(count);
  }
  return true;
}

bool fixed_output_path(const char *name, char (&path)[192]) {
  if (!name || !*name) return false;
  std::size_t length = 0;
  for (const char *p = name; *p; ++p) {
    const char c = *p;
    if (++length > 95 || !((c >= 'a' && c <= 'z') ||
        (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') ||
        c == '.' || c == '-' || c == '_')) return false;
  }
  if (std::strstr(name, "..")) return false;
  const int used = std::snprintf(path, sizeof(path), "%s/%s", kOutputDir,
      name);
  return used > 0 && used < static_cast<int>(sizeof(path));
}

bool safe_regular_target(const char *name) {
  char path[192]{};
  if (!fixed_output_path(name, path)) { errno = EINVAL; return false; }
  struct stat st{};
  if (lstat(path, &st) != 0) return errno == ENOENT;
  const bool safe = S_ISREG(st.st_mode) &&
      (st.st_uid == 0 || st.st_uid == geteuid());
  if (!safe) errno = EINVAL;
  return safe;
}

bool remove_old(const char *name) {
  char path[192]{};
  if (!fixed_output_path(name, path)) { errno = EINVAL; return false; }
  struct stat st{};
  if (lstat(path, &st) != 0) return errno == ENOENT;
  if (!S_ISREG(st.st_mode) ||
      (st.st_uid != 0 && st.st_uid != geteuid())) {
    errno = EINVAL;
    return false;
  }
  return unlink(path) == 0;
}

bool atomic_write(int directory, const char *name,
                  const void *data, std::size_t size) {
  char target[192]{};
  if (!fixed_output_path(name, target) || !safe_regular_target(name))
    return false;
  char temporary[220]{};
  const int used = std::snprintf(temporary, sizeof(temporary),
      "%s.tmp.XXXXXX", target);
  if (used <= 0 || used >= static_cast<int>(sizeof(temporary))) {
    errno = EINVAL;
    return false;
  }
  const int fd = mkstemp(temporary);
  if (fd < 0) return false;
  const bool complete = write_all(fd, data, size) && fsync(fd) == 0;
  const bool closed = close(fd) == 0;
  if (!complete || !closed || !safe_regular_target(name) ||
      rename(temporary, target) != 0) {
    (void)unlink(temporary);
    return false;
  }
  return fsync(directory) == 0;
}

int open_output_directory(StoreRnpsCaptureResult &summary) {
  struct stat parent{};
  const bool parent_ok = lstat("/data", &parent) == 0;
  const int parent_error = errno;
  if (!parent_ok || !S_ISDIR(parent.st_mode) || S_ISLNK(parent.st_mode)) {
    summary.failure_stage = 1;
    summary.failure_errno = parent_ok ? ENOTDIR : parent_error;
    return -1;
  }
  if (mkdir(kOutputDir, 0755) != 0 && errno != EEXIST) {
    summary.failure_stage = 2;
    summary.failure_errno = errno;
    return -1;
  }
  struct stat link{};
  const bool link_ok = lstat(kOutputDir, &link) == 0;
  const int link_error = errno;
  if (!link_ok || !S_ISDIR(link.st_mode) || S_ISLNK(link.st_mode)) {
    summary.failure_stage = 3;
    summary.failure_errno = link_ok ? ENOTDIR : link_error;
    return -1;
  }
  const int directory = open(kOutputDir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
  if (directory < 0) {
    summary.failure_stage = 4;
    summary.failure_errno = errno;
    return -1;
  }
  struct stat st{};
  const bool directory_stat_ok = fstat(directory, &st) == 0;
  const int directory_stat_error = errno;
  if (!directory_stat_ok || !S_ISDIR(st.st_mode) ||
      (st.st_uid != 0 && st.st_uid != geteuid())) {
    summary.failure_stage = 5;
    summary.failure_errno = directory_stat_ok ? EINVAL : directory_stat_error;
    close(directory);
    return -1;
  }
  return directory;
}

const char *candidate_name(bool ota, const char *extension) {
  const bool hbc = std::strcmp(extension, ".hbc") == 0;
  const bool ram = std::strcmp(extension, ".rambundle") == 0;
  if (ota) return hbc ? "NPXS40047-ota.hbc" :
      ram ? "NPXS40047-ota.rambundle" : "NPXS40047-ota.js";
  return hbc ? "NPXS40047-system.hbc" :
      ram ? "NPXS40047-system.rambundle" : "NPXS40047-system.js";
}

CaptureFile capture_one(int directory, bool ota) {
  CaptureFile result{};
  const char *path = ota ? kOtaBundle : kSystemBundle;
  const int source = open(path, O_RDONLY | O_NOFOLLOW);
  if (source < 0) {
    result.status = errno == ENOENT ? CaptureStatus::missing :
        CaptureStatus::open_error;
    return result;
  }
  struct stat before{};
  if (fstat(source, &before) != 0 || !S_ISREG(before.st_mode) ||
      before.st_size <= 0 ||
      static_cast<std::uint64_t>(before.st_size) > kMaxBundleBytes ||
      before.st_size > INT_MAX) {
    close(source);
    result.status = CaptureStatus::size_error;
    return result;
  }
  const std::size_t size = static_cast<std::size_t>(before.st_size);
  auto *buffer = static_cast<unsigned char *>(std::malloc(size));
  if (!buffer) {
    close(source);
    result.status = CaptureStatus::read_error;
    return result;
  }
  std::size_t done = 0;
  bool complete = true;
  while (done < size) {
    const ssize_t count = read(source, buffer + done, size - done);
    if (count < 0 && errno == EINTR) continue;
    if (count <= 0) { complete = false; break; }
    done += static_cast<std::size_t>(count);
  }
  struct stat after{};
  if (complete && (fstat(source, &after) != 0 ||
      before.st_dev != after.st_dev || before.st_ino != after.st_ino ||
      before.st_size != after.st_size || before.st_mtime != after.st_mtime ||
      before.st_ctime != after.st_ctime)) complete = false;
  close(source);
  if (!complete) {
    std::free(buffer);
    result.status = CaptureStatus::read_error;
    return result;
  }
  const int device = open("/dev/rnps", O_RDWR | O_NOFOLLOW);
  if (device < 0) {
    std::free(buffer);
    result.status = CaptureStatus::device_error;
    return result;
  }
  RnpsDecryptArgs args{buffer, static_cast<std::int32_t>(size), INT32_MIN};
  const int decrypted = ioctl(device, kDecryptIoctl, &args);
  close(device);
  if (decrypted != 0 || args.error != 0) {
    std::free(buffer);
    result.status = CaptureStatus::decrypt_error;
    return result;
  }
  std::size_t offset = 0;
  std::size_t length = 0;
  const char *extension = nullptr;
  if (!store_rnps_payload_view(buffer, size, offset, length, extension)) {
    std::free(buffer);
    result.status = CaptureStatus::payload_error;
    return result;
  }
  result.name = candidate_name(ota, extension);
  if (!atomic_write(directory, result.name, buffer + offset, length)) {
    std::free(buffer);
    result.name = "none";
    result.status = CaptureStatus::write_error;
    return result;
  }
  self_update_sha256 hash{};
  unsigned char digest[32]{};
  self_update_sha256_start(&hash);
  self_update_sha256_add(&hash, buffer + offset, length);
  self_update_sha256_finish(&hash, digest);
  self_update_sha256_hex(digest, result.sha256);
  result.bytes = length;
  result.status = CaptureStatus::copied;
  std::free(buffer);
  return result;
}

bool append_file(char *report, std::size_t capacity, std::size_t &used,
                 const char *label, const CaptureFile &file) {
  const int count = std::snprintf(report + used, capacity - used,
      "%s_status=%s\n%s_export_file=%s\n%s_bytes=%zu\n%s_sha256=%s\n",
      label, status_name(file.status), label, file.name, label,
      file.bytes, label, file.sha256);
  if (count <= 0 || static_cast<std::size_t>(count) >= capacity - used)
    return false;
  used += static_cast<std::size_t>(count);
  return true;
}

} // namespace

bool store_rnps_payload_view(const unsigned char *buffer, std::size_t size,
                             std::size_t &offset, std::size_t &length,
                             const char *&extension) {
  if (!buffer || size < 0x28 || std::memcmp(buffer, "RNPSHEDR", 8) != 0)
    return false;
  offset = read_u32le(buffer + 0x1c);
  length = read_u32le(buffer + 0x24);
  if (offset < 0x28 || offset >= size || length == 0 ||
      length > size - offset) return false;
  const unsigned char *payload = buffer + offset;
  extension = length >= sizeof(kHermesMagic) &&
      std::memcmp(payload, kHermesMagic, sizeof(kHermesMagic)) == 0
      ? ".hbc" : length >= sizeof(kRamMagic) &&
      std::memcmp(payload, kRamMagic, sizeof(kRamMagic)) == 0
      ? ".rambundle" : ".js";
  return true;
}

StoreRnpsCaptureResult capture_installed_store_rnps(
    pid_t shellui_pid, std::uint64_t shellui_generation) {
  StoreRnpsCaptureResult summary{};
  const int directory = open_output_directory(summary);
  if (directory < 0) return summary;
  constexpr const char *old_names[] = {
      "NPXS40047-system.hbc", "NPXS40047-system.rambundle",
      "NPXS40047-system.js", "NPXS40047-ota.hbc",
      "NPXS40047-ota.rambundle", "NPXS40047-ota.js",
      "rnps-decrypted.txt"};
  bool cleared = true;
  int clear_error = 0;
  for (const char *name : old_names)
    if (!remove_old(name)) {
      if (cleared) clear_error = errno;
      cleared = false;
    }
  if (!cleared) {
    summary.failure_stage = 6;
    summary.failure_errno = clear_error ? clear_error : EINVAL;
    close(directory);
    return summary;
  }
  const CaptureFile system = capture_one(directory, false);
  const CaptureFile ota = capture_one(directory, true);
  summary.system_status = static_cast<unsigned>(system.status);
  summary.ota_status = static_cast<unsigned>(ota.status);
  summary.copied = unsigned(system.status == CaptureStatus::copied) +
      unsigned(ota.status == CaptureStatus::copied);
  char report[1024]{};
  const int header = std::snprintf(report, sizeof(report),
      "report_version=1\nscope=installed_decrypted_NPXS40047_candidates\n"
      "pid=%d\ngeneration=%llu\nactive_bundle_identity=unknown\n",
      shellui_pid, static_cast<unsigned long long>(shellui_generation));
  if (header > 0 && header < static_cast<int>(sizeof(report))) {
    std::size_t used = static_cast<std::size_t>(header);
    if (append_file(report, sizeof(report), used, "system", system) &&
        append_file(report, sizeof(report), used, "ota", ota))
      summary.report_written = atomic_write(directory,
          "rnps-decrypted.txt", report, used);
  }
  if (!summary.report_written) {
    summary.failure_stage = 7;
    summary.failure_errno = errno ? errno : EINVAL;
  }
  close(directory);
  return summary;
}

} // namespace homebrew_tab
