export default function TabError({ message, retrying, onRetry }: { message: string; retrying: boolean; onRetry: () => void }) {
  return (
    <p className="search-page__status search-page__status--error" role="alert">
      {message}
      <button type="button" className="search-page__retry" onClick={onRetry} disabled={retrying}>
        Try again
      </button>
    </p>
  );
}
