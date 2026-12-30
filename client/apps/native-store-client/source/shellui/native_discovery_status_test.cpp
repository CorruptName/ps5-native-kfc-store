#include "native_discovery_status.hpp"

#include <array>
#include <cassert>
#include <cstdint>
#include <string>
#include <vector>

namespace {

using Values = std::array<std::uint32_t,
    homebrew_tab::kNativeDiscoveryStatusFields>;

std::vector<std::uint16_t> utf16(const std::string &ascii) {
  return {ascii.begin(), ascii.end()};
}

bool parse(const std::string &line, Values &out) {
  const auto input = utf16(line);
  return homebrew_tab::parse_native_discovery_status(
      input.data(), static_cast<int>(input.size()), out);
}

} // namespace

int main() {
  Values values{};
  const std::string line =
      "kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1361|1|3|0";
  assert(parse(line, values));
  assert(values[homebrew_tab::kDiscoveryEntryId] == 701);
  assert(values[homebrew_tab::kDiscoveryProfileFactoryModule] == 1330);
  assert(values[homebrew_tab::kDiscoveryExperienceFactoryModule] == 1361);
  assert(values[homebrew_tab::kDiscoveryFactoryEvidence] == 1);
  assert(homebrew_tab::kNativeDiscoveryFieldNames.size() == values.size());

  const std::string strong =
      "kfcndis2|2|702|1900|7|44|900|482|1202|3|2|1|0|1331|1362|2|15|0";
  assert(parse(strong, values));
  assert(values[homebrew_tab::kDiscoveryRelationshipFlags] == 15);

  const std::string incomplete =
      "kfcndis2|1|600|1778|2|99999|99999|99999|1268|0|0|0|0|99999|99999|0|0|0";
  assert(parse(incomplete, values));
  const Values previous = values;
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1361|1|3|0|token", values));
  assert(values == previous);
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1361|1|3", values));
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1361|1|3|65536", values));
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1361|2|3|0", values));
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1361|1|15|0", values));
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|3|1|1|0|1330|1361|1|3|0", values));
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1900|1361|1|3|0", values));
  assert(!parse("kfcndis2|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1330|1|3|0", values));
  assert(!parse("kfcncap1|2|701|1900|7|43|899|481|1201|2|1|1|0|1330|1361|1|3|0", values));
  auto non_ascii = utf16(line);
  non_ascii[10] = 0x0100;
  assert(!homebrew_tab::parse_native_discovery_status(non_ascii.data(),
      static_cast<int>(non_ascii.size()), values));
  assert(values == previous);
  return 0;
}
