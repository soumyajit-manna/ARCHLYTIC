import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowRight, Check, Github, Link2, Search } from 'lucide-react';
import { motion } from 'framer-motion';
import Button from '../components/common/Button.jsx';
import Input from '../components/common/Input.jsx';
import Navbar from '../components/layout/Navbar.jsx';
import Footer from '../components/layout/Footer.jsx';
import AnalyticsPreview from '../components/landing/AnalyticsPreview.jsx';
import FeatureGrid from '../components/landing/FeatureGrid.jsx';
import { validateRepository } from '../services/github.js';

const steps = [
  {
    number: '01',
    title: 'Enter a repository URL',
    text: 'Start with the GitHub project you want to understand.',
    icon: Link2,
  },
  {
    number: '02',
    title: 'Load repository details',
    text: 'Fetch public repository metadata directly from GitHub.',
    icon: Search,
  },
  {
    number: '03',
    title: 'Explore technical insights',
    text: 'Explore architecture, dependencies, comparisons, history, and evidence-grounded AI answers.',
    icon: Check,
  },
];

export default function LandingPage() {
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [notice, setNotice] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    const submittedUrl = repositoryUrl.trim();
    if (!submittedUrl) {
      setNotice({ tone: 'error', text: 'Enter a GitHub repository URL to get started.' });
      return;
    }

    setIsSubmitting(true);
    setNotice(null);
    try {
      const result = await validateRepository(submittedUrl);
      if (!result.valid) {
        setNotice({ tone: 'error', text: result.message || 'Enter a valid public GitHub repository URL.' });
        return;
      }

      setNotice({ tone: 'success', text: 'Repository URL validated. Opening its overview…' });
      navigate(
        `/dashboard/repositories/${encodeURIComponent(result.owner)}/${encodeURIComponent(result.repository)}`,
        { state: { validatedUrl: result.normalizedUrl } },
      );
    } catch (error) {
      setNotice({
        tone: 'error',
        text: error.response?.data?.message ||
          'Unable to validate this repository. Check your connection and try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <Navbar />
      <main>
        <section className="hero page-container">
          <motion.div
            className="hero__copy"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <div className="hero__announcement">
              <span className="status-dot" />
              <span>Architecture meets Analytics.</span>
              <ArrowRight size={14} aria-hidden="true" />
            </div>
            <h1>Understand the Architecture Behind <span>Every Repository.</span></h1>
            <p className="hero__description">
              Explore repository architecture, dependencies, comparisons, activity,
              and evidence-based AI insights in one considered workspace.
            </p>
            <form className="repository-form" onSubmit={handleSubmit}>
              <Input
                aria-label="GitHub repository URL"
                autoComplete="url"
                disabled={isSubmitting}
                id="repository-url"
                onChange={(event) => {
                  setRepositoryUrl(event.target.value);
                  setNotice(null);
                }}
                placeholder="https://github.com/owner/repository"
                value={repositoryUrl}
              />
              <Button disabled={isSubmitting || !repositoryUrl.trim()} type="submit" icon={ArrowRight}>
                {isSubmitting ? 'Validating…' : 'View repository'}
              </Button>
            </form>
            {notice && (
              <p className={`form-notice form-notice--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
                {notice.text}
              </p>
            )}
            <div className="hero__meta">
              <span><Github size={15} aria-hidden="true" /> Built for GitHub repositories</span>
              <span className="hero__meta-divider" />
              <span>Sign in to access your workspace</span>
            </div>
          </motion.div>

          <motion.div
            className="hero__visual"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: 'easeOut' }}
          >
            <AnalyticsPreview />
          </motion.div>
          <a className="hero__scroll" href="#features">
            <span>Explore ARCHLYTIC</span><ArrowDown size={14} aria-hidden="true" />
          </a>
        </section>

        <section className="section section--features" id="features">
          <div className="page-container">
            <div className="section-heading">
              <span className="eyebrow">A better way to explore</span>
              <h2>Everything you need to see<br />the <span>whole picture.</span></h2>
              <p>From the first overview to the details beneath it, get to know a repository without getting lost in it.</p>
            </div>
            <FeatureGrid />
          </div>
        </section>

        <section className="section section--steps" id="how-it-works">
          <div className="page-container steps-layout">
            <div className="section-heading section-heading--left">
              <span className="eyebrow">A simpler workflow</span>
              <h2>From URL to <span>understanding.</span></h2>
              <p>Get from an unfamiliar repository to a useful mental model in a few simple steps.</p>
              <Button href="/signup" variant="secondary" icon={ArrowRight}>Create your account</Button>
            </div>
            <div className="steps-list">
              {steps.map(({ number, title, text, icon: Icon }, index) => (
                <article className="step-card" key={number}>
                  <span className="step-card__number">{number}</span>
                  <span className="step-card__icon"><Icon size={18} aria-hidden="true" /></span>
                  <div className="step-card__copy">
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                  {index < steps.length - 1 && <span className="step-card__connector" aria-hidden="true" />}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section section--preview">
          <div className="page-container preview-cta">
            <div>
              <span className="eyebrow">Made for curious builders</span>
              <h2>Spend less time digging.<br /><span>See more of the picture.</span></h2>
              <p>ARCHLYTIC makes repository exploration feel clear, not overwhelming.</p>
              <Button href="/signup" icon={ArrowRight}>Get started</Button>
            </div>
            <div className="preview-cta__mark" aria-hidden="true">
              <div className="brand__mark"><span /><span /><span /></div>
              <span className="preview-cta__orbit preview-cta__orbit--outer" />
              <span className="preview-cta__orbit preview-cta__orbit--inner" />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
