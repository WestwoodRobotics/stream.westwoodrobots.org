import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { clearCurrentStream, clearError, deleteStream, fetchStream } from '../store/slices/streamsSlice';
import { getVideoCandidates } from '../lib/video';
import { formatDate, formatTimestamp, parseTimestamp, plural } from '../lib/format';
import Icon from '../components/Icon';
import { arrow_left, ref } from '../icons';
import { seasonLabel } from '../lib/seasons';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import MatchList, { StreamMatch } from '../components/MatchList';

const useToast = () => {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number>();
  const show = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setMessage(text);
    timer.current = window.setTimeout(() => setMessage(null), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { message, show };
};

const StreamPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { currentStream: stream, loading, error } = useAppSelector((state) => state.streams);
  const { user } = useAppSelector((state) => state.auth);
  const isAdmin = user?.role === 'admin';

  const videoRef = useRef<HTMLVideoElement>(null);
  const initialSeek = useRef<number | null>(Number(searchParams.get('t')) || null);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const toast = useToast();

  useEffect(() => {
    dispatch(fetchStream(slug));
    return () => {
      dispatch(clearError());
      dispatch(clearCurrentStream());
    };
  }, [dispatch, slug]);

  const isCurrent = Boolean(stream && (stream.slug === slug || stream.id === slug));

  useEffect(() => {
    if (!isCurrent || !stream) return;
    document.title = `${stream.description || stream.title || stream.eventCode} | Streamcache | Westwood Robotics`;
  }, [isCurrent, stream]);
  const candidates = useMemo(() => (stream ? getVideoCandidates(stream) : []), [stream]);
  useEffect(() => setCandidateIndex(0), [candidates]);
  const videoSrc = candidates[candidateIndex];

  const matches = useMemo<StreamMatch[]>(
    () =>
      (Array.isArray(stream?.matches) ? stream!.matches : [])
        .map((match: any) => {
          const start = parseTimestamp(match.startTime);
          const end = match.endTime ? parseTimestamp(match.endTime) : start + 158;
          return { ...match, start, end: end > start ? end : start + 158 };
        })
        .sort((a: StreamMatch, b: StreamMatch) => a.start - b.start || a.matchNumber - b.matchNumber),
    [stream]
  );

  const chapters = useMemo(
    () =>
      (stream?.timestamps || [])
        .map((chapter) => ({ ...chapter, seconds: parseTimestamp(chapter.time) }))
        .sort((a, b) => a.seconds - b.seconds),
    [stream]
  );

  const seek = useCallback((seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    video.play().catch(() => undefined);
  }, []);

  const onLoadedMetadata = () => {
    if (initialSeek.current && videoRef.current) {
      videoRef.current.currentTime = initialSeek.current;
      initialSeek.current = null;
    }
  };

  const copyLink = async () => {
    const seconds = Math.floor(videoRef.current?.currentTime || 0);
    const url = `${window.location.origin}/stream/${stream?.slug || slug}${seconds > 0 ? `?t=${seconds}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.show(seconds > 0 ? `Link copied at ${formatTimestamp(seconds)}` : 'Link copied');
    } catch {
      window.prompt('Copy this link', url);
    }
  };

  const metadataJson = useMemo(() => (stream ? JSON.stringify(stream, null, 2) : ''), [stream]);

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(metadataJson);
      toast.show('Metadata copied');
    } catch {
      setShowJson(true);
    }
  };

  const downloadJson = () => {
    const url = URL.createObjectURL(new Blob([metadataJson], { type: 'application/json' }));
    const anchor = Object.assign(document.createElement('a'), {
      href: url,
      download: `${stream?.slug || stream?.eventCode || 'stream'}.metadata.json`,
    });
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const removeStream = async () => {
    setDeleting(true);
    const result = await dispatch(deleteStream(stream?.slug || slug));
    setDeleting(false);
    if (deleteStream.fulfilled.match(result)) navigate('/');
    else toast.show('Could not delete this stream');
  };

  if (!isCurrent && (loading || !error)) {
    return (
      <section className="theater">
        <div className="section-inner">
          <div className="player is-loading">
            <Spinner label="Loading stream" />
          </div>
        </div>
      </section>
    );
  }

  if (!stream || error) {
    return (
      <section className="content-section">
        <div className="section-inner empty-state">
          <h1>This stream isn’t available</h1>
          <p className="lede">It may have been removed, or the link may be incorrect.</p>
          <Link className="button secondary" to="/">
            Back to the archive
          </Link>
        </div>
      </section>
    );
  }

  const title = stream.description || stream.title || stream.eventCode;
  const ftcScoutLink = (stream as any).ftcScoutLink as string | undefined;
  const hasSidebar = matches.length > 0 || chapters.length > 0;

  return (
    <>
      <section className="theater">
        <div className="section-inner">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to="/">
              {arrow_left()}
              Archive
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{stream.eventCode || title}</span>
          </nav>

          <div className={hasSidebar ? 'theater-grid' : 'theater-grid single'}>
            <div className="player">
              {videoSrc ? (
                <video
                  key={videoSrc}
                  ref={videoRef}
                  src={videoSrc}
                  controls
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={onLoadedMetadata}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onError={() => setCandidateIndex((i) => i + 1)}
                />
              ) : (
                <div className="player-message">
                  <Icon name="video" size={28} />
                  <p>This video is unavailable right now.</p>
                </div>
              )}
            </div>

            {hasSidebar && (
              <MatchList matches={matches} chapters={chapters} currentTime={currentTime} onSeek={seek} />
            )}
          </div>
        </div>
      </section>

      <section className="content-section stream-info">
        <div className="section-inner stream-info-grid">
          <div className="hero-copy stream-heading">
            <h1>{title}</h1>
            <h2>{[stream.eventCode, seasonLabel(stream.season)].filter(Boolean).join(' · ')}</h2>
            <p className="lede">
              <time dateTime={stream.date}>{formatDate(stream.date, 'EEEE, MMMM d, yyyy')}</time>
              {stream.venue && stream.venue !== 'Unknown' ? ` at ${stream.venue}` : ''}
            </p>
            <div className="hero-actions">
              <button type="button" className="button primary" onClick={copyLink}>
                Copy link
              </button>
              {ftcScoutLink && (
                <a className="button secondary" href={ftcScoutLink} target="_blank" rel="noopener noreferrer">
                  Results on FTCScout {ref()}
                </a>
              )}
            </div>
          </div>

          <aside className="details-card" aria-label="Event details">
            <h2>Event details</h2>
            <dl>
              <div>
                <dt>Event code</dt>
                <dd>{stream.eventCode || '—'}</dd>
              </div>
              <div>
                <dt>Season</dt>
                <dd>{seasonLabel(stream.season) || '—'}</dd>
              </div>
              <div>
                <dt>Matches</dt>
                <dd>{matches.length > 0 ? plural(matches.length, 'match', 'matches') : '—'}</dd>
              </div>
              <div>
                <dt>Added</dt>
                <dd>{formatDate(stream.uploadDate) || '—'}</dd>
              </div>
            </dl>
          </aside>

          {isAdmin && (
            <div className="admin-card">
              <div className="admin-card-header">
                <div>
                  <h2>Admin</h2>
                  <p className="txt-light">Only visible to signed-in admins.</p>
                </div>
                <div className="button-row compact">
                  <button type="button" className="button secondary sm" onClick={() => setShowJson((v) => !v)}>
                    {showJson ? 'Hide metadata' : 'View metadata'}
                  </button>
                  <button type="button" className="button secondary sm" onClick={copyJson}>
                    Copy JSON
                  </button>
                  <button type="button" className="button secondary sm" onClick={downloadJson}>
                    Download JSON
                  </button>
                  <button type="button" className="button danger sm" onClick={() => setConfirmDelete(true)}>
                    Delete stream
                  </button>
                </div>
              </div>
              {showJson && <pre className="code-block">{metadataJson}</pre>}
            </div>
          )}
        </div>
      </section>

      <Modal
        open={confirmDelete}
        onClose={() => !deleting && setConfirmDelete(false)}
        size="sm"
        title="Delete this stream?"
        footer={
          <>
            <button type="button" className="button secondary" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Cancel
            </button>
            <button type="button" className="button danger" onClick={removeStream} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete stream'}
            </button>
          </>
        }
      >
        <p>
          <strong>{title}</strong> and its video files will be removed permanently. This can’t be undone.
        </p>
      </Modal>

      {toast.message && (
        <div className="toast" role="status">
          <Icon name="check" />
          {toast.message}
        </div>
      )}
    </>
  );
};

export default StreamPage;
