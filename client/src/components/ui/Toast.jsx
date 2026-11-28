import { useEffect } from 'react';
import Icon from './Icon';

function Toast({ message, tone = 'success', onDismiss }) {
  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  if (!message) return null;

  return (
    <div className={`toast toast--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="toast__icon"><Icon name={tone === 'error' ? 'alert' : 'check'} size={18} /></span>
      <p>{message}</p>
      <button type="button" className="icon-button" aria-label="Dismiss notification" onClick={onDismiss}><Icon name="close" size={18} /></button>
    </div>
  );
}

export default Toast;
