export function FullPageLoader({ message = 'Loading your workspace…' }: { message?: string }) {
  return <div className="full-page-loader" role="status" aria-live="polite"><span className="loader-mark" aria-hidden="true"><span className="loader-spark">✦</span><span className="loader-dot" /></span><span>{message}</span></div>;
}
