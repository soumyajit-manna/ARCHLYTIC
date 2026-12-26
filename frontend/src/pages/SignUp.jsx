import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Input from '../components/common/Input.jsx';
import Loader from '../components/common/Loader.jsx';
import AuthLayout from '../components/auth/AuthLayout.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import { useAuth } from '../context/AuthContext.jsx';

function getDestination(from) {
  if (!from?.pathname?.startsWith('/dashboard')) {
    return '/dashboard';
  }

  return {
    pathname: from.pathname,
    search: from.search,
    hash: from.hash,
  };
}

function validateForm({ name, email, password, confirmation }) {
  if (name.trim().length < 2) {
    return 'Enter your name (at least 2 characters).';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  if (
    password.length < 8 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password)
  ) {
    return 'Use at least 8 characters with an uppercase letter, a lowercase letter, and a number.';
  }
  if (new TextEncoder().encode(password).length > 72) {
    return 'Password cannot exceed 72 bytes.';
  }
  if (password !== confirmation) {
    return 'Passwords do not match.';
  }
  return '';
}

export default function SignUp() {
  const { register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const validationMessage = validateForm({ name, email, password, confirmation });
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      navigate(getDestination(location.state?.from), {
        replace: true,
        state: { authNotice: 'Account created successfully.' },
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      description="Create an account to access your ARCHLYTIC workspace."
      footerLink={{ to: '/signin', label: 'Sign in' }}
      footerText="Already have an account?"
      title="Create your account"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <Input
          autoComplete="name"
          id="signup-name"
          label="Full name"
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ada Lovelace"
          required
          value={name}
        />
        <Input
          autoComplete="email"
          id="signup-email"
          label="Email address"
          maxLength={254}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
          type="email"
          value={email}
        />
        <PasswordInput
          autoComplete="new-password"
          id="signup-password"
          label="Password"
          onChange={(event) => setPassword(event.target.value)}
          value={password}
        />
        <p className="auth-password-hint">
          At least 8 characters, with uppercase, lowercase, and a number.
        </p>
        <PasswordInput
          autoComplete="new-password"
          id="signup-confirm-password"
          label="Confirm password"
          onChange={(event) => setConfirmation(event.target.value)}
          value={confirmation}
        />
        {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
        <Button className="auth-submit" disabled={submitting} type="submit" icon={submitting ? undefined : ArrowRight}>
          {submitting ? <><Loader label="Creating account" /> Creating account…</> : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
