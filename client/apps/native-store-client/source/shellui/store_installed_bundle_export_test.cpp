#define STORE_BUNDLE_EXPORT_HOST_TEST 1
#include "store_installed_bundle_export.hpp"

#include <cassert>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <string>

#include <fcntl.h>
#include <unistd.h>

namespace fs = std::filesystem;

namespace {

std::string contents(const fs::path &path) {
  std::ifstream stream(path, std::ios::binary);
  return {std::istreambuf_iterator<char>(stream), std::istreambuf_iterator<char>()};
}

void put(const fs::path &path, const std::string &body) {
  fs::create_directories(path.parent_path());
  std::ofstream stream(path, std::ios::binary);
  assert(stream.good());
  stream << body;
  assert(stream.good());
}

bool has(const std::string &text, const std::string &fragment) {
  return text.find(fragment) != std::string::npos;
}

} // namespace

int main() {
  char root_template[] = "/tmp/kfc-store-export-test-XXXXXX";
  const char *created = mkdtemp(root_template);
  assert(created);
  const fs::path root(created);
  const fs::path system = root / "system_ex/rnps/apps/NPXS40047/application.ps.bundle";
  const fs::path ota = root / "mnt/rnps/apps/NPXS40047/application.ps.bundle";
  const fs::path output = root / "user/data/KfcStoreProbe";
  fs::create_directories(output.parent_path());
  put(system, "system-bundle");
  put(ota, "ota-bundle");

  auto result = homebrew_tab::export_installed_store_bundle_candidates_for_test(
      system.c_str(), ota.c_str(), output.c_str(), 58, 123);
  assert(result.report_written && result.exported_files == 2);
  assert(contents(output / "installed-system-NPXS40047.bundle") == "system-bundle");
  assert(contents(output / "installed-ota-NPXS40047.bundle") == "ota-bundle");
  std::string report = contents(output / "installed-store-bundles.txt");
  assert(has(report, "active_bundle_identity=unknown\n"));
  assert(has(report, "pid=58\n"));
  assert(has(report, "generation=123\n"));
  assert(has(report, "system_status=copied\n"));
  assert(has(report, "ota_status=copied\n"));
  assert(has(report,
      "system_installed_file_sha256=1cef8809802c1cf04352c64c959c6c25522cd22dd76c7236b9d90747fff1f61e\n"));
  assert(has(report,
      "ota_installed_file_sha256=eddb05aef41e70746a652343080ecd75df1662cf22610a6650ea1b13c983e49e\n"));
  assert(has(report, "active_decrypted_hbc_sha256=unknown\n"));

  fs::remove(ota);
  result = homebrew_tab::export_installed_store_bundle_candidates_for_test(
      system.c_str(), ota.c_str(), output.c_str(), 58, 123);
  assert(result.report_written && result.exported_files == 1);
  report = contents(output / "installed-store-bundles.txt");
  assert(has(report, "ota_status=missing\n"));
  assert(has(report, "ota_export_file=none\n"));
  assert(!fs::exists(output / "installed-ota-NPXS40047.bundle"));

  fs::create_symlink(system, ota);
  result = homebrew_tab::export_installed_store_bundle_candidates_for_test(
      system.c_str(), ota.c_str(), output.c_str(), 58, 123);
  assert(result.report_written && result.exported_files == 1);
  assert(has(contents(output / "installed-store-bundles.txt"),
             "ota_status=unsafe\n"));
  fs::remove(ota);

  // Existing output links are never followed or replaced with a copy.
  const fs::path system_copy = output / "installed-system-NPXS40047.bundle";
  fs::remove(system_copy);
  fs::create_symlink(system, system_copy);
  result = homebrew_tab::export_installed_store_bundle_candidates_for_test(
      system.c_str(), ota.c_str(), output.c_str(), 58, 123);
  assert(result.report_written && result.exported_files == 0);
  assert(fs::is_symlink(system_copy));
  assert(has(contents(output / "installed-store-bundles.txt"),
             "system_status=unsafe\n"));
  fs::remove(system_copy);

  // A symlink in a source parent path is rejected as well.
  const fs::path linked_parent = root / "linked/rnps/apps/NPXS40047";
  fs::create_directories(linked_parent.parent_path());
  fs::create_symlink(system.parent_path(), linked_parent);
  result = homebrew_tab::export_installed_store_bundle_candidates_for_test(
      (linked_parent / "application.ps.bundle").c_str(), ota.c_str(),
      output.c_str(), 58, 123);
  assert(result.report_written && result.exported_files == 0);
  assert(has(contents(output / "installed-store-bundles.txt"),
             "system_status=unsafe\n"));

  // An oversized candidate is rejected without reading or copying it.
  const int oversized = open(ota.c_str(), O_WRONLY | O_CREAT | O_EXCL, 0600);
  assert(oversized >= 0);
  assert(ftruncate(oversized, 32ll * 1024ll * 1024ll + 1) == 0);
  close(oversized);
  result = homebrew_tab::export_installed_store_bundle_candidates_for_test(
      system.c_str(), ota.c_str(), output.c_str(), 58, 123);
  assert(result.report_written && result.exported_files == 1);
  assert(has(contents(output / "installed-store-bundles.txt"),
             "ota_status=too_large\n"));
  assert(has(contents(output / "installed-store-bundles.txt"),
             "ota_bytes=33554433\n"));
  fs::remove(ota);

  // A symlink at any parent of the output directory must not be followed.
  const fs::path alternate = root / "alternate";
  fs::create_directories(alternate);
  fs::create_symlink(alternate, root / "redirect");
  result = homebrew_tab::export_installed_store_bundle_candidates_for_test(
      system.c_str(), ota.c_str(),
      (root / "redirect/KfcStoreProbe").c_str(), 58, 123);
  assert(!result.report_written && result.exported_files == 0);
  assert(!fs::exists(alternate / "KfcStoreProbe"));

  fs::remove_all(root);
  return 0;
}
