import "./TryAgainButton.css";

// The one "Try again" for a load that failed: it runs the same load again.
export default function TryAgainButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="admin-try-again" onClick={onClick}>
      Try again
    </button>
  );
}
