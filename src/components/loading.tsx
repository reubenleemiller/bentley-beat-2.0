import { Spinner } from './icons';

export function FullPageLoader({ message = 'Loading your workspace…' }: { message?: string }) {
  return <div className="full-page-loader" role="status" aria-live="polite"><span className="loader-mark"><Spinner /></span><span>{message}</span></div>;
}
