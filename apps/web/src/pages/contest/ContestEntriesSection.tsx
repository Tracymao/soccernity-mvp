// "Entries so far" -- the Phase 1 entries list on the Contest page, shown in the `week_entries` state only
// (CH-H51, docs/contest-spec.md section 12 row 12.2; the Entries frames 2072:5584 / 5802:8655).
//
// Data: GET /contest/rounds/:id/entries, the same endpoint and the same entrant data the Voting page uses
// (public name only, never a real name; entries of blocked, inactive or not-yet-approved authors are already
// left out by the server). Newest first, paged with "Load more" exactly as the Voting list pages.
//
// WHAT IS DELIBERATELY NOT SHOWN: any view, like, comment or impression count, or anything that says how an
// entry is doing. Phase 1 ranks on engagement but the numbers stay private (spec 12; the page hides them).
// The response does carry the post's like and comment counts (the Voting page gets the same row); this
// component never reads them. No club is shown either: the entry view has no club field (the Voting list has
// none), and adding one is a server change flagged in the CH-H51 report.
//
// Each row is one link to the post (tap to open): a small thumbnail (a video's first frame, or the picture),
// the entrant's public name and the caption. Thumbnails are decorative; the link's name is the entrant's.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { getRoundEntries, type ContestEntryView } from "../../api/contest";
import { isVideoUrl } from "../../lib/media";
import LoadingState from "../../components/loading/LoadingState";
import "./ContestEntries.css";

interface Props {
  accessToken: string;
  roundId: string;
}

type LoadState = "loading" | "loaded" | "error";

export default function ContestEntriesSection({ accessToken, roundId }: Props) {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [entries, setEntries] = useState<ContestEntryView[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const page = await getRoundEntries(accessToken, roundId);
      setEntries(page.items);
      setCursor(page.nextCursor);
      setLoadState("loaded");
    } catch {
      setLoadState("error");
    }
  }, [accessToken, roundId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await getRoundEntries(accessToken, roundId, cursor);
      setEntries((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      // Leave the list as it is; the button stays so the person can try again.
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="contest-section" aria-labelledby="contest-entries-title">
      <h2 className="contest-section__title" id="contest-entries-title">
        Entries so far
      </h2>

      {loadState === "loading" ? (
        <LoadingState variant="inline" label="Loading the entries…" />
      ) : loadState === "error" ? (
        <p className="contest-section__body" role="alert">
          Couldn&rsquo;t load the entries. Please try again shortly.
        </p>
      ) : entries.length === 0 ? (
        <p className="contest-section__body" role="status">
          There are no entries yet.
        </p>
      ) : (
        <ul className="contest-entries">
          {entries.map((entry) => {
            const video = entry.post.mediaUrls.find(isVideoUrl);
            const image = !video ? entry.post.mediaUrls[0] : undefined;
            return (
              <li key={entry.entryId}>
                <Link to={`/posts/${entry.post.id}`} className="contest-entries__item">
                  <span className="contest-entries__thumb" aria-hidden="true">
                    {video ? (
                      <video src={`${video}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} />
                    ) : image ? (
                      <img src={image} alt="" loading="lazy" />
                    ) : null}
                  </span>
                  <span className="contest-entries__text">
                    <span className="contest-entries__name">{entry.entrant.publicName}</span>
                    {entry.post.contentText && (
                      <span className="contest-entries__caption">{entry.post.contentText}</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {loadState === "loaded" && cursor && (
        <button type="button" className="contest-cta" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </section>
  );
}
