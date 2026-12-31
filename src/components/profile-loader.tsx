import { Icon } from "./icons";

export function ProfileLoader() {
  return (
    <main className="auth-page">
      <div className="profile-loader" role="status" aria-live="polite">
        <div className="profile-loader-avatar"><Icon name="brand" size={24} /></div>
        <div>
          <p className="eyebrow">Getting things ready</p>
          <h1>Loading your profile</h1>
          <p>Bringing your workspace identity into view…</p>
        </div>
        <span className="profile-loader-dots" aria-hidden="true"><i /><i /><i /></span>
      </div>
    </main>
  );
}
