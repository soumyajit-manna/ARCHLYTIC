import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Input from '../components/common/Input.jsx';
import Loader from '../components/common/Loader.jsx';
import AuthLayout from '../components/auth/AuthLayout.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getPostLoginDestination } from '../utils/authNavigation.js';

export default function SignIn() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
      navigate(getPostLoginDestination(location.state), {
        replace: true,
        state: { authNotice: 'Signed in successfully.' },
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      description="Sign in to pick up where you left off."
      footerLink={{ to: '/signup', label: 'Create an account' }}
      footerText="New to ARCHLYTIC?"
      title="Welcome back"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {location.state?.accountDeleted && (
          <p className="auth-message auth-message--success" role="status">
            Your account and associated data have been permanently deleted.
          </p>
        )}
        <Input
          autoComplete="email"
          id="signin-email"
          label="Email address"
          maxLength={254}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
          type="email"
          value={email}
        />
        <PasswordInput
          autoComplete="current-password"
          id="signin-password"
          onChange={(event) => setPassword(event.target.value)}
          value={password}
        />
        {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
        <Button className="auth-submit" disabled={submitting} type="submit" icon={submitting ? undefined : ArrowRight}>
          {submitting ? <><Loader label="Signing in" /> Signing in…</> : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  );
}
