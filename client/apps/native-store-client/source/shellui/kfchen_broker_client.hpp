// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once

#include "kfchen_hook_broker.h"

#include <cstddef>
#include <cstdint>
#include <cstring>

namespace homebrew_tab {

// The producer keeps the file-backed page mapped for this ShellUI process.
// A lease prevents its function pointers from being unmapped during a call.
class KFCHenBrokerLease {
public:
  KFCHenBrokerLease(KFCHenHookBrokerV1 *broker, std::uint64_t generation)
      : broker_(broker), held_(KFCHenBrokerTryLease(broker, generation) != 0) {}

  KFCHenBrokerLease(const KFCHenBrokerLease &) = delete;
  KFCHenBrokerLease &operator=(const KFCHenBrokerLease &) = delete;

  ~KFCHenBrokerLease() {
    if (held_) KFCHenBrokerReleaseLease(broker_);
  }

  bool held() const { return held_; }

private:
  KFCHenHookBrokerV1 *broker_ = nullptr;
  bool held_ = false;
};

inline bool kfchen_broker_shape(const KFCHenHookBrokerV1 &broker,
                                std::uint64_t pid,
                                std::uint64_t run_method,
                                std::uint64_t update_method,
                                std::uint64_t console_method) {
  constexpr std::size_t minimum =
      offsetof(KFCHenHookBrokerV1, console_log_detour) + sizeof(std::uint64_t);
  return broker.magic == KFCHEN_HOOK_BROKER_MAGIC &&
      broker.abi_version == KFCHEN_HOOK_BROKER_ABI &&
      broker.struct_size >= minimum &&
      broker.struct_size <= KFCHEN_HOOK_BROKER_PAGE_SIZE &&
      broker.shellui_pid == pid && broker.generation != 0 &&
      broker.run_script_method == run_method && run_method != 0 &&
      broker.application_update_method == update_method &&
      update_method != 0 &&
      broker.console_log_method == console_method && console_method != 0 &&
      broker.run_script_detour != 0 &&
      broker.application_update_detour != 0 &&
      broker.console_log_detour != 0 &&
      broker.register_hooks != nullptr && broker.unregister_hooks != nullptr;
}

// nexHEN's guarded x64 detour encodes mov r11, imm64; jmp r11. Check the
// actual method entry against the advertised callback destination.
inline bool kfchen_jump_points_to(const std::uint8_t *entry,
                                  std::size_t size,
                                  std::uint64_t destination) {
  if (!entry || size < 13 || entry[0] != 0x49 || entry[1] != 0xbb ||
      entry[10] != 0x41 || entry[11] != 0xff || entry[12] != 0xe3)
    return false;
  std::uint64_t target = 0;
  std::memcpy(&target, entry + 2, sizeof(target));
  return target == destination;
}

inline bool kfchen_heartbeat_advanced(std::uint64_t before,
                                       std::uint64_t after) {
  return before != after;
}

inline bool kfchen_broker_same_generation(
    const KFCHenHookBrokerV1 &broker, std::uint64_t pid,
    std::uint64_t generation, std::uint64_t run_method,
    std::uint64_t update_method, std::uint64_t console_method) {
  return broker.shellui_pid == pid && broker.generation == generation &&
      broker.run_script_method == run_method &&
      broker.application_update_method == update_method &&
      broker.console_log_method == console_method;
}

// A missed CLOSING transition can happen when the broker republishes this
// shared page between worker polls. A changed generation is already quiesced
// by the producer and must force a new registration.
inline bool kfchen_broker_detach_ready(std::uint64_t lease_state,
                                       bool same_generation) {
  return !same_generation ||
      ((lease_state & KFCHEN_HOOK_BROKER_CLOSING) != 0 &&
       (lease_state & KFCHEN_HOOK_BROKER_LEASE_MASK) == 0);
}

// Registration precedes the client startup commit. Until the client has
// prepared its Store state, forward RunScript and ignore Update samples.
template <typename Handler>
inline void kfchen_broker_run_when_ready(bool ready, void *executor,
                                         void *bundle, KFCHenRunNextV1 next,
                                         void *next_context, Handler handler) {
  if (!ready) {
    if (next) next(next_context, executor, bundle);
    return;
  }
  handler();
}

template <typename Handler>
inline void kfchen_broker_update_when_ready(bool ready, Handler handler) {
  if (ready) handler();
}

template <typename Handler>
inline int kfchen_broker_console_when_ready(
    bool ready, void *message, int level, void *error, void *userarg,
    KFCHenConsoleNextV2 next, void *next_context, Handler handler) {
  if (!ready) {
    if (next) next(next_context, message, level, error, userarg);
    return 0;
  }
  return handler();
}

// The existing Store handler surrounds its original RunScript call with
// pre- and post-bundle work. Route that call through the broker's once-only
// continuation, including when an EvalScript causes nested RunScript calls.
class KFCHenRunAroundScope {
public:
  KFCHenRunAroundScope(KFCHenRunNextV1 next, void *context)
      : next_(next), context_(context), previous_(current_) {
    current_ = this;
  }

  KFCHenRunAroundScope(const KFCHenRunAroundScope &) = delete;
  KFCHenRunAroundScope &operator=(const KFCHenRunAroundScope &) = delete;

  ~KFCHenRunAroundScope() { current_ = previous_; }

  static void call_next(void *executor, void *bundle) {
    if (current_ && current_->next_)
      current_->next_(current_->context_, executor, bundle);
  }

private:
  KFCHenRunNextV1 next_ = nullptr;
  void *context_ = nullptr;
  KFCHenRunAroundScope *previous_ = nullptr;
  inline static thread_local KFCHenRunAroundScope *current_ = nullptr;
};

// A recognized KFC status or press marker is consumed by the existing Store
// handler. Every other ConsoleLog message flows through KFCHen's folders
// handler and then the original method via this once-only continuation.
class KFCHenConsoleAroundScope {
public:
  KFCHenConsoleAroundScope(KFCHenConsoleNextV2 next, void *context)
      : next_(next), context_(context), previous_(current_) {
    current_ = this;
  }

  KFCHenConsoleAroundScope(const KFCHenConsoleAroundScope &) = delete;
  KFCHenConsoleAroundScope &operator=(const KFCHenConsoleAroundScope &) = delete;

  ~KFCHenConsoleAroundScope() { current_ = previous_; }

  static void call_next(void *message, int level, void *error, void *userarg) {
    if (current_ && current_->next_) {
      current_->next_called_ = true;
      current_->next_(current_->context_, message, level, error, userarg);
    }
  }

  bool next_called() const { return next_called_; }

private:
  KFCHenConsoleNextV2 next_ = nullptr;
  void *context_ = nullptr;
  bool next_called_ = false;
  KFCHenConsoleAroundScope *previous_ = nullptr;
  inline static thread_local KFCHenConsoleAroundScope *current_ = nullptr;
};

} // namespace homebrew_tab
