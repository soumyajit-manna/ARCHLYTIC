import { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../common/Button.jsx';
import Loader from '../common/Loader.jsx';
import UserAvatar from '../common/UserAvatar.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const links = [
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'About', href: '#about' },
];

export default function Navbar() {
  const { isAuthenticated, loading, logout, user } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');

  async function handleLogout() {
    setNotice('');
    try {
      await logout();
      setMenuOpen(false);
      navigate('/');
    } catch (error) {
      setNotice(error.message);
    }
  }

  return (
    <header className="site-header">
      <nav className="navbar page-container" aria-label="Main navigation">
        <Link className="brand" to="/" aria-label="ARCHLYTIC home">
          <span className="brand__mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>ARCH<span className="brand__accent">LYTIC</span></span>
        </Link>

        <div className={`navbar__links ${menuOpen ? 'navbar__links--open' : ''}`}>
          {links.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>
              {link.label}
            </a>
          ))}
          {!loading && isAuthenticated ? (
            <div className="navbar__mobile-account">
              <UserAvatar user={user} />
              <span>{user.name}</span>
              <button onClick={handleLogout} type="button">Log out</button>
            </div>
          ) : !loading && (
            <Link className="navbar__mobile-signin" to="/signin" onClick={() => setMenuOpen(false)}>
              Sign in
            </Link>
          )}
        </div>

        <div className="navbar__actions">
          {loading ? (
            <Loader label="Checking your session" />
          ) : isAuthenticated ? (
            <>
              <Button href="/dashboard" size="small">Dashboard</Button>
              <span className="navbar__profile">
                <UserAvatar user={user} />
                <span>{user.name}</span>
              </span>
              <Button className="navbar__logout" onClick={handleLogout} size="small" variant="ghost">
                Log out
              </Button>
            </>
          ) : (
            <>
              <Button href="/signin" size="small" variant="ghost">Sign in</Button>
              <Button href="/signup" size="small" icon={ArrowRight}>Get started</Button>
            </>
          )}
        </div>

        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          className="navbar__menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          type="button"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </nav>
      {notice && <p className="navbar__notice" role="alert">{notice}</p>}
    </header>
  );
}
