import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';

export default function AuthLayout({
  children,
  description,
  footerLink,
  footerText,
  title,
}) {
  return (
    <main className="auth-page">
      <div className="auth-page__top page-container">
        <Link className="brand" to="/" aria-label="ARCHLYTIC home">
          <span className="brand__mark" aria-hidden="true"><span /><span /><span /></span>
          <span>ARCH<span className="brand__accent">LYTIC</span></span>
        </Link>
        <Link className="auth-back-link" to="/">
          <ArrowLeft size={15} aria-hidden="true" /> Back to ARCHLYTIC
        </Link>
      </div>

      <div className="auth-layout">
        <motion.section
          animate={{ opacity: 1, y: 0 }}
          className="auth-card"
          initial={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          <div className="auth-card__heading">
            <span className="eyebrow">Your ARCHLYTIC workspace</span>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
          {children}
          <p className="auth-switch">
            {footerText} <Link to={footerLink.to}>{footerLink.label}</Link>
          </p>
          <div className="auth-security-note">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Your password is stored as a secure hash, never in plain text.</span>
          </div>
        </motion.section>
        <p className="auth-page__footnote">
          Architecture meets Analytics.
        </p>
      </div>
    </main>
  );
}
