#pragma once

#include <cstdint>

namespace homebrew_tab {

inline constexpr const char *kStoreInstalledBundleExportReportPath =
#if defined(HBT_STORE_DIAGNOSTIC_ONLY) && HBT_STORE_DIAGNOSTIC_ONLY
    "/user/data/KfcStoreFirmwareDiagnostic/installed-store-bundles.txt";
#else
    "/user/data/KfcStoreProbe/installed-store-bundles.txt";
#endif

struct StoreInstalledBundleExportSummary {
  bool directory_opened = false;
  int failure_errno = 0;
  unsigned exported_files = 0;
  bool report_written = false;
};

// Optional support export. Call off the Store UI thread only after an
// unsupported-bundle decision. It reads the two fixed, installed NPXS40047
// bundle candidates and writes bounded copies plus a small report through FTP.
// An installed bundle is not evidence of the active decrypted Hermes bundle.
StoreInstalledBundleExportSummary export_installed_store_bundle_candidates(
    int shellui_pid, std::uint64_t shellui_generation);

#if defined(STORE_BUNDLE_EXPORT_HOST_TEST)
// Host fixture seam; never present in the release build.
StoreInstalledBundleExportSummary export_installed_store_bundle_candidates_for_test(
    const char *system_bundle, const char *ota_bundle,
    const char *output_directory, int shellui_pid,
    std::uint64_t shellui_generation);
#endif

} // namespace homebrew_tab
