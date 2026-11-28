import { cloneElement } from 'react';

export function FormField({ label, htmlFor, required, hint, error, children, className = '' }) {
  const hintId = `${htmlFor}-hint`;
  const errorId = `${htmlFor}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  const control = cloneElement(children, {
    required: required || children.props.required,
    'aria-required': required || undefined,
    'aria-invalid': Boolean(error) || children.props['aria-invalid'] || undefined,
    'aria-describedby': describedBy || children.props['aria-describedby'],
    'aria-errormessage': error ? errorId : undefined,
  });

  return (
    <div className={`form-field ${className}`.trim()}>
      <label htmlFor={htmlFor}>
        {label}
        {required && <span className="required-mark" aria-label="required">*</span>}
      </label>
      {control}
      {error ? <p className="form-field__error" id={errorId}>{error}</p> : hint && <p className="form-field__hint" id={hintId}>{hint}</p>}
    </div>
  );
}

export function Input({ className = '', ...props }) {
  return <input className={`input ${className}`.trim()} {...props} />;
}

export function Select({ className = '', ...props }) {
  return <select className={`select ${className}`.trim()} {...props} />;
}
