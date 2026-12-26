import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import Input from '../common/Input.jsx';

export default function PasswordInput({
  autoComplete,
  id,
  label = 'Password',
  maxLength = 72,
  onChange,
  required = true,
  value,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="auth-password-field">
      <Input
        autoComplete={autoComplete}
        id={id}
        label={label}
        maxLength={maxLength}
        onChange={onChange}
        required={required}
        type={visible ? 'text' : 'password'}
        value={value}
      />
      <button
        aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        className="auth-password-toggle"
        onClick={() => setVisible((current) => !current)}
        type="button"
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}
