#include "../source/shellui/store_hbc_identity.hpp"

#include <array>
#include <cassert>
#include <cstdint>
#include <cstring>

int main() {
  std::array<unsigned char, 64> hbc{};
  const unsigned char magic[8] = {
      0xc6, 0x1f, 0xbc, 0x03, 0xc1, 0x03, 0x19, 0x1f};
  std::memcpy(hbc.data(), magic, sizeof(magic));
  hbc[8] = 90;  // A future version is reportable, not install-authorized.
  hbc[32] = static_cast<unsigned char>(hbc.size());
  const auto direct = store_hbc_identity::inspect_payload(hbc.data(), hbc.size());
  assert(direct.data == hbc.data() && direct.size == hbc.size());
  assert(store_hbc_identity::inspect(hbc.data(), hbc.size()).variant ==
         store_hbc_identity::Variant::unknown);

  std::array<unsigned char, 0x28 + 64> wrapped{};
  std::memcpy(wrapped.data(), "RNPSHEDR", 8);
  wrapped[0x1c] = 0x28;
  wrapped[0x24] = static_cast<unsigned char>(hbc.size());
  std::memcpy(wrapped.data() + 0x28, hbc.data(), hbc.size());
  const auto inner = store_hbc_identity::inspect_payload(
      wrapped.data(), wrapped.size());
  assert(inner.data == wrapped.data() + 0x28 && inner.size == hbc.size());

  hbc[32] = 63;
  assert(!store_hbc_identity::inspect_payload(hbc.data(), hbc.size()).data);
  wrapped[0x24] = 0xff;
  assert(!store_hbc_identity::inspect_payload(wrapped.data(), wrapped.size()).data);
  assert(!store_hbc_identity::inspect_payload(nullptr, 64).data);
}
