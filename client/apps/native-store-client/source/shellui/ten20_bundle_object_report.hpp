#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <string_view>

namespace homebrew_tab {

// Read metadata from the one IJSBundle object passed to this RunScript call.
// No assembly table scan, managed method invocation, field-value read, or
// bundle content enters this report. The caller must be on an attached Mono
// thread; this helper pins the object until metadata inspection is complete.
struct Ten20BundleObjectMetadataApi {
  std::uint32_t (*pin)(void *object, int pinned) = nullptr;
  void *(*pinned_target)(std::uint32_t handle) = nullptr;
  void (*unpin)(std::uint32_t handle) = nullptr;
  void *(*class_of)(void *object) = nullptr;
  const char *(*class_name)(void *klass) = nullptr;
  const char *(*class_namespace)(void *klass) = nullptr;
  void *(*next_method)(void *klass, void **iterator) = nullptr;
  const char *(*method_name)(void *method) = nullptr;
  void *(*next_field)(void *klass, void **iterator) = nullptr;
  const char *(*field_name)(void *field) = nullptr;
  std::uint64_t (*clock_ms)() = nullptr;
};

enum class Ten20BundleObjectReportStatus : unsigned {
  unavailable = 0,
  complete = 1,
  limited = 2,
  invalid_object = 3,
};

struct Ten20BundleObjectReport {
  Ten20BundleObjectReportStatus status =
      Ten20BundleObjectReportStatus::unavailable;
  unsigned methods = 0;
  unsigned fields = 0;
  std::array<char, 4096> text{};
  std::size_t size = 0;
};

namespace ten20_bundle_object_detail {
inline bool name(char c) {
  return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') ||
         (c >= '0' && c <= '9') || c == '_' || c == '.' ||
         c == '`' || c == '+';
}
inline bool append(Ten20BundleObjectReport &out, std::string_view value) {
  if (value.size() > out.text.size() - 1 - out.size) return false;
  std::memcpy(out.text.data() + out.size, value.data(), value.size());
  out.size += value.size();
  out.text[out.size] = '\0';
  return true;
}
inline bool append_name(Ten20BundleObjectReport &out, const char *value) {
  if (!value) return append(out, "?");
  unsigned count = 0;
  for (; count < 96 && value[count]; ++count) {
    if (out.size + 1 >= out.text.size()) return false;
    out.text[out.size++] = name(value[count]) ? value[count] : '_';
  }
  if (!count) return append(out, "?");
  out.text[out.size] = '\0';
  return true;
}
inline bool within_budget(const Ten20BundleObjectMetadataApi &api,
                          std::uint64_t started) {
  const auto now = api.clock_ms();
  return now >= started && now - started <= 20;
}
} // namespace ten20_bundle_object_detail

inline Ten20BundleObjectReport ten20_report_bundle_object(
    void *object, const Ten20BundleObjectMetadataApi &api) {
  Ten20BundleObjectReport out{};
  if (!object || !api.pin || !api.pinned_target || !api.unpin ||
      !api.class_of || !api.class_name || !api.class_namespace ||
      !api.next_method || !api.method_name || !api.next_field ||
      !api.field_name || !api.clock_ms) return out;
  const auto started = api.clock_ms();
  if (!started) return out;
  const auto handle = api.pin(object, 1);
  if (!handle) return out;
  struct Guard {
    const Ten20BundleObjectMetadataApi &api;
    std::uint32_t handle;
    ~Guard() { api.unpin(handle); }
  } guard{api, handle};
  void *target = api.pinned_target(handle);
  void *klass = target ? api.class_of(target) : nullptr;
  if (!klass) {
    out.status = Ten20BundleObjectReportStatus::invalid_object;
    return out;
  }
  using namespace ten20_bundle_object_detail;
  if (!append(out, "KFCBMO1\nclass=") ||
      !append_name(out, api.class_namespace(klass)) ||
      !append(out, ".") ||
      !append_name(out, api.class_name(klass)) ||
      !append(out, "\n")) {
    out.status = Ten20BundleObjectReportStatus::limited;
    return out;
  }
  void *iterator = nullptr;
  bool limited = false;
  for (unsigned i = 0; i < 24; ++i) {
    if (!within_budget(api, started)) {
      out.status = Ten20BundleObjectReportStatus::limited;
      return out;
    }
    void *method = api.next_method(klass, &iterator);
    if (!method) break;
    if (!append(out, "method=") ||
        !append_name(out, api.method_name(method)) ||
        !append(out, "\n")) {
      out.status = Ten20BundleObjectReportStatus::limited;
      return out;
    }
    ++out.methods;
  }
  if (out.methods == 24) limited = true;
  iterator = nullptr;
  for (unsigned i = 0; i < 16; ++i) {
    if (!within_budget(api, started)) {
      out.status = Ten20BundleObjectReportStatus::limited;
      return out;
    }
    void *field = api.next_field(klass, &iterator);
    if (!field) break;
    if (!append(out, "field=") ||
        !append_name(out, api.field_name(field)) ||
        !append(out, "\n")) {
      out.status = Ten20BundleObjectReportStatus::limited;
      return out;
    }
    ++out.fields;
  }
  if (out.fields == 16) limited = true;
  out.status = limited ? Ten20BundleObjectReportStatus::limited :
      Ten20BundleObjectReportStatus::complete;
  return out;
}

// Host-side report parser used by diagnostics tooling. It accepts only the
// bounded ASCII schema above; malformed or truncated lines fail closed.
struct Ten20BundleObjectParsedReport {
  bool valid = false;
  unsigned methods = 0;
  unsigned fields = 0;
  std::string_view class_name{};
};
inline Ten20BundleObjectParsedReport ten20_parse_bundle_object_report(
    std::string_view text) {
  Ten20BundleObjectParsedReport out{};
  if (text.size() > 4095 || !text.starts_with("KFCBMO1\nclass=")) return out;
  std::size_t line = text.find('\n', 14);
  if (line == std::string_view::npos || line == 14 || line - 14 > 193)
    return out;
  out.class_name = text.substr(14, line - 14);
  for (char c : out.class_name)
    if (!ten20_bundle_object_detail::name(c)) return {};
  std::size_t pos = line + 1;
  bool fields_started = false;
  while (pos < text.size()) {
    line = text.find('\n', pos);
    if (line == std::string_view::npos) return {};
    const auto item = text.substr(pos, line - pos);
    const bool method = item.starts_with("method=");
    const bool field = item.starts_with("field=");
    if ((!method && !field) || (method && fields_started)) return {};
    const auto value = item.substr(method ? 7 : 6);
    if (value.empty() || value.size() > 96) return {};
    for (char c : value)
      if (!ten20_bundle_object_detail::name(c) && c != '?') return {};
    if (method) ++out.methods;
    else { ++out.fields; fields_started = true; }
    if (out.methods > 24 || out.fields > 16) return {};
    pos = line + 1;
  }
  out.valid = true;
  return out;
}

} // namespace homebrew_tab
