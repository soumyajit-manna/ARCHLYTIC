import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer" id="about">
      <div className="page-container site-footer__inner">
        <div>
          <Link className="brand" to="/" aria-label="ARCHLYTIC home">
            <span className="brand__mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>ARCH<span className="brand__accent">LYTIC</span></span>
          </Link>
          <p>Architecture meets Analytics.</p>
        </div>
        <div className="site-footer__links">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <Link to="/dashboard">Dashboard</Link>
        </div>
        <div className="site-footer__bottom">
          <span>© {new Date().getFullYear()} ARCHLYTIC · Created by Soumyajit</span>
          <span>Understand the Architecture Behind Every Repository.</span>
        </div>
      </div>
    </footer>
  );
}
