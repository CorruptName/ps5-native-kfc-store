#include "kfchen_broker_client.hpp"

#include <cassert>
#include <cstdint>
#include <cstring>

namespace {

struct Trace {
  int events[8]{};
  unsigned count = 0;
  void push(int event) { events[count++] = event; }
};

void original_once(void *context, void *, void *) {
  static_cast<Trace *>(context)->push(2);
}

void console_next_once(void *context, void *, int, void *, void *) {
  static_cast<Trace *>(context)->push(2);
}

int register_stub(const KFCHenHookSubscriptionV1 *, std::uint64_t *) {
  return 0;
}

int unregister_stub(std::uint64_t) { return 0; }

} // namespace

int main() {
  KFCHenHookBrokerV1 broker{};
  broker.magic = KFCHEN_HOOK_BROKER_MAGIC;
  broker.abi_version = KFCHEN_HOOK_BROKER_ABI;
  broker.struct_size = sizeof(broker);
  broker.shellui_pid = 58;
  broker.generation = 0x1234;
  broker.heartbeat = 10;
  broker.run_script_method = 0x1000;
  broker.application_update_method = 0x2000;
  broker.console_log_method = 0x2500;
  broker.run_script_detour = 0x3000;
  broker.application_update_detour = 0x4000;
  broker.console_log_detour = 0x4500;
  broker.register_hooks = register_stub;
  broker.unregister_hooks = unregister_stub;

  assert(homebrew_tab::kfchen_broker_shape(broker, 58, 0x1000, 0x2000,
                                          0x2500));
  assert(!homebrew_tab::kfchen_broker_shape(broker, 59, 0x1000, 0x2000,
                                           0x2500));
  assert(!homebrew_tab::kfchen_broker_shape(broker, 58, 0x1001, 0x2000,
                                           0x2500));
  assert(!homebrew_tab::kfchen_broker_shape(broker, 58, 0x1000, 0x2001,
                                           0x2500));
  assert(!homebrew_tab::kfchen_broker_shape(broker, 58, 0x1000, 0x2000,
                                           0x2501));
  broker.abi_version++;
  assert(!homebrew_tab::kfchen_broker_shape(broker, 58, 0x1000, 0x2000,
                                           0x2500));
  broker.abi_version--;

  std::uint8_t jump[16] = {0x49, 0xbb};
  const std::uint64_t destination = 0x1234567887654321;
  std::memcpy(jump + 2, &destination, sizeof(destination));
  jump[10] = 0x41;
  jump[11] = 0xff;
  jump[12] = 0xe3;
  assert(homebrew_tab::kfchen_jump_points_to(jump, sizeof(jump), destination));
  assert(!homebrew_tab::kfchen_jump_points_to(jump, sizeof(jump),
                                              destination + 1));
  jump[12] = 0xe2;
  assert(!homebrew_tab::kfchen_jump_points_to(jump, sizeof(jump), destination));

  assert(homebrew_tab::kfchen_heartbeat_advanced(10, 11));
  assert(!homebrew_tab::kfchen_heartbeat_advanced(10, 10));
  assert(homebrew_tab::kfchen_broker_same_generation(
      broker, 58, broker.generation, 0x1000, 0x2000, 0x2500));
  assert(!homebrew_tab::kfchen_broker_detach_ready(0, true));

  // The worker can miss the brief closing state while the same page is
  // republished. A new generation must detach and register again.
  const auto prior_generation = broker.generation;
  broker.generation++;
  assert(!homebrew_tab::kfchen_broker_same_generation(
      broker, 58, prior_generation, 0x1000, 0x2000, 0x2500));
  assert(homebrew_tab::kfchen_broker_detach_ready(0, false));
  broker.generation = prior_generation;

  {
    homebrew_tab::KFCHenBrokerLease lease(&broker, broker.generation);
    assert(lease.held());
    assert((broker.lease_state & KFCHEN_HOOK_BROKER_LEASE_MASK) == 1);
    homebrew_tab::KFCHenBrokerLease stale(&broker, broker.generation + 1);
    assert(!stale.held());
    __atomic_fetch_or(&broker.lease_state, KFCHEN_HOOK_BROKER_CLOSING,
                      __ATOMIC_ACQ_REL);
    homebrew_tab::KFCHenBrokerLease refused(&broker, broker.generation);
    assert(!refused.held());
    assert(!homebrew_tab::kfchen_broker_detach_ready(
        broker.lease_state, true));
  }
  assert(broker.lease_state == KFCHEN_HOOK_BROKER_CLOSING);
  assert(homebrew_tab::kfchen_broker_detach_ready(broker.lease_state, true));

  // Subscription can become visible before the client publishes its Store
  // state. Early RunScript must call the original once without client work.
  Trace early;
  homebrew_tab::kfchen_broker_run_when_ready(
      false, nullptr, nullptr, original_once, &early,
      [&] { early.push(9); });
  assert(early.count == 1 && early.events[0] == 2);
  homebrew_tab::kfchen_broker_update_when_ready(
      false, [&] { early.push(4); });
  assert(early.count == 1);
  const int early_console = homebrew_tab::kfchen_broker_console_when_ready(
      false, nullptr, 0, nullptr, nullptr, console_next_once, &early,
      [&] { early.push(9); return 1; });
  assert(early_console == 0 && early.count == 2 && early.events[1] == 2);

  Trace trace;
  // KFC's existing handler must retain work on both sides of the original.
  homebrew_tab::kfchen_broker_run_when_ready(
      true, nullptr, nullptr, original_once, &trace, [&] {
        trace.push(1);
        homebrew_tab::KFCHenRunAroundScope around(original_once, &trace);
        homebrew_tab::KFCHenRunAroundScope::call_next(nullptr, nullptr);
        trace.push(3);
      });
  assert(trace.count == 3 && trace.events[0] == 1 &&
         trace.events[1] == 2 && trace.events[2] == 3);

  // A nested Store EvalScript gets its own continuation, then restores the
  // outer one when it returns.
  Trace outer;
  Trace inner;
  {
    homebrew_tab::KFCHenRunAroundScope outer_scope(original_once, &outer);
    {
      homebrew_tab::KFCHenRunAroundScope inner_scope(original_once, &inner);
      homebrew_tab::KFCHenRunAroundScope::call_next(nullptr, nullptr);
    }
    homebrew_tab::KFCHenRunAroundScope::call_next(nullptr, nullptr);
  }
  assert(outer.count == 1 && outer.events[0] == 2);
  assert(inner.count == 1 && inner.events[0] == 2);

  // nexHEN calls the original Update first, then the Store's scene sampler.
  Trace frame;
  original_once(&frame, nullptr, nullptr);
  homebrew_tab::kfchen_broker_update_when_ready(
      true, [&] { frame.push(4); });
  assert(frame.count == 2 && frame.events[0] == 2 && frame.events[1] == 4);

  Trace normal_console;
  const int normal_result = homebrew_tab::kfchen_broker_console_when_ready(
      true, nullptr, 0, nullptr, nullptr, console_next_once, &normal_console,
      [&] {
        homebrew_tab::KFCHenConsoleAroundScope scope(console_next_once,
                                                     &normal_console);
        normal_console.push(1);
        homebrew_tab::KFCHenConsoleAroundScope::call_next(nullptr, 0,
                                                          nullptr, nullptr);
        return scope.next_called() ? 0 : 1;
      });
  assert(normal_result == 0 && normal_console.count == 2 &&
         normal_console.events[0] == 1 && normal_console.events[1] == 2);

  Trace consumed_console;
  const int consumed_result = homebrew_tab::kfchen_broker_console_when_ready(
      true, nullptr, 0, nullptr, nullptr, console_next_once,
      &consumed_console, [&] {
        homebrew_tab::KFCHenConsoleAroundScope scope(console_next_once,
                                                     &consumed_console);
        consumed_console.push(1);
        return scope.next_called() ? 0 : 1;
      });
  assert(consumed_result == 1 && consumed_console.count == 1 &&
         consumed_console.events[0] == 1);
  return 0;
}
