#pragma once

#include <string_view>

namespace homebrew_tab {

enum class Ten20VisualBundleGate : unsigned {
  exact_hbc = 1,
  denied = 2,
  interface_shape_only = 3,
};

// The observed RunScript signature is an interface, so its argument cannot be
// cast to a byte array. Shape-only authorization is for the action-free 10.20
// JavaScript observer, which independently checks the full module-table shape.
inline Ten20VisualBundleGate ten20_visual_bundle_gate(
    std::string_view run_arg, bool bundle_present, bool exact_hbc) {
  if (!bundle_present) return Ten20VisualBundleGate::denied;
  if (exact_hbc) return Ten20VisualBundleGate::exact_hbc;
  if (run_arg == "ReactNative.Bridge.BundleLoader.IJSBundle")
    return Ten20VisualBundleGate::interface_shape_only;
  return Ten20VisualBundleGate::denied;
}

inline const char *ten20_visual_bundle_identity_label(
    Ten20VisualBundleGate gate) {
  switch (gate) {
    case Ten20VisualBundleGate::exact_hbc: return "exact_hbc";
    case Ten20VisualBundleGate::interface_shape_only:
      return "interface_shape_unverified";
    case Ten20VisualBundleGate::denied: return "denied";
  }
  return "unobserved";
}

} // namespace homebrew_tab
