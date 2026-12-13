import React from 'react';
import { Link } from 'react-router-dom';
import { useAppSelector } from '../hooks/redux';
import { CONTACT_EMAIL, GITHUB_URL, HOURS_SITE_URL, INSTAGRAM_URL, MAIN_SITE_URL, YOUTUBE_URL } from '../lib/config';
import { github, insta, youtube } from '../icons';

const SiteFooter: React.FC = () => {
  const { isAuthenticated } = useAppSelector((state) => state.auth);

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <strong>Westwood Robotics</strong>
          <a href={`mailto:${CONTACT_EMAIL}`} className="footer-links">
            {CONTACT_EMAIL}
          </a>
        </div>

        <nav className="footer-links" aria-label="Footer">
          <Link to="/">Archive</Link>
          <Link to="/about">About</Link>
          <a href={MAIN_SITE_URL}>Main Site</a>
          <a href={`${MAIN_SITE_URL}/ftc`}>FTC</a>
          <a href={HOURS_SITE_URL}>Member Hours</a>
          {!isAuthenticated && <Link to="/login">Admin Sign In</Link>}
        </nav>

        <div className="social-row footer-social" aria-label="Westwood Robotics social links">
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
            {insta()}
          </a>
          <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer" aria-label="YouTube">
            {youtube()}
          </a>
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" aria-label="GitHub">
            {github()}
          </a>
        </div>
      </div>
    </footer>
  );
};

export default SiteFooter;
