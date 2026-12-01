// The Competition tab's board (R119c): loading, error, nothing published, no placings, and the table.
import { SkeletonList } from "../../components/loading/Skeleton";
import { COMPETITION_RESULTS_COPY as copy } from "../competitions/competitionCopy";
import type { CompetitionType } from "../../api/competitions";
import CompetitionResultsTable from "./CompetitionResultsTable";
import type { useCompetitionBoard } from "./useCompetitionBoard";

export default function CompetitionBoard({
  board,
  type,
  clubFiltered,
  regionFiltered,
  myUserId,
}: {
  board: ReturnType<typeof useCompetitionBoard>;
  type: CompetitionType;
  clubFiltered: boolean;
  regionFiltered: boolean;
  myUserId: string | null;
}) {
  if (board.status === "error") {
    return (
      <div className="lb-status" role="alert">
        <p>{copy.error}</p>
        <button type="button" className="lb-load-more" onClick={board.retry}>
          {copy.retry}
        </button>
      </div>
    );
  }
  if (board.status === "loading") return <SkeletonList shape="rows" label={copy.loading} />;

  const { selected, rows } = board;
  const emptyCopy = regionFiltered
    ? clubFiltered
      ? copy.filtersEmpty
      : copy.regionEmpty
    : clubFiltered
      ? copy.clubEmpty
      : copy.noPlacings;
  if (!selected || rows.length === 0) {
    return (
      <p className="lb-status lb-status--inline" role="status">
        {!selected ? copy.nonePublished[type] : emptyCopy}
      </p>
    );
  }

  return (
    <>
      <CompetitionResultsTable rows={rows} metric={selected.metric} myUserId={myUserId} label={selected.name} />
      {board.nextCursor && (
        <button type="button" className="lb-load-more" onClick={board.loadMore} disabled={board.loadingMore}>
          {board.loadingMore ? copy.loadingMore : copy.showMore}
        </button>
      )}
      {board.moreFailed && (
        <p className="lb-status lb-status--inline" role="alert">
          {copy.showMoreError}
        </p>
      )}
    </>
  );
}
