#include "../source/shellui/store_ui_update_probe.hpp"

#include <cassert>
#include <cstdint>
#include <limits>
#include <string>
#include <thread>
#include <vector>

int main() {
  using homebrew_tab::StoreUiUpdateHookStatus;
  using homebrew_tab::StoreUiUpdateProbe;

  StoreUiUpdateProbe probe;
  assert(probe.snapshot().hook_status ==
         StoreUiUpdateHookStatus::not_attempted);
  probe.set_hook_status(StoreUiUpdateHookStatus::target_unsafe);
  probe.record_callback(0);
  assert(probe.snapshot().callback_count == 0);
  auto rejected = homebrew_tab::store_ui_update_probe_report(
      7, 11, 0x10200000u, 100, probe.snapshot());
  assert(rejected.find("hook_status=7\n") != std::string::npos);
  assert(rejected.find("callback_count=0\n") != std::string::npos);
  assert(rejected.find("scene_probe_enabled=0\n") != std::string::npos);
  assert(rejected.ends_with("install_enabled=0\n"));

  probe.set_hook_status(StoreUiUpdateHookStatus::armed);
  std::vector<std::thread> threads;
  for (unsigned thread = 0; thread < 4; ++thread) {
    threads.emplace_back([&, thread] {
      for (unsigned i = 0; i < 1000; ++i)
        probe.record_callback(1000 + thread * 1000 + i);
    });
  }
  for (auto &thread : threads) thread.join();
  const auto sample = probe.snapshot();
  assert(sample.callback_count == 4000);
  assert(sample.first_callback_ms >= 1000 &&
         sample.first_callback_ms <= 4999);
  assert(sample.last_callback_ms >= 1000 &&
         sample.last_callback_ms <= 4999);
  const auto report = homebrew_tab::store_ui_update_probe_report(
      7, 11, 0x10200000u, 5000, sample);
  assert(report.find("generation=11\n") != std::string::npos);
  assert(report.find("firmware=270532608\n") != std::string::npos);
  assert(report.find("hook_status=1\n") != std::string::npos);
  assert(report.find("callback_count=4000\n") != std::string::npos);
  assert(report.find("last_age_ms=" +
         std::to_string(5000 - sample.last_callback_ms) + "\n") !=
         std::string::npos);
  assert(report.ends_with("install_enabled=0\n"));

  using homebrew_tab::StoreUiSceneKind;
  using homebrew_tab::StoreUiSceneStatus;
  assert(homebrew_tab::classify_store_ui_scene_text(
             "Render.NPXS40047 : AppScene") == StoreUiSceneKind::store_app);
  assert(homebrew_tab::classify_store_ui_scene_text(
             "Render.NPXS40002 : AppScene") == StoreUiSceneKind::home_app);
  assert(homebrew_tab::classify_store_ui_scene_text(
             "Render.NPXS40010 : AppScene") == StoreUiSceneKind::other_app);
  assert(homebrew_tab::classify_store_ui_scene_text(
             "Main : ReactScene") == StoreUiSceneKind::store_main_react);
  assert(homebrew_tab::classify_store_ui_scene_text(
             "StandaloneView : ReactScene") ==
         StoreUiSceneKind::store_standalone_react);
  assert(homebrew_tab::classify_store_ui_scene_text(
             "OtherView : ReactScene") == StoreUiSceneKind::react);
  assert(homebrew_tab::classify_store_ui_scene_text(
             "SceIme : Scene") == StoreUiSceneKind::modal);
  assert(homebrew_tab::classify_store_ui_scene_text(
             "SearchKeyboard : Scene") == StoreUiSceneKind::modal);

  StoreUiUpdateProbe scene_probe;
  scene_probe.set_scene_probe_enabled(true);
  assert(!scene_probe.begin_scene_sample(1000));
  scene_probe.set_scene_metadata_status(StoreUiSceneStatus::ok);
  assert(scene_probe.begin_scene_sample(1000));
  assert(!scene_probe.begin_scene_sample(1499));
  assert(scene_probe.begin_scene_sample(1500));
  scene_probe.record_scene(
      {StoreUiSceneStatus::ok, StoreUiSceneKind::store_main_react,
       StoreUiSceneKind::store_app, 2}, 1500);
  scene_probe.record_scene(
      {StoreUiSceneStatus::ok, StoreUiSceneKind::modal,
       StoreUiSceneKind::store_app, 2}, 2000);
  scene_probe.record_scene(
      {StoreUiSceneStatus::ok, StoreUiSceneKind::store_standalone_react,
       StoreUiSceneKind::store_app, 3}, 2500);
  const auto scene_sample = scene_probe.snapshot();
  assert(scene_sample.scene_samples == 3);
  assert(scene_sample.scene_ok == 3);
  assert(scene_sample.scene_store_app == 3);
  assert(scene_sample.scene_modal_leaf == 1);
  assert(scene_sample.scene_store_main == 1);
  assert(scene_sample.scene_store_detail == 1);
  assert(scene_sample.last_scene.status == StoreUiSceneStatus::ok);
  assert(scene_sample.last_scene.leaf == StoreUiSceneKind::store_standalone_react);
  assert(scene_sample.last_scene_ms == 2500);
  const auto scene_report = homebrew_tab::store_ui_update_probe_report(
      7, 12, 0x10200000u, 2700, scene_sample, 1);
  assert(scene_report.find("generation=12\n") != std::string::npos);
  assert(scene_report.find("scene_probe_enabled=1\n") != std::string::npos);
  assert(scene_report.find("scene_store_app=3\n") != std::string::npos);
  assert(scene_report.find("last_scene_leaf=8\n") != std::string::npos);
  assert(scene_report.find("scene_store_detail=1\n") != std::string::npos);
  assert(scene_report.find("install_latch_status=1\n") != std::string::npos);
  assert(scene_report.ends_with("install_enabled=1\n"));
  assert(scene_report.size() <= 1024);
  assert(homebrew_tab::store_ui_scene_enable_request(
      "pid=7\ngeneration=12\nenable=1\n", 7, 12));
  assert(!homebrew_tab::store_ui_scene_enable_request(
      "pid=7\ngeneration=11\nenable=1\n", 7, 12));
  assert(!homebrew_tab::store_ui_scene_enable_request(
      "pid=7\ngeneration=12\nenable=1\nextra=1\n", 7, 12));
  assert(!homebrew_tab::store_ui_scene_enable_request(
      "pid=7\ngeneration=12\nenable=1\n", 7, 0));
  assert(!homebrew_tab::store_ui_scene_enable_request(
      "pid=6\ngeneration=12\nenable=1\n", 7, 12));
  // The 10.20 system keyboard has a modal leaf but no traversable AppScene
  // parent. Count that as a visited negative phase, never as an exact app.
  StoreUiUpdateProbe unparented_modal_probe;
  unparented_modal_probe.set_scene_probe_enabled(true);
  unparented_modal_probe.set_scene_metadata_status(StoreUiSceneStatus::ok);
  unparented_modal_probe.record_scene(
      {StoreUiSceneStatus::missing_parent, StoreUiSceneKind::modal,
       StoreUiSceneKind::unknown, 0}, 3000);
  const auto unparented_modal = unparented_modal_probe.snapshot();
  assert(unparented_modal.scene_samples == 1);
  assert(unparented_modal.scene_ok == 0);
  assert(unparented_modal.scene_modal_leaf == 1);
  assert(unparented_modal.scene_store_app == 0);
  assert(unparented_modal.scene_store_main == 0);
  assert(unparented_modal.scene_store_detail == 0);
  assert(unparented_modal.last_scene.status ==
         StoreUiSceneStatus::missing_parent);

  using homebrew_tab::store_ui_scene_auto_latch_ready;
  StoreUiUpdateProbe auto_probe;
  auto_probe.set_scene_probe_enabled(true);
  auto_probe.set_hook_status(StoreUiUpdateHookStatus::armed);
  auto_probe.set_scene_metadata_status(StoreUiSceneStatus::ok);
  auto_probe.record_scene(
      {StoreUiSceneStatus::missing_parent, StoreUiSceneKind::home_app,
       StoreUiSceneKind::home_app, 0}, 3500);
  auto_probe.record_scene(
      {StoreUiSceneStatus::ok, StoreUiSceneKind::store_main_react,
       StoreUiSceneKind::store_app, 0}, 4000);
  assert(auto_probe.snapshot().scene_home_app == 0);
  assert(auto_probe.snapshot().scene_store_main == 0);
  assert(!store_ui_scene_auto_latch_ready(auto_probe.snapshot(), 12, 12));
  auto_probe.record_scene(
      {StoreUiSceneStatus::ok, StoreUiSceneKind::home_app,
       StoreUiSceneKind::home_app, 0}, 4500);
  assert(auto_probe.snapshot().scene_home_app == 1);
  assert(!store_ui_scene_auto_latch_ready(auto_probe.snapshot(), 12, 12));
  auto_probe.record_scene(
      {StoreUiSceneStatus::ok, StoreUiSceneKind::store_main_react,
       StoreUiSceneKind::store_app, 2}, 5000);
  const auto auto_ready = auto_probe.snapshot();
  assert(auto_ready.scene_store_main == 1);
  assert(auto_ready.scene_store_detail == 0);
  assert(auto_ready.scene_modal_leaf == 0);
  assert(store_ui_scene_auto_latch_ready(auto_ready, 12, 12));
  assert(!store_ui_scene_auto_latch_ready(auto_ready, 0, 12));
  assert(!store_ui_scene_auto_latch_ready(auto_ready, 11, 12));
  assert(!store_ui_scene_auto_latch_ready(auto_ready, 12, 11));
  auto invalid_shape = auto_ready;
  invalid_shape.scene_metadata_status = StoreUiSceneStatus::getter_shape;
  assert(!store_ui_scene_auto_latch_ready(invalid_shape, 12, 12));
  // A broker reinjection can retain the ShellUI PID and native generation.
  // Old Home/Store observations must not authorize the next hook owner.
  auto_probe.reset_for_new_hook_owner();
  const auto reset = auto_probe.snapshot();
  assert(reset.hook_status == StoreUiUpdateHookStatus::not_attempted);
  assert(reset.callback_count == 0);
  assert(reset.scene_probe_enabled == 0);
  assert(reset.scene_metadata_status == StoreUiSceneStatus::not_sampled);
  assert(reset.scene_samples == 0);
  assert(reset.scene_home_app == 0);
  assert(reset.scene_store_main == 0);
  assert(reset.last_scene.status == StoreUiSceneStatus::not_sampled);
  assert(!store_ui_scene_auto_latch_ready(reset, 12, 12));
  invalid_shape = auto_ready;
  invalid_shape.hook_status = StoreUiUpdateHookStatus::target_changed;
  assert(!store_ui_scene_auto_latch_ready(invalid_shape, 12, 12));
  invalid_shape = auto_ready;
  invalid_shape.scene_probe_enabled = 0;
  assert(!store_ui_scene_auto_latch_ready(invalid_shape, 12, 12));
  auto largest = scene_sample;
  largest.callback_count = StoreUiUpdateProbe::max_callback_count;
  largest.scene_samples = StoreUiUpdateProbe::max_callback_count;
  largest.scene_ok = StoreUiUpdateProbe::max_callback_count;
  largest.scene_store_app = StoreUiUpdateProbe::max_callback_count;
  largest.scene_home_app = StoreUiUpdateProbe::max_callback_count;
  largest.scene_other_app = StoreUiUpdateProbe::max_callback_count;
  largest.scene_modal_leaf = StoreUiUpdateProbe::max_callback_count;
  largest.scene_store_main = StoreUiUpdateProbe::max_callback_count;
  largest.scene_store_detail = StoreUiUpdateProbe::max_callback_count;
  largest.last_scene_ms = std::numeric_limits<std::uint64_t>::max();
  assert(homebrew_tab::store_ui_update_probe_report(
             std::numeric_limits<std::uint32_t>::max(),
             std::numeric_limits<std::uint64_t>::max(),
             std::numeric_limits<std::uint32_t>::max(),
             std::numeric_limits<std::uint64_t>::max(), largest, 3)
             .size() <= 1024);
}
