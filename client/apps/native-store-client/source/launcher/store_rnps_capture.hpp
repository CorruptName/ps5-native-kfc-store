#pragma once

#include <cstdint>
#include <cstddef>
#include <sys/types.h>

namespace homebrew_tab {

// Best-effort, read-only capture of the two installed NPXS40047 RNPS
// candidates. This runs in the elevated launcher, never in ShellUI. A
// failed capture must not prevent the diagnostic ShellUI hook from loading.
struct StoreRnpsCaptureResult {
  bool report_written = false;
  unsigned copied = 0;
  unsigned system_status = 0;
  unsigned ota_status = 0;
  unsigned failure_stage = 0;
  int failure_errno = 0;
};

// Validate the decrypted RNPSHEDR payload bounds before any write. The view
// points into the caller's buffer and is useful to the host parser fixture.
bool store_rnps_payload_view(const unsigned char *buffer, std::size_t size,
    std::size_t &offset, std::size_t &length, const char *&extension);

StoreRnpsCaptureResult capture_installed_store_rnps(
    pid_t shellui_pid, std::uint64_t shellui_generation);

} // namespace homebrew_tab
