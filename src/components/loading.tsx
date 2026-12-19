export function FullPageLoader() {
  return (
    <div className="full-page-loader" aria-hidden="true">
      <span className="loader-mark" aria-hidden="true">
        <span className="loader-spark">✦</span>
        <span className="loader-dot" />
      </span>
    </div>
  );
}
