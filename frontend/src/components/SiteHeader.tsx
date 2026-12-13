import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import logoUrl from '../assets/wwrobo.svg?url';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { logout } from '../store/slices/authSlice';
import { HOURS_SITE_URL, MAIN_SITE_URL } from '../lib/config';
import { currentSeason } from '../lib/seasons';
import { cheveron_down, close, menu } from '../icons';

type NavLink = {
  label: string;
  href: string;
  detail?: string;
  external?: boolean;
  onSelect?: () => void;
};

type NavEntry = ({ kind: 'link' } & NavLink) | { kind: 'group'; label: string; items: NavLink[] };

const externalProps = (link: NavLink) => (link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {});

const NavAnchor: React.FC<{ link: NavLink; onNavigate?: () => void; children: React.ReactNode }> = ({
  link,
  onNavigate,
  children,
}) => {
  if (link.onSelect) {
    return (
      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          link.onSelect?.();
        }}
      >
        {children}
      </button>
    );
  }
  if (link.external) {
    return (
      <a href={link.href} {...externalProps(link)} onClick={onNavigate}>
        {children}
      </a>
    );
  }
  return (
    <Link to={link.href} onClick={onNavigate}>
      {children}
    </Link>
  );
};

const SiteHeader: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const [showModal, setShowModal] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const canManage = isAuthenticated && (user?.role === 'admin' || user?.role === 'uploader');

  useEffect(() => setShowModal(false), [location.pathname]);

  useEffect(() => {
    if (showModal) closeButton.current?.focus();
    else if (wasOpen.current) menuButton.current?.focus();
    wasOpen.current = showModal;
  }, [showModal]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navEntries: NavEntry[] = [
    { kind: 'link', label: 'Archive', href: '/' },
    { kind: 'link', label: 'About', href: '/about' },
    {
      kind: 'group',
      label: 'Westwood Robotics',
      items: [
        { label: 'Main Site', href: MAIN_SITE_URL, external: true },
        { label: 'FTC', href: `${MAIN_SITE_URL}/ftc`, detail: currentSeason().game, external: true },
        { label: 'Member Hours', href: HOURS_SITE_URL, external: true },
      ],
    },
  ];

  if (canManage) {
    navEntries.push({
      kind: 'group',
      label: 'Admin',
      items: [
        { label: 'Upload', href: '/upload' },
        { label: 'Manage', href: '/manage' },
        {
          label: 'Sign Out',
          href: '/',
          onSelect: () => {
            dispatch(logout());
            navigate('/');
          },
        },
      ],
    });
  }

  const standaloneLinks = navEntries.filter((entry): entry is { kind: 'link' } & NavLink => entry.kind === 'link');
  const groups = navEntries.filter(
    (entry): entry is { kind: 'group'; label: string; items: NavLink[] } => entry.kind === 'group'
  );
  const closeModal = () => setShowModal(false);

  return (
    <nav className="site-nav" aria-label="Main">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <div className="nav-inner">
        <Link to="/" className="brand-link" aria-label="FTC Archive home">
          <img src={logoUrl} alt="" className="nav-logo" />
          <span>Westwood Robotics</span>
        </Link>

        <div className="nav-links desktop-only">
          {navEntries.map((entry) =>
            entry.kind === 'link' ? (
              <Link key={entry.label} to={entry.href}>
                {entry.label}
              </Link>
            ) : (
              <div key={entry.label} className="dropdown">
                <button type="button">
                  {entry.label} {cheveron_down()}
                </button>
                <div className="gap"></div>
                <div className="items">
                  {entry.items.map((item) => (
                    <NavAnchor key={item.label} link={item}>
                      <span>{item.label}</span>
                      {item.detail && <small>{item.detail}</small>}
                    </NavAnchor>
                  ))}
                </div>
              </div>
            )
          )}
        </div>

        <button
          type="button"
          ref={menuButton}
          className="icon-button mobile-menu-button"
          aria-label="Open navigation menu"
          aria-expanded={showModal}
          onClick={() => setShowModal(true)}
        >
          {menu()}
        </button>
      </div>

      {showModal &&
        createPortal(
          <div
            className="nav-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            onMouseDown={(event) => event.target === event.currentTarget && closeModal()}
          >
            <div className="nav-modal-panel">
              <div className="nav-modal-header">
                <Link to="/" className="brand-link" aria-label="FTC Archive home" onClick={closeModal}>
                  <img src={logoUrl} alt="" className="nav-logo" />
                  <span>Westwood Robotics</span>
                </Link>
                <button
                  type="button"
                  ref={closeButton}
                  className="icon-button"
                  aria-label="Close navigation menu"
                  onClick={closeModal}
                >
                  {close()}
                </button>
              </div>

              <div className="mobile-nav-groups">
                <div>
                  <p>Site</p>
                  {standaloneLinks.map((link) => (
                    <NavAnchor key={link.label} link={link} onNavigate={closeModal}>
                      {link.label}
                    </NavAnchor>
                  ))}
                  {!isAuthenticated && (
                    <NavAnchor link={{ label: 'Admin Sign In', href: '/login' }} onNavigate={closeModal}>
                      Admin Sign In
                    </NavAnchor>
                  )}
                </div>
                {groups.map((group) => (
                  <div key={group.label}>
                    <p>{group.label}</p>
                    {group.items.map((item) => (
                      <NavAnchor key={item.label} link={item} onNavigate={closeModal}>
                        {item.label}
                      </NavAnchor>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </nav>
  );
};

export default SiteHeader;
