import React, { useState } from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { addNote, clearDismissed as clearDismissedNotes, Note, removeNote, toggleNote } from '../store/slices/noteSlice';
import {
  addBanner,
  Banner,
  clearDismissed as clearDismissedBanners,
  extractYouTubeId,
  isBannerVisible,
  removeBanner,
  toggleBanner,
} from '../store/slices/bannerSlice';
import { formatDate } from '../lib/format';
import Icon from '../components/Icon';

const tones: Array<{ value: Note['color']; label: string }> = [
  { value: 'info', label: 'Information' },
  { value: 'success', label: 'Success' },
  { value: 'warning', label: 'Warning' },
  { value: 'error', label: 'Critical' },
];

const emptyBanner = {
  title: '',
  description: '',
  youtubeUrl: '',
  ftcEventsUrl: '',
  eventDate: '',
  showDaysBefore: 1,
  showDaysAfter: 1,
};

const Switch: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({ checked, onChange, label }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={onChange}>
    <span />
  </button>
);

const AnnouncementsPanel: React.FC = () => {
  const dispatch = useAppDispatch();
  const { notes } = useAppSelector((state) => state.note);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<Note['color']>('info');
  const [dismissible, setDismissible] = useState(true);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!message.trim()) return;
    dispatch(addNote({ message: message.trim(), color: tone, icon: tone, dismissible, active: true }));
    setMessage('');
  };

  return (
    <article className="panel">
      <header className="panel-header">
        <div>
          <h2>Announcements</h2>
          <p className="txt-light">A bar shown under the navigation on every page.</p>
        </div>
      </header>

      <form className="panel-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Message</span>
          <textarea
            className="input"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Streams from this weekend will be available Monday."
            required
          />
        </label>
        <div className="form-row">
          <label className="field">
            <span className="field-label">Style</span>
            <select className="input" value={tone} onChange={(e) => setTone(e.target.value as Note['color'])}>
              {tones.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={dismissible} onChange={(e) => setDismissible(e.target.checked)} />
            Visitors can dismiss it
          </label>
        </div>
        {message.trim() && (
          <div className={`announcement tone-${tone} preview`}>
            <div className="announcement-inner">
              <p>{message}</p>
            </div>
          </div>
        )}
        <div className="button-row">
          <button type="submit" className="button primary" disabled={!message.trim()}>
            Publish announcement
          </button>
        </div>
      </form>

      <ul className="item-list">
        {notes.length === 0 && <li className="item-empty">No announcements yet.</li>}
        {notes.map((note) => (
          <li key={note.id} className="item">
            <span className={`tone-dot tone-${note.color}`} aria-hidden="true" />
            <div className="item-body">
              <p>{note.message}</p>
              <small className="txt-light">
                {note.active ? 'Live' : 'Hidden'}
                {note.dismissible ? ' · Dismissible' : ''}
                {note.createdAt ? ` · ${formatDate(note.createdAt)}` : ''}
              </small>
            </div>
            <Switch
              checked={note.active}
              label={note.active ? 'Hide announcement' : 'Show announcement'}
              onChange={() => dispatch(toggleNote({ id: note.id, currentActive: note.active }))}
            />
            <button
              type="button"
              className="icon-button"
              aria-label="Delete announcement"
              onClick={() => dispatch(removeNote(note.id))}
            >
              <Icon name="trash" />
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
};

const bannerStatus = (banner: Banner) => {
  if (!banner.active) return 'Hidden';
  if (isBannerVisible(banner)) return 'Showing now';
  return new Date(banner.eventDate) > new Date() ? 'Scheduled' : 'Ended';
};

const BannersPanel: React.FC = () => {
  const dispatch = useAppDispatch();
  const { banners } = useAppSelector((state) => state.banner);
  const [draft, setDraft] = useState(emptyBanner);
  const update = (patch: Partial<typeof emptyBanner>) => setDraft((d) => ({ ...d, ...patch }));
  const youtubeId = extractYouTubeId(draft.youtubeUrl);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.eventDate) return;
    dispatch(addBanner({ ...draft, title: draft.title.trim(), active: true }));
    setDraft(emptyBanner);
  };

  return (
    <article className="panel">
      <header className="panel-header">
        <div>
          <h2>Event banners</h2>
          <p className="txt-light">A pop-up pointing visitors to a live or upcoming broadcast.</p>
        </div>
      </header>

      <form className="panel-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Title</span>
          <input
            className="input"
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="GEMS League Emerald Meet 4"
            required
          />
        </label>
        <label className="field">
          <span className="field-label">Description</span>
          <textarea
            className="input"
            rows={2}
            value={draft.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </label>
        <div className="form-row">
          <label className="field">
            <span className="field-label">YouTube link</span>
            <input
              className="input"
              type="url"
              value={draft.youtubeUrl}
              onChange={(e) => update({ youtubeUrl: e.target.value })}
              placeholder="https://youtube.com/live/…"
            />
          </label>
          <label className="field">
            <span className="field-label">FTC Events link</span>
            <input
              className="input"
              type="url"
              value={draft.ftcEventsUrl}
              onChange={(e) => update({ ftcEventsUrl: e.target.value })}
              placeholder="https://ftc-events.firstinspires.org/2025/…"
            />
          </label>
        </div>
        <div className="form-row three">
          <label className="field">
            <span className="field-label">Event date</span>
            <input
              className="input"
              type="date"
              value={draft.eventDate}
              onChange={(e) => update({ eventDate: e.target.value })}
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Show days before</span>
            <input
              className="input"
              type="number"
              min={0}
              value={draft.showDaysBefore}
              onChange={(e) => update({ showDaysBefore: Math.max(0, Number(e.target.value)) })}
            />
          </label>
          <label className="field">
            <span className="field-label">Show days after</span>
            <input
              className="input"
              type="number"
              min={0}
              value={draft.showDaysAfter}
              onChange={(e) => update({ showDaysAfter: Math.max(0, Number(e.target.value)) })}
            />
          </label>
        </div>
        {draft.youtubeUrl && !youtubeId && <p className="field-error">That doesn’t look like a YouTube video link.</p>}
        <div className="button-row">
          <button type="submit" className="button primary" disabled={!draft.title.trim() || !draft.eventDate}>
            Schedule banner
          </button>
        </div>
      </form>

      <ul className="item-list">
        {banners.length === 0 && <li className="item-empty">No banners yet.</li>}
        {banners.map((banner) => {
          const id = extractYouTubeId(banner.youtubeUrl);
          return (
            <li key={banner.id} className="item">
              {id ? (
                <img className="item-thumb" src={`https://img.youtube.com/vi/${id}/mqdefault.jpg`} alt="" />
              ) : (
                <span className="item-thumb placeholder" aria-hidden="true">
                  <Icon name="video" />
                </span>
              )}
              <div className="item-body">
                <p>{banner.title}</p>
                <small className="txt-light">
                  {formatDate(banner.eventDate)} · {bannerStatus(banner)}
                </small>
              </div>
              <Switch
                checked={banner.active}
                label={banner.active ? 'Hide banner' : 'Show banner'}
                onChange={() => dispatch(toggleBanner({ id: banner.id, currentActive: banner.active }))}
              />
              <button
                type="button"
                className="icon-button"
                aria-label="Delete banner"
                onClick={() => dispatch(removeBanner(banner.id))}
              >
                <Icon name="trash" />
              </button>
            </li>
          );
        })}
      </ul>
    </article>
  );
};

const ManagePage: React.FC = () => {
  const dispatch = useAppDispatch();
  const [reset, setReset] = useState(false);

  const resetDismissed = () => {
    dispatch(clearDismissedNotes());
    dispatch(clearDismissedBanners());
    setReset(true);
  };

  return (
    <>
      <section className="page-hero compact-hero">
        <div className="section-inner hero-split">
          <div className="page-heading">
            <h1>Manage</h1>
          </div>
          <button type="button" className="button secondary" onClick={resetDismissed} disabled={reset}>
            {reset ? (
              <>
                <Icon name="check" />
                Dismissed items restored
              </>
            ) : (
              'Restore dismissed items on this device'
            )}
          </button>
        </div>
      </section>
      <section className="content-section">
        <div className="section-inner manage-grid">
          <AnnouncementsPanel />
          <BannersPanel />
        </div>
      </section>
    </>
  );
};

export default ManagePage;
