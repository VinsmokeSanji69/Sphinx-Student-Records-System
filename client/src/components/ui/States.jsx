import Button from './Button';
import Icon from './Icon';

export function LoadingState({ label = 'Loading information…', rows = 3 }) {
  return (
    <div className="state-panel state-panel--loading" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span className="skeleton" key={index} />
      ))}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }) {
  return (
    <div className="state-panel state-panel--error" role="alert">
      <span className="state-panel__icon"><Icon name="alert" /></span>
      <div>
        <h2>{title}</h2>
        <p>{message}</p>
        {onRetry && <Button variant="secondary" icon="refresh" onClick={onRetry}>Try again</Button>}
      </div>
    </div>
  );
}

export function EmptyState({ title, message, action, headingLevel: Heading = 'h2' }) {
  return (
    <div className="state-panel state-panel--empty">
      <span className="state-panel__icon"><Icon name="empty" /></span>
      <div>
        <Heading>{title}</Heading>
        <p>{message}</p>
        {action}
      </div>
    </div>
  );
}
