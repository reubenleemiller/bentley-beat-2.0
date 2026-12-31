import { Icon } from "./icons";

export function FullPageLoader({ message = 'Loading your workspace…' }: { message?: string }) {
  return (
    <div className="full-page-loader" role="status" aria-live="polite">
      <div className="loader-skeleton" aria-hidden="true">
        <div className="loader-skeleton-header">
          <span className="loader-skeleton-block loader-skeleton-brand" />
          <span className="loader-skeleton-block loader-skeleton-action" />
        </div>
        <div className="loader-skeleton-layout">
          <aside className="loader-skeleton-sidebar">
            {Array.from({ length: 5 }, (_, index) => (
              <span
                className="loader-skeleton-block loader-skeleton-nav-item"
                key={index}
              />
            ))}
          </aside>
          <main className="loader-skeleton-content">
            <div className="loader-skeleton-title">
              <span className="loader-skeleton-block loader-skeleton-title-line" />
              <span className="loader-skeleton-block loader-skeleton-subtitle" />
            </div>
            <div className="loader-skeleton-cards">
              {Array.from({ length: 3 }, (_, index) => (
                <div className="loader-skeleton-block loader-skeleton-card" key={index}>
                  <span className="loader-skeleton-card-line" />
                  <span className="loader-skeleton-card-line" />
                  <span className="loader-skeleton-card-line loader-skeleton-card-line-short" />
                </div>
              ))}
            </div>
            <div className="loader-skeleton-block loader-skeleton-panel">
              <span className="loader-skeleton-panel-line" />
              <span className="loader-skeleton-panel-line" />
              <span className="loader-skeleton-panel-line" />
            </div>
          </main>
        </div>
      </div>
      <div className="loader-status">
        <span className="loader-mark" aria-hidden="true"><span className="loader-spark"><Icon name="brand" size={15} /></span><span className="loader-dot" /></span>
        <span>{message}</span>
      </div>
    </div>
  );
}
