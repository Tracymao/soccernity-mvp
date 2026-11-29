// Figma "Admin — Talents — Weeks" (7501:101595).
import { Link } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { listTalentWeeks } from "../../api/talents";
import { useAsyncData } from "../content/adminContentShared";
import { SOURCE_LABELS, STATUS_LABELS, statusPill, weekLabel } from "./talentsShared";
import "../content/content.css";
import "./talents.css";

export default function TalentWeeksPage() {
  const { data, loading, error, reload } = useAsyncData(listTalentWeeks, []);

  return (
    <>
      <AdminPageHeader title="Talents" />
      <div className="ac-page ac-list-page">
        <p>Choose 10 clips for the homepage each week. Nothing goes public until you publish it.</p>
        {loading && <p className="ac-loading">Loading…</p>}
        {error && (
          <div className="tl-callout" role="alert">
            <p>Couldn&rsquo;t load this right now. Please try again.</p>
            <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" onClick={reload}>
              Try again
            </button>
          </div>
        )}
        {data && (
          <div className="ac-table">
            <div className="ac-table__row ac-table__row--head tl-weeks-row">
              <span>Week</span>
              <span>Source</span>
              <span>Status</span>
              <span>Slots filled</span>
              <span />
            </div>
            {data.weeks.map((week) => (
              <div className="ac-table__row tl-weeks-row" key={week.weekStart}>
                <span className="ac-cell--primary">{weekLabel(week)}</span>
                <span>{SOURCE_LABELS[week.source]}</span>
                <span>
                  <span className={statusPill(week.status)}>{STATUS_LABELS[week.status]}</span>
                </span>
                <span>
                  {week.filled} of {week.slots}
                </span>
                <span>
                  <Link className="ac-btn ac-btn--outline ac-btn--sm" to={`/talents/${week.weekStart}`}>
                    Open
                  </Link>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
