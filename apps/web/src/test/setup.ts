// B-246 -- vitest setup (vite.config.ts `test.setupFiles`). The session is
// module-level state (lib/session.ts, lib/silentRefresh.ts), so without a reset
// one test's sign-in would leak into the next test of the same file.
import { afterEach } from "vitest";
import { __resetSessionForTests, __setSessionChannelNameForTests } from "../lib/session";
import { __resetSilentRefreshForTests } from "../lib/silentRefresh";
import { __resetUnder18MemoryForTests, UNDER_18_STORAGE_KEY } from "../pages/signup/under18Memory";

// BroadcastChannel crosses worker threads, so give every test FILE its own channel.
__setSessionChannelNameForTests(`sn-session-test-${Math.random().toString(36).slice(2)}`);

afterEach(() => {
  __resetSessionForTests();
  __resetSilentRefreshForTests();
  // The sign-up age step keeps a 24-hour note in this browser; one test's under-18 entry must not reach the next.
  __resetUnder18MemoryForTests();
  if (typeof window !== "undefined") window.localStorage.removeItem(UNDER_18_STORAGE_KEY);
});
