#include "store_periodic_resident_reader.hpp"

#include <algorithm>
#include <utility>

namespace homebrew_tab {

std::size_t StorePeriodicResidentReader::index(StorePeriodicReadKind kind) {
  return static_cast<std::size_t>(kind);
}

StorePeriodicResidentReader::StorePeriodicResidentReader(StoreResidentIo &io)
    : io_(io) {
  // A ShellUI core on 10.20 faulted in the libc++ std::thread trampoline's
  // pthread_setspecific before run() began. Use the native pthread entry here.
  started_ = pthread_create(&thread_, nullptr, &thread_entry, this) == 0;
}

StorePeriodicResidentReader::~StorePeriodicResidentReader() {
  {
    std::lock_guard<std::mutex> lock(mutex_);
    stop_ = true;
    pending_.clear();
    completed_.clear();
  }
  changed_.notify_one();
  if (started_) (void)pthread_join(thread_, nullptr);
}

void *StorePeriodicResidentReader::thread_entry(void *self) noexcept {
  static_cast<StorePeriodicResidentReader *>(self)->run();
  return nullptr;
}

bool StorePeriodicResidentReader::request(StorePeriodicReadKind kind) {
  const auto slot = index(kind);
  if (!started_ || slot >= kinds) return false;
  {
    std::lock_guard<std::mutex> lock(mutex_);
    if (stop_ || outstanding_[slot]) return false;
    outstanding_[slot] = true;
    pending_.push_back({kind, generation_});
    std::stable_sort(pending_.begin(), pending_.end(),
        [](const Request &a, const Request &b) {
          return index(a.kind) < index(b.kind);
        });
  }
  changed_.notify_one();
  return true;
}

bool StorePeriodicResidentReader::take(StorePeriodicReadResult &result) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (completed_.empty()) return false;
  result = std::move(completed_.front());
  outstanding_[index(result.kind)] = false;
  completed_.pop_front();
  return true;
}

void StorePeriodicResidentReader::advance_generation() {
  std::lock_guard<std::mutex> lock(mutex_);
  ++generation_;
  if (!generation_) generation_ = 1;
  pending_.clear();
  completed_.clear();
  outstanding_.fill(false);
}

void StorePeriodicResidentReader::run() {
  for (;;) {
    Request request{};
    {
      std::unique_lock<std::mutex> lock(mutex_);
      changed_.wait(lock, [this] { return stop_ || !pending_.empty(); });
      if (stop_) return;
      request = pending_.front();
      pending_.erase(pending_.begin());
    }
    StorePeriodicReadResult result;
    result.kind = request.kind;
    switch (request.kind) {
    case StorePeriodicReadKind::account:
      result.account = fetch_store_account_state(io_);
      break;
    case StorePeriodicReadKind::projection:
      result.projection = fetch_store_safe_projection(io_);
      break;
    case StorePeriodicReadKind::queue:
      result.queue = fetch_store_queue(io_);
      break;
    case StorePeriodicReadKind::saved:
      result.saved = fetch_store_saved(io_);
      break;
    case StorePeriodicReadKind::status:
      result.status = fetch_store_resident_status(io_);
      break;
    }
    result.completed_at = std::chrono::steady_clock::now();
    std::lock_guard<std::mutex> lock(mutex_);
    if (!stop_ && request.generation == generation_)
      completed_.push_back(std::move(result));
  }
}

} // namespace homebrew_tab
