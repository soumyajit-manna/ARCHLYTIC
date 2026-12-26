import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, LockKeyhole, Moon, Sun, Trash2, UserRound } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Input from '../components/common/Input.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export default function Settings() {
  const { user, updateProfile, changePassword, deleteAccount } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name || '');
  const [profileStatus, setProfileStatus] = useState({ error: '', success: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [password, setPassword] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordStatus, setPasswordStatus] = useState({ error: '', success: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [deletion, setDeletion] = useState({ currentPassword: '', confirmation: '' });
  const [deletionError, setDeletionError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileStatus({ error: '', success: '' });
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      setProfileStatus({ error: 'Name must be between 2 and 80 characters.', success: '' });
      return;
    }

    setProfileSaving(true);
    try {
      await updateProfile(cleanName);
      setProfileStatus({ error: '', success: 'Your profile has been updated.' });
    } catch (error) {
      setProfileStatus({ error: error.message, success: '' });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPasswordStatus({ error: '', success: '' });
    if (password.newPassword !== password.confirmPassword) {
      setPasswordStatus({ error: 'New password and confirmation do not match.', success: '' });
      return;
    }
    if (password.newPassword === password.currentPassword) {
      setPasswordStatus({ error: 'Choose a new password different from your current password.', success: '' });
      return;
    }

    setPasswordSaving(true);
    try {
      const response = await changePassword(password);
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordStatus({ error: '', success: response.message });
    } catch (error) {
      setPasswordStatus({ error: error.message, success: '' });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleDeleteAccount(event) {
    event.preventDefault();
    setDeletionError('');
    if (deletion.confirmation !== 'DELETE') {
      setDeletionError('Type DELETE exactly to confirm account deletion.');
      return;
    }

    setDeletingAccount(true);
    try {
      await deleteAccount(deletion);
      navigate('/signin', {
        replace: true,
        state: { accountDeleted: true },
      });
    } catch (error) {
      setDeletionError(error.message);
      setDeletingAccount(false);
    }
  }

  return (
    <div className="settings-page">
      <header className="settings-page__heading">
        <span className="eyebrow">Account</span>
        <h1>Settings</h1>
        <p>Manage your profile, password, and appearance preferences.</p>
      </header>

      <section aria-labelledby="settings-profile-heading" className="settings-section">
        <div className="settings-section__intro">
          <span className="settings-section__icon"><UserRound size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="settings-profile-heading">Profile</h2>
            <p>Update the name shown on your ARCHLYTIC account.</p>
          </div>
        </div>
        <Card className="settings-card">
          <form className="settings-form" onSubmit={handleProfileSubmit}>
            <Input
              autoComplete="name"
              id="settings-name"
              label="Name"
              maxLength={80}
              minLength={2}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
            <Input
              autoComplete="email"
              id="settings-email"
              label="Email address"
              readOnly
              value={user?.email || ''}
            />
            <p className="settings-hint">Email is read-only until email verification is available.</p>
            {profileStatus.error && <p className="settings-message settings-message--error" role="alert">{profileStatus.error}</p>}
            {profileStatus.success && <p className="settings-message settings-message--success" role="status"><Check size={15} />{profileStatus.success}</p>}
            <div className="settings-form__actions">
              <Button disabled={profileSaving} type="submit">
                {profileSaving ? 'Saving…' : 'Save profile'}
              </Button>
            </div>
          </form>
        </Card>
      </section>

      <section aria-labelledby="settings-security-heading" className="settings-section">
        <div className="settings-section__intro">
          <span className="settings-section__icon"><LockKeyhole size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="settings-security-heading">Security</h2>
            <p>Confirm your current password before choosing a new one.</p>
          </div>
        </div>
        <Card className="settings-card">
          <form className="settings-form" onSubmit={handlePasswordSubmit}>
            <PasswordInput
              autoComplete="current-password"
              id="settings-current-password"
              label="Current password"
              onChange={(event) => setPassword((current) => ({ ...current, currentPassword: event.target.value }))}
              value={password.currentPassword}
            />
            <PasswordInput
              autoComplete="new-password"
              id="settings-new-password"
              label="New password"
              onChange={(event) => setPassword((current) => ({ ...current, newPassword: event.target.value }))}
              value={password.newPassword}
            />
            <PasswordInput
              autoComplete="new-password"
              id="settings-confirm-password"
              label="Confirm new password"
              onChange={(event) => setPassword((current) => ({ ...current, confirmPassword: event.target.value }))}
              value={password.confirmPassword}
            />
            <p className="settings-hint">Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.</p>
            {passwordStatus.error && <p className="settings-message settings-message--error" role="alert">{passwordStatus.error}</p>}
            {passwordStatus.success && <p className="settings-message settings-message--success" role="status"><Check size={15} />{passwordStatus.success}</p>}
            <div className="settings-form__actions">
              <Button disabled={passwordSaving} type="submit">
                {passwordSaving ? 'Updating…' : 'Change password'}
              </Button>
            </div>
          </form>
        </Card>
      </section>

      <section aria-labelledby="settings-appearance-heading" className="settings-section">
        <div className="settings-section__intro">
          <span className="settings-section__icon">
            {theme === 'dark' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
          </span>
          <div>
            <h2 id="settings-appearance-heading">Appearance</h2>
            <p>Choose a theme for the ARCHLYTIC interface. Your choice is saved on this device.</p>
          </div>
        </div>
        <Card className="settings-card settings-theme-card">
          <label className={`settings-theme-option${theme === 'dark' ? ' is-selected' : ''}`}>
            <input
              checked={theme === 'dark'}
              name="appearance-theme"
              onChange={() => setTheme('dark')}
              type="radio"
              value="dark"
            />
            <span className="settings-theme-option__preview settings-theme-option__preview--dark"><Moon size={18} aria-hidden="true" /></span>
            <span><strong>Dark</strong><small>Default theme</small></span>
          </label>
          <label className={`settings-theme-option${theme === 'light' ? ' is-selected' : ''}`}>
            <input
              checked={theme === 'light'}
              name="appearance-theme"
              onChange={() => setTheme('light')}
              type="radio"
              value="light"
            />
            <span className="settings-theme-option__preview settings-theme-option__preview--light"><Sun size={18} aria-hidden="true" /></span>
            <span><strong>Light</strong><small>Bright, high-contrast interface</small></span>
          </label>
        </Card>
      </section>

      <section aria-labelledby="settings-danger-heading" className="settings-section settings-section--danger">
        <div className="settings-section__intro">
          <span className="settings-section__icon settings-section__icon--danger">
            <AlertTriangle size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id="settings-danger-heading">Danger zone</h2>
            <p>Deleting your account is permanent and cannot be undone.</p>
          </div>
        </div>
        <Card className="settings-card settings-danger-card">
          <div className="settings-danger-card__copy">
            <h3>Delete account and data</h3>
            <p>
              Your profile, saved repositories, and all AI assistant conversations
              and messages will be permanently deleted. This will not delete any
              repositories from GitHub.
            </p>
          </div>
          <form className="settings-form" onSubmit={handleDeleteAccount}>
            <PasswordInput
              autoComplete="current-password"
              id="settings-delete-password"
              label="Current password"
              onChange={(event) => setDeletion((current) => ({ ...current, currentPassword: event.target.value }))}
              value={deletion.currentPassword}
            />
            <Input
              autoComplete="off"
              id="settings-delete-confirmation"
              label="Type DELETE to confirm"
              maxLength={6}
              onChange={(event) => setDeletion((current) => ({ ...current, confirmation: event.target.value }))}
              required
              value={deletion.confirmation}
            />
            {deletionError && <p className="settings-message settings-message--error" role="alert">{deletionError}</p>}
            <div className="settings-form__actions">
              <Button
                disabled={deletingAccount || !deletion.currentPassword || deletion.confirmation !== 'DELETE'}
                type="submit"
                variant="danger"
              >
                {deletingAccount ? 'Deleting account…' : 'Delete account'}
                {!deletingAccount && <Trash2 aria-hidden="true" size={16} />}
              </Button>
            </div>
          </form>
        </Card>
      </section>
    </div>
  );
}
