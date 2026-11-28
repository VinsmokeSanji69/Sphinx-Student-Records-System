import Button from './Button';
import Dialog from './Dialog';
import Icon from './Icon';

function ConfirmationDialog({ open, title, description, confirmLabel, tone = 'danger', busy = false, error, onConfirm, onClose }) {
  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      onClose={busy ? () => {} : onClose}
      className="dialog--confirmation"
      footer={(
        <>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" variant={tone} disabled={busy} onClick={onConfirm}>
            {busy ? 'Please wait…' : confirmLabel}
          </Button>
        </>
      )}
    >
      <div className={`confirmation-message confirmation-message--${tone}`}>
        <span><Icon name={tone === 'danger' ? 'trash' : 'alert'} /></span>
        <p>{tone === 'danger' ? 'This action cannot be undone.' : 'Any unsaved changes will be lost.'}</p>
      </div>
      {error && <p className="dialog-error" role="alert">{error}</p>}
    </Dialog>
  );
}

export default ConfirmationDialog;
