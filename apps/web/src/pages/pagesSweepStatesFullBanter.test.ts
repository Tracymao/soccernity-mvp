// @vitest-environment node
import { afterAll, describe, it } from "vitest";
import {
  ADE_ID,
  ENABLED,
  KEMI_ID,
  ME,
  ME_ID,
  POST_AT,
  SIGNED_OUT,
  author,
  closeBrowser,
  del,
  fail,
  get,
  hold,
  mkPost,
  ok,
  page,
  patch,
  post,
  runAll,
  type Mock,
  type Page,
  type Resp,
  type StateDef,
} from "./pagesSweepStatesFullHarness";

// FA-1: Bants, club and community group states with no picture before. All names are made up.
// Run (from apps/web, dev server on 5199):
// SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullBanter.test.ts

const click = (name: string | RegExp) => async (pg: Page) => {
  await pg.getByRole("button", typeof name === "string" ? { name, exact: true } : { name }).first().click();
};
const tab = (name: string | RegExp) => async (pg: Page) => {
  await pg.getByRole("tab", { name }).first().click();
};
const menuItem = (name: string) => async (pg: Page) => {
  await pg.getByRole("menuitem", { name }).click();
};
const steps = (...fns: ((pg: Page) => Promise<void>)[]) => async (pg: Page) => {
  for (const f of fns) await f(pg);
};
const fillIn = (label: string | RegExp, value: string) => async (pg: Page) => {
  await pg.getByLabel(label).first().fill(value);
};
const next = (req: { url: URL }) => Boolean(req.url.searchParams.get("cursor"));

const REFUSE = (code: string): Resp => ({ status: 403, json: { code, message: "Not allowed yet." } });
const VERIFY = REFUSE("email_verification_required");
const CONSENT = REFUSE("guardian_consent_pending");
const UNDER16 = REFUSE("under_16_restricted");
const PROFILE = get(`/users/${ME_ID}`, ok({ ...ME, followerCount: 128, followingCount: 76 }));

// ---------- Bants list ----------
const room = (n: number, name: string, joined = false, over: Record<string, unknown> = {}) => ({
  id: `room-${n}`,
  name,
  scopeType: "league",
  createdBy: KEMI_ID,
  status: "active",
  createdAt: POST_AT,
  memberCount: 18 + n,
  joined,
  description: "Match-day chat for the Sunday league.",
  topics: [],
  ...over,
});
const ROOMS = [room(1, "Sunday League Chat", true), room(2, "Lagos Lions Fans"), room(3, "Left Backs United", false, { status: "inactive" })];
const rooms = (items: unknown[] = ROOMS, cursor: string | null = null) => get("/banter-rooms", ok(page(items, cursor)));
const myRooms = (items: unknown[] = [ROOMS[0]]) => get("/banter-rooms/mine", ok(page(items)));
const B = "/banter";
const bantsShell = (extra: Mock[] = []): Mock[] => [...extra, PROFILE, rooms(), myRooms()];
const openFilters = click(/^Filters/);
const openCreate = click("Create a room");
const titleRoom = fillIn("Title", "Sunday Night Debate");
const joinedClubs = (items: unknown[]) => get("/clubs/joined", ok({ items }));
const CLUB = { id: "club-1", name: "Lagos Lions", league: "Sunday League Division 1", country: "Nigeria", logoUrl: null, memberCount: 120, joined: true };
const clubScope = async (pg: Page) => {
  await pg.getByLabel("Scope").selectOption({ label: "Club" });
};

const list: StateDef[] = [
  { state: "banter-signed-out", route: B, ready: "Log in to join the conversation on Bants.", mocks: [SIGNED_OUT] },
  { state: "banter-loading", route: B, ready: "Banter Rooms", mocks: [PROFILE, get("/banter-rooms", hold), myRooms()], after: "Loading rooms…" },
  { state: "banter-error", route: B, ready: /load rooms/, mocks: [PROFILE, get("/banter-rooms", fail()), myRooms()] },
  { state: "banter-under-16", route: B, ready: /available for your account yet/, mocks: [PROFILE, get("/banter-rooms", UNDER16), get("/banter-rooms/mine", UNDER16)] },
  { state: "banter-my-bants", route: B, ready: "Lagos Lions Fans", mocks: bantsShell(), act: tab(/My Bants/) },
  { state: "banter-my-bants-empty", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([myRooms([])]), act: tab(/My Bants/), after: /joined any rooms yet/ },
  { state: "banter-load-more", route: B, ready: "Load more", mocks: bantsShell([rooms(ROOMS, "c2")]) },
  { state: "banter-load-more-busy", route: B, ready: "Load more", mocks: bantsShell([get("/banter-rooms", (r) => (next(r) ? hold : ok(page(ROOMS, "c2"))))]), act: click("Load more"), after: "Loading…" },
  { state: "banter-load-more-error", route: B, ready: "Load more", mocks: bantsShell([get("/banter-rooms", (r) => (next(r) ? fail() : ok(page(ROOMS, "c2"))))]), act: click("Load more"), after: /Couldn.t load (more )?rooms/ },
  { state: "banter-join-busy", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([post("/banter-rooms/room-2/join", hold)]), act: click(/^Join( Lagos Lions Fans)?$/), after: "Joining…" },
  { state: "banter-leave-busy", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([del("/banter-rooms/room-1/join", hold)]), act: click(/^Leave( Sunday League Chat)?$/), after: "Leaving…" },
  { state: "banter-join-error", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([post("/banter-rooms/room-2/join", fail(500, "Couldn't join that room."))]), act: click(/^Join( Lagos Lions Fans)?$/), after: /join that room/ },
  { state: "banter-join-refused", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([post("/banter-rooms/room-2/join", VERIFY)]), act: click(/^Join( Lagos Lions Fans)?$/), after: /Verify your email to join rooms/ },
  { state: "banter-report-room", route: B, ready: "Lagos Lions Fans", mocks: bantsShell(), act: click(/^Report/), after: "Report this room", viewportOnly: true },
  { state: "banter-profile-card-loading", route: B, ready: "Lagos Lions Fans", mocks: [get(`/users/${ME_ID}`, hold), rooms(), myRooms()] },
  { state: "banter-profile-card-error", route: B, ready: /load your profile/, mocks: [get(`/users/${ME_ID}`, fail()), rooms(), myRooms()] },
  { state: "banter-filters", route: B, ready: "Lagos Lions Fans", mocks: bantsShell(), act: openFilters, after: "Clear all", viewportOnly: true },
  { state: "banter-filters-selected", route: B, ready: "Lagos Lions Fans", mocks: bantsShell(), act: steps(openFilters, click("Club"), fillIn("From", "2026-11-01"), fillIn("To", "2026-12-01"), fillIn("Tag", "lions")), viewportOnly: true },
  { state: "banter-filters-date-error", route: B, ready: "Lagos Lions Fans", mocks: bantsShell(), act: steps(openFilters, fillIn("From", "2026-12-10"), fillIn("To", "2026-12-01")), after: /must be on or before/, viewportOnly: true },
  { state: "banter-filtered-results", route: B, ready: "Lagos Lions Fans", mocks: bantsShell(), act: steps(openFilters, click("Club"), async (pg) => { await pg.getByLabel("Search rooms", { exact: true }).fill("lions"); }, click("Search")), after: /Result showing for/ },
  { state: "banter-create-dialog", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([CLUB])]), act: openCreate, after: "Create a topic", viewportOnly: true },
  { state: "banter-create-dialog-filled", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([CLUB])]), act: steps(openCreate, titleRoom, fillIn("Description (optional)", "Talk through the weekend's games.")), viewportOnly: true },
  { state: "banter-create-dialog-club-scope", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([CLUB])]), act: steps(openCreate, clubScope), viewportOnly: true },
  { state: "banter-create-dialog-checking-clubs", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([get("/clubs/joined", hold)]), act: openCreate, after: /Checking your club memberships/, viewportOnly: true },
  { state: "banter-create-dialog-no-clubs", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([])]), act: openCreate, after: /Join a club to create one/, viewportOnly: true },
  { state: "banter-create-dialog-clubs-error", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([get("/clubs/joined", fail())]), act: openCreate, after: /check your club memberships, so/, viewportOnly: true },
  { state: "banter-create-dialog-emoji", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([CLUB])]), act: steps(openCreate, titleRoom, click("Emoji")), viewportOnly: true },
  { state: "banter-create-dialog-creating", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([CLUB]), post("/banter-rooms", hold)]), act: steps(openCreate, titleRoom, click("Post")), after: "Creating…", viewportOnly: true },
  { state: "banter-create-dialog-error", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([CLUB]), post("/banter-rooms", fail(409, "A room with that name already exists."))]), act: steps(openCreate, titleRoom, click("Post")), after: "A room with that name already exists.", viewportOnly: true },
  { state: "banter-create-dialog-refused", route: B, ready: "Lagos Lions Fans", mocks: bantsShell([joinedClubs([CLUB]), post("/banter-rooms", VERIFY)]), act: steps(openCreate, titleRoom, click("Post")), after: /Verify your email to create a room/, viewportOnly: true },
];

// ---------- Bants room ----------
const R = "/banter/room-1";
const TOPICS = [{ id: "t-1", name: "Transfer window" }, { id: "t-2", name: "Matchday" }];
const theRoom = (over: Record<string, unknown> = {}) => get("/banter-rooms/room-1", ok(room(1, "Sunday League Chat", false, over)));
const bant = mkPost(70, { id: "post-b1", authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Who is playing left back on Sunday?", banterRoomId: "room-1" });
const feed = (items: unknown[] = [bant], cursor: string | null = null) => get("/banter-rooms/room-1/posts", ok(page(items, cursor)));
const roomShell = (extra: Mock[] = [], over: Record<string, unknown> = {}): Mock[] => [...extra, theRoom(over), feed()];
const creator = (extra: Mock[] = [], over: Record<string, unknown> = {}): Mock[] => roomShell(extra, { createdBy: ME_ID, topics: TOPICS, ...over });
const typeInRoom = async (pg: Page) => {
  await pg.getByPlaceholder("Say something to Sunday League Chat…").fill("Count me in for Sunday.");
};
const sendPost = steps(typeInRoom, click("Post"));
const roomMenu = click("Room menu");
const allTopics = (items: unknown[], cursor: string | null = null) => get("/banter-rooms/topics", ok(page(items, cursor)));
const EXISTING = ["Derby day", "Referees", "Boots", "Set pieces", "Fitness", "Goalkeeping"].map((name, i) => ({ id: `x-${i}`, name }));
const openTopics = click("Add topic");
const pick = (...names: string[]) => async (pg: Page) => {
  for (const n of names) await pg.getByRole("button", { name: new RegExp(`${n}$`) }).click();
};
const addTopic = async (pg: Page) => {
  await pg.locator("button.banter-modal__primary").click();
};

const roomPage: StateDef[] = [
  { state: "banter-room-signed-out", route: R, ready: "Log in to view this room.", mocks: [SIGNED_OUT] },
  { state: "banter-room-loading", route: R, ready: "Soccernity", mocks: [get("/banter-rooms/room-1", hold)], after: "Loading room…" },
  { state: "banter-room-not-found", route: R, ready: /Room not found/, mocks: [get("/banter-rooms/room-1", fail(404, "Not found")), feed([])] },
  { state: "banter-room-error", route: R, ready: /load this room/, mocks: [get("/banter-rooms/room-1", fail()), feed([])] },
  { state: "banter-room-under-16", route: R, ready: /available for your account yet/, mocks: [get("/banter-rooms/room-1", UNDER16), get("/banter-rooms/room-1/posts", UNDER16)] },
  { state: "banter-room-not-joined", route: R, ready: "Add to My Bants", mocks: roomShell([], { topics: TOPICS }) },
  { state: "banter-room-inactive", route: R, ready: "Inactive", mocks: roomShell([], { status: "inactive" }) },
  { state: "banter-room-adding", route: R, ready: "Add to My Bants", mocks: roomShell([post("/banter-rooms/room-1/join", hold)]), act: click("Add to My Bants"), after: "Adding…" },
  { state: "banter-room-removing", route: R, ready: "In My Bants", mocks: roomShell([del("/banter-rooms/room-1/join", hold)], { joined: true }), act: click("In My Bants"), after: "Removing…" },
  { state: "banter-room-add-error", route: R, ready: "Add to My Bants", mocks: roomShell([post("/banter-rooms/room-1/join", fail(500, "Couldn't add this room to My Bants."))]), act: click("Add to My Bants"), after: /add this room to My Bants/ },
  { state: "banter-room-add-refused", route: R, ready: "Add to My Bants", mocks: roomShell([post("/banter-rooms/room-1/join", VERIFY)]), act: click("Add to My Bants"), after: /Verify your email to add rooms/ },
  { state: "banter-room-feed-loading", route: R, ready: "Room feed", mocks: [theRoom(), get("/banter-rooms/room-1/posts", hold)], after: "Loading posts…" },
  { state: "banter-room-feed-error", route: R, ready: /load this room.s posts/, mocks: [theRoom(), get("/banter-rooms/room-1/posts", fail())] },
  { state: "banter-room-feed-empty", route: R, ready: "No posts in this room yet.", mocks: [theRoom(), feed([])] },
  { state: "banter-room-feed-load-more-busy", route: R, ready: "Load more posts", mocks: [theRoom(), get("/banter-rooms/room-1/posts", (r) => (next(r) ? hold : ok(page([bant], "c2"))))], act: click("Load more posts"), after: "Loading…" },
  { state: "banter-room-post-typed", route: R, ready: "Room feed", mocks: roomShell(), act: typeInRoom },
  { state: "banter-room-posting", route: R, ready: "Room feed", mocks: roomShell([post("/banter-rooms/room-1/posts", hold)]), act: sendPost, after: "Posting…" },
  { state: "banter-room-post-error", route: R, ready: "Room feed", mocks: roomShell([post("/banter-rooms/room-1/posts", fail(500, "Couldn't post in this room."))]), act: sendPost, after: /post in this room/ },
  { state: "banter-room-post-refused", route: R, ready: "Room feed", mocks: roomShell([post("/banter-rooms/room-1/posts", VERIFY)]), act: sendPost, after: /Verify your email to post in this room/ },
  { state: "banter-room-creator", route: R, ready: "Transfer window", mocks: creator() },
  { state: "banter-room-menu", route: R, ready: "Transfer window", mocks: creator(), act: roomMenu, viewportOnly: true },
  { state: "banter-room-deactivate-dialog", route: R, ready: "Transfer window", mocks: creator(), act: steps(roomMenu, menuItem("Deactivate room")), after: "Deactivate this room?", viewportOnly: true },
  { state: "banter-room-deactivating", route: R, ready: "Transfer window", mocks: creator([patch("/banter-rooms/room-1/status", hold)]), act: steps(roomMenu, menuItem("Deactivate room"), click("Deactivate room")), after: "Deactivating…", viewportOnly: true },
  { state: "banter-room-deactivate-error", route: R, ready: "Transfer window", mocks: creator([patch("/banter-rooms/room-1/status", fail())]), act: steps(roomMenu, menuItem("Deactivate room"), click("Deactivate room")), after: "Try again", viewportOnly: true },
  { state: "banter-room-menu-reactivate", route: R, ready: "Transfer window", mocks: creator([], { status: "inactive" }), act: roomMenu, viewportOnly: true },
  { state: "banter-room-reactivating", route: R, ready: "Transfer window", mocks: creator([patch("/banter-rooms/room-1/status", hold)], { status: "inactive" }), act: steps(roomMenu, menuItem("Reactivate room")), after: "Reactivating…", viewportOnly: true },
  { state: "banter-room-reactivate-error", route: R, ready: "Transfer window", mocks: creator([patch("/banter-rooms/room-1/status", { abort: true })], { status: "inactive" }), act: steps(roomMenu, menuItem("Reactivate room")), after: /change the room status|reach the/ },
  { state: "banter-room-topics-empty", route: R, ready: "No topics yet.", mocks: creator([], { topics: [] }) },
  { state: "banter-room-topic-removing", route: R, ready: "Transfer window", mocks: creator([del("/banter-rooms/room-1/topics/t-1", hold)]), act: click("Remove Transfer window") },
  { state: "banter-room-topic-remove-error", route: R, ready: "Transfer window", mocks: creator([del("/banter-rooms/room-1/topics/t-1", fail())]), act: click("Remove Transfer window"), after: /remove the topic/ },
  { state: "banter-add-topics", route: R, ready: "Transfer window", mocks: creator([allTopics(EXISTING, "c2")]), act: openTopics, after: "Goalkeeping", viewportOnly: true },
  { state: "banter-add-topics-loading", route: R, ready: "Transfer window", mocks: creator([get("/banter-rooms/topics", hold)]), act: openTopics, after: "Add topics", viewportOnly: true },
  { state: "banter-add-topics-load-error", route: R, ready: "Transfer window", mocks: creator([get("/banter-rooms/topics", fail())]), act: openTopics, after: /load existing topics/, viewportOnly: true },
  { state: "banter-add-topics-none", route: R, ready: "Transfer window", mocks: creator([allTopics([])]), act: openTopics, after: "No other topics to pick from yet.", viewportOnly: true },
  { state: "banter-add-topics-selected", route: R, ready: "Transfer window", mocks: creator([allTopics(EXISTING)]), act: steps(openTopics, pick("Derby day", "Boots")), after: "Add 2 topics", viewportOnly: true },
  { state: "banter-add-topics-full", route: R, ready: "Transfer window", mocks: creator([allTopics(EXISTING)]), act: steps(openTopics, pick("Derby day", "Referees", "Boots", "Set pieces", "Fitness")), after: "Add 5 topics", viewportOnly: true },
  { state: "banter-add-topics-rule-error", route: R, ready: "Transfer window", mocks: creator([allTopics(EXISTING)]), act: steps(openTopics, async (pg) => { await pg.getByPlaceholder("Type a topic, for example Transfer window").fill("a"); }), after: /2 to 60 characters\./, viewportOnly: true },
  { state: "banter-add-topics-adding", route: R, ready: "Transfer window", mocks: creator([allTopics(EXISTING), post("/banter-rooms/room-1/topics", hold)]), act: steps(openTopics, pick("Derby day"), addTopic), after: "Adding…", viewportOnly: true },
  { state: "banter-add-topics-save-error", route: R, ready: "Transfer window", mocks: creator([allTopics(EXISTING), post("/banter-rooms/room-1/topics", { abort: true })]), act: steps(openTopics, pick("Derby day"), addTopic), after: /add the topic|reach the/, viewportOnly: true },
];

// ---------- clubs ----------
const clubItem = (n: number, name: string, joined = false, over: Record<string, unknown> = {}) => ({ id: `club-${n}`, name, league: `Sunday League Division ${n}`, country: "Nigeria", logoUrl: null, memberCount: 120 + (n - 1) * 37, joined, ...over });
const CLUBS = [clubItem(1, "Riverside FC"), clubItem(2, "Northgate Rovers", true), clubItem(3, "Harbour Town")];
const clubs = (items: unknown[] = CLUBS, cursor: string | null = null) => get("/clubs", ok(page(items, cursor)));
const C = "/clubs";
const FAN = "/clubs/club-1";
const theClub = (over: Record<string, unknown> = {}) => get("/clubs/club-1", ok({ ...clubItem(1, "Riverside FC"), ...over }));
const clubPost = mkPost(80, { id: "post-c1", authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Great win on Saturday. See you all at training.", clubPageId: "club-1" });
const clubFeed = (items: unknown[] = [clubPost], cursor: string | null = null) => get("/clubs/club-1/feed", ok(page(items, cursor)));
const MEMBERS = [
  { id: ADE_ID, publicName: "ade_b", isFollowing: false },
  { id: KEMI_ID, publicName: "kemi_gk", isFollowing: true },
  { id: "u-asked", publicName: "tolu_wing", isFollowing: false, followRequested: true },
];
const clubMembers = (items: unknown[] = MEMBERS, cursor: string | null = null) => get("/clubs/club-1/members", ok(page(items, cursor)));
const fan = (extra: Mock[] = [], over: Record<string, unknown> = {}): Mock[] => [...extra, theClub(over), clubFeed(), clubMembers()];
const FOLLOW = /^\/(users|follows)\/.+/;

const clubStates: StateDef[] = [
  { state: "clubs-signed-out", route: C, ready: "Log in to browse clubs.", mocks: [SIGNED_OUT] },
  { state: "clubs-load-more", route: C, ready: "Load more", mocks: [clubs(CLUBS, "c2")] },
  { state: "clubs-load-more-busy", route: C, ready: "Load more", mocks: [get("/clubs", (r) => (next(r) ? hold : ok(page(CLUBS, "c2"))))], act: click("Load more"), after: "Loading…" },
  { state: "clubs-load-more-error", route: C, ready: "Load more", mocks: [get("/clubs", (r) => (next(r) ? fail() : ok(page(CLUBS, "c2"))))], act: click("Load more"), after: /Couldn.t load (more )?clubs/ },
  { state: "clubs-join-busy", route: C, ready: "Riverside FC", mocks: [clubs(), post("/clubs/club-1/join", hold)], act: click(/^Join( Riverside FC)?$/), after: "Joining…" },
  { state: "clubs-leave-busy", route: C, ready: "Riverside FC", mocks: [clubs(), del("/clubs/club-2/join", hold)], act: click(/^Leave( Northgate Rovers)?$/), after: "Leaving…" },
  { state: "clubs-join-error", route: C, ready: "Riverside FC", mocks: [clubs(), post("/clubs/club-1/join", fail(500, "Couldn't join that club."))], act: click(/^Join( Riverside FC)?$/), after: /join that club/ },
  { state: "club-fan-page-signed-out", route: FAN, ready: "Log in to view this club.", mocks: [SIGNED_OUT] },
  { state: "club-fan-page-loading", route: FAN, ready: "Soccernity", mocks: [get("/clubs/club-1", hold)], after: "Loading club…" },
  { state: "club-fan-page-disabled", route: FAN, ready: /isn.t available right now/, mocks: fan([], { disabled: true }) },
  { state: "club-fan-page-posts", route: FAN, ready: "Great win on Saturday.", mocks: fan([], { joined: true }) },
  { state: "club-fan-page-join-busy", route: FAN, ready: "Great win on Saturday.", mocks: fan([post("/clubs/club-1/join", hold)]), act: click(/^Join( Riverside FC)?$/), after: "Joining…" },
  { state: "club-fan-page-join-error", route: FAN, ready: "Great win on Saturday.", mocks: fan([post("/clubs/club-1/join", fail(500, "Couldn't join that club."))]), act: click(/^Join( Riverside FC)?$/), after: /join that club/ },
  { state: "club-fan-page-feed-loading", route: FAN, ready: "Club feed", mocks: fan([get("/clubs/club-1/feed", hold)]), after: "Loading posts…" },
  { state: "club-fan-page-feed-empty", route: FAN, ready: /No posts in this club.s feed yet/, mocks: fan([clubFeed([])]) },
  { state: "club-fan-page-feed-load-more-busy", route: FAN, ready: "Load more posts", mocks: fan([get("/clubs/club-1/feed", (r) => (next(r) ? hold : ok(page([clubPost], "c2"))))]), act: click("Load more posts"), after: "Loading…" },
  { state: "club-fan-page-members-loading", route: FAN, ready: "Great win on Saturday.", mocks: fan([get("/clubs/club-1/members", hold)]), after: "Loading members…" },
  { state: "club-fan-page-members-error", route: FAN, ready: /load this club.s members/, mocks: fan([get("/clubs/club-1/members", fail())]) },
  { state: "club-fan-page-members-only", route: FAN, ready: "Join this club to see its members.", mocks: fan([get("/clubs/club-1/members", REFUSE("club_members_only"))]) },
  { state: "club-fan-page-members-empty", route: FAN, ready: "No members to show yet.", mocks: fan([clubMembers([])]) },
  { state: "club-fan-page-members-load-more-busy", route: FAN, ready: "Load more members", mocks: fan([get("/clubs/club-1/members", (r) => (next(r) ? hold : ok(page(MEMBERS, "c2"))))]), act: click("Load more members"), after: "Loading…" },
  { state: "club-fan-page-follow-busy", route: FAN, ready: "kemi_gk", mocks: fan([post(FOLLOW, hold)]), act: click(/^Follow( ade_b)?$/) },
  { state: "club-fan-page-follow-error", route: FAN, ready: "kemi_gk", mocks: fan([post(FOLLOW, fail(429, "You're following people too quickly. Please wait a little and try again."))]), act: click(/^Follow( ade_b)?$/), after: /too quickly/ },
];

// ---------- community groups ----------
const grp = (n: number, name: string, over: Record<string, unknown> = {}) => ({ id: `group-${n}`, name, city: null, positionPlayed: null, careerTrack: null, createdById: KEMI_ID, memberCount: 12 + n, createdAt: POST_AT, joined: false, ...over });
const GROUPS = [grp(1, "Lagos Mainland Ballers", { city: "Lagos", joined: true }), grp(2, "Strikers Only", { positionPlayed: "Striker" }), grp(3, "Future Coaches", { careerTrack: "Coaching" })];
const groups = (items: unknown[] = GROUPS, cursor: string | null = null) => get("/community-groups", ok(page(items, cursor)));
const G = "/groups";
const filtered = get("/community-groups", (r) => ok(page(["city", "positionPlayed", "careerTrack", "q"].some((k) => r.url.searchParams.get(k)) ? [] : GROUPS)));
const city = fillIn("1 · City", "Enugu");
const position = fillIn("2 · Position played", "Keeper");
const pressEnter = async (pg: Page) => {
  await pg.keyboard.press("Enter");
};
const groupList: StateDef[] = [
  { state: "community-groups-signed-out", route: G, ready: "Log in to browse Community Groups.", mocks: [SIGNED_OUT] },
  { state: "community-groups-list", route: G, ready: "Future Coaches", mocks: [groups()] },
  { state: "community-groups-loading", route: G, ready: "Community Groups", mocks: [get("/community-groups", hold)], after: "Loading groups…" },
  { state: "community-groups-error", route: G, ready: /load groups/, mocks: [get("/community-groups", fail())] },
  { state: "community-groups-empty", route: G, ready: "No groups yet.", mocks: [groups([])] },
  { state: "community-groups-filtered", route: G, ready: "Future Coaches", mocks: [groups()], act: steps(fillIn("1 · City", "Lagos"), pressEnter), after: "Reset filters" },
  { state: "community-groups-empty-one-filter", route: G, ready: "Future Coaches", mocks: [filtered], act: steps(city, pressEnter), after: /No groups in Enugu yet/ },
  { state: "community-groups-empty-filters", route: G, ready: "Future Coaches", mocks: [filtered], act: steps(city, position, pressEnter), after: "No groups match those filters" },
  { state: "community-groups-empty-name", route: G, ready: "Future Coaches", mocks: [filtered], act: steps(fillIn("Search groups by name", "zzzz"), pressEnter), after: "No groups match that name." },
  { state: "community-groups-load-more", route: G, ready: "Load more", mocks: [groups(GROUPS, "c2")] },
  { state: "community-groups-load-more-busy", route: G, ready: "Load more", mocks: [get("/community-groups", (r) => (next(r) ? hold : ok(page(GROUPS, "c2"))))], act: click("Load more"), after: "Loading…" },
  { state: "community-groups-load-more-error", route: G, ready: "Load more", mocks: [get("/community-groups", (r) => (next(r) ? fail() : ok(page(GROUPS, "c2"))))], act: click("Load more"), after: /Couldn.t load (more )?groups/ },
];

const NEW = "/groups/new";
const fillGroup = steps(fillIn("Group name", "Lagos Mainland Ballers"), async (pg: Page) => {
  await pg.locator("#cg-value").fill("Lagos");
});
const createGroup = steps(fillGroup, click("Create group"));
const radio = (name: string) => async (pg: Page) => {
  await pg.getByRole("radio", { name }).click();
};
const createStates: StateDef[] = [
  { state: "community-group-create-signed-out", route: NEW, ready: "Log in to create a group.", mocks: [SIGNED_OUT] },
  { state: "community-group-create-form", route: NEW, ready: "Create group" },
  { state: "community-group-create-position", route: NEW, ready: "Create group", act: radio("Position") },
  { state: "community-group-create-career", route: NEW, ready: "Create group", act: radio("Career track") },
  { state: "community-group-create-filled", route: NEW, ready: "Create group", act: fillGroup },
  { state: "community-group-create-busy", route: NEW, ready: "Create group", mocks: [post("/community-groups", hold)], act: createGroup, after: "Creating…" },
  { state: "community-group-create-error", route: NEW, ready: "Create group", mocks: [post("/community-groups", fail(500, "Couldn't create that group."))], act: createGroup, after: /create that group/ },
  { state: "community-group-create-consent-error", route: NEW, ready: "Create group", mocks: [post("/community-groups", CONSENT)], act: createGroup, after: /create a group yet/ },
  { state: "community-group-create-refused", route: NEW, ready: "Create group", mocks: [post("/community-groups", VERIFY)], act: createGroup, after: /Verify your email to create a group/ },
];

const GP = "/groups/group-1";
const theGroup = (over: Record<string, unknown> = {}) => get("/community-groups/group-1", ok({ ...grp(1, "Lagos Mainland Ballers", { city: "Lagos" }), ...over }));
const groupMembers = (items: unknown[] = MEMBERS, cursor: string | null = null) => get("/community-groups/group-1/members", ok(page(items, cursor)));
const gp = (extra: Mock[] = [], over: Record<string, unknown> = {}): Mock[] => [...extra, theGroup(over), groupMembers()];
const JOIN = "/community-groups/group-1/join";
const join = click("Join group");
const groupPage: StateDef[] = [
  { state: "community-group-signed-out", route: GP, ready: "Log in to view this group.", mocks: [SIGNED_OUT] },
  { state: "community-group-loading", route: GP, ready: "Soccernity", mocks: [get("/community-groups/group-1", hold)], after: "Loading group…" },
  { state: "community-group-not-found", route: GP, ready: /Group not found/, mocks: [get("/community-groups/group-1", fail(404, "Not found"))] },
  { state: "community-group-error", route: GP, ready: /load this group/, mocks: [get("/community-groups/group-1", fail())] },
  { state: "community-group-page", route: GP, ready: "kemi_gk", mocks: gp() },
  { state: "community-group-joined", route: GP, ready: "Leave group", mocks: gp([], { joined: true }) },
  { state: "community-group-join-busy", route: GP, ready: "kemi_gk", mocks: gp([post(JOIN, hold)]), act: join, after: "Joining…" },
  { state: "community-group-leave-busy", route: GP, ready: "Leave group", mocks: gp([del(JOIN, hold)], { joined: true }), act: click("Leave group"), after: "Leaving…" },
  { state: "community-group-join-error", route: GP, ready: "kemi_gk", mocks: gp([post(JOIN, fail(500, "Couldn't join that group."))]), act: join, after: /join that group/ },
  { state: "community-group-join-consent-error", route: GP, ready: "kemi_gk", mocks: gp([post(JOIN, CONSENT)]), act: join, after: /Check your consent status/ },
  { state: "community-group-join-refused", route: GP, ready: "kemi_gk", mocks: gp([post(JOIN, VERIFY)]), act: join, after: /Verify your email to join groups/ },
  { state: "community-group-members-loading", route: GP, ready: "Lagos Mainland Ballers", mocks: gp([get("/community-groups/group-1/members", hold)]), after: "Loading members…" },
  { state: "community-group-members-error", route: GP, ready: /load this group.s members/, mocks: gp([get("/community-groups/group-1/members", fail())]) },
  { state: "community-group-members-only", route: GP, ready: "Join this group to see its members.", mocks: gp([get("/community-groups/group-1/members", REFUSE("group_members_only"))]) },
  { state: "community-group-members-empty", route: GP, ready: "No members to show yet.", mocks: gp([groupMembers([])]) },
  { state: "community-group-members-load-more-busy", route: GP, ready: "Load more members", mocks: gp([get("/community-groups/group-1/members", (r) => (next(r) ? hold : ok(page(MEMBERS, "c2"))))]), act: click("Load more members"), after: "Loading…" },
  { state: "community-group-follow-busy", route: GP, ready: "kemi_gk", mocks: gp([post(FOLLOW, hold)]), act: click(/^Follow( ade_b)?$/) },
  { state: "community-group-follow-error", route: GP, ready: "kemi_gk", mocks: gp([post(FOLLOW, fail(429, "You're following people too quickly. Please wait a little and try again."))]), act: click(/^Follow( ade_b)?$/), after: /too quickly/ },
];

const defs: StateDef[] = [...list, ...roomPage, ...clubStates, ...groupList, ...createStates, ...groupPage];

// A click can leave the page scrolled, which draws the fixed header and skip link over the middle of a full-page
// picture, so go back to the top once the state is on screen.
const settle = (d: StateDef): StateDef => {
  const act = d.act;
  if (!act || d.viewportOnly) return d;
  return {
    ...d,
    act: async (pg) => {
      await act(pg);
      if (d.after) await pg.getByText(d.after).first().waitFor({ state: "visible", timeout: 15000 });
      else await pg.waitForTimeout(200);
      await pg.evaluate("window.scrollTo(0, 0)");
    },
  };
};

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});

(ENABLED ? describe : describe.skip)("FA-1 bants, clubs and groups", () => {
  it("takes the states", () => runAll(defs.map(settle)), 7200000);
});
