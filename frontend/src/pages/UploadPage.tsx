import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { clearError, uploadStream } from '../store/slices/streamsSlice';
import { importFtcEvents } from '../services/ftcEvents';
import {
  Alliance,
  buildMetadata,
  DraftMatch,
  emptyMatch,
  EventDraft,
  ftcScoutLinkFrom,
  normalizeMetadata,
  placeholderMetadata,
  winnerOf,
} from '../lib/metadata';
import { formatBytes, formatDate, formatDuration, plural } from '../lib/format';
import { FTC_SEASONS, resolveSeason, seasonForDate } from '../lib/seasons';
import { cheveron_down } from '../icons';
import Icon from '../components/Icon';
import Spinner from '../components/Spinner';

type Step = 'video' | 'details' | 'review' | 'done';

const steps: Array<{ id: Step; label: string }> = [
  { id: 'video', label: 'Video' },
  { id: 'details', label: 'Details' },
  { id: 'review', label: 'Review' },
];

const today = () => new Date().toISOString().slice(0, 10);

const defaultSeason = (date: string) => seasonForDate(date)?.game ?? FTC_SEASONS[0].game;

const emptyEvent = (): EventDraft => ({
  description: '',
  eventDate: today(),
  season: defaultSeason(today()),
  eventCode: '',
  venue: '',
  ftcScoutLink: '',
});

interface Progress {
  percent: number;
  loaded: number;
  total: number;
  speed: number;
  stalled: boolean;
}

const idleProgress: Progress = { percent: 0, loaded: 0, total: 0, speed: 0, stalled: false };

const useObjectUrl = (file: File | null) => {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
};

const Stepper: React.FC<{ current: Step }> = ({ current }) => {
  const currentIndex = current === 'done' ? steps.length : steps.findIndex((s) => s.id === current);
  return (
    <ol className="stepper">
      {steps.map((step, index) => (
        <li
          key={step.id}
          className={index < currentIndex ? 'is-complete' : index === currentIndex ? 'is-current' : undefined}
          aria-current={index === currentIndex ? 'step' : undefined}
        >
          <span className="step-index">{index < currentIndex ? <Icon name="check" /> : index + 1}</span>
          {step.label}
        </li>
      ))}
    </ol>
  );
};

const MatchEditor: React.FC<{
  match: DraftMatch;
  onChange: (match: DraftMatch) => void;
  onRemove: () => void;
}> = ({ match, onChange, onRemove }) => {
  const setTeam = (index: number, patch: Partial<DraftMatch['participants'][number]>) =>
    onChange({
      ...match,
      participants: match.participants.map((team, i) => (i === index ? { ...team, ...patch } : team)),
    });
  const setScore = (alliance: Alliance, value: string) =>
    onChange({ ...match, scores: { ...match.scores, [alliance]: Number(value) || 0 } });
  const winner = winnerOf(match.scores.red, match.scores.blue);

  const allianceFields = (alliance: Alliance, offset: number) => (
    <fieldset className={`alliance-fields ${alliance}`}>
      <legend>{alliance === 'red' ? 'Red alliance' : 'Blue alliance'}</legend>
      {[offset, offset + 1].map((index) => (
        <div key={index} className="team-fields">
          <input
            className="input"
            aria-label={`${alliance} team ${index - offset + 1} number`}
            inputMode="numeric"
            placeholder="Team #"
            value={match.participants[index]?.number || ''}
            onChange={(e) => setTeam(index, { number: Number(e.target.value.replace(/\D/g, '')) || 0, alliance })}
          />
          <input
            className="input"
            aria-label={`${alliance} team ${index - offset + 1} name`}
            placeholder="Team name"
            value={match.participants[index]?.name || ''}
            onChange={(e) => setTeam(index, { name: e.target.value })}
          />
        </div>
      ))}
      <label className="score-field">
        <span>Score</span>
        <input
          className="input"
          type="number"
          min={0}
          value={match.scores[alliance]}
          onChange={(e) => setScore(alliance, e.target.value)}
        />
      </label>
    </fieldset>
  );

  return (
    <div className="match-editor">
      <div className="match-editor-header">
        <label className="inline-field">
          <span>Match</span>
          <input
            className="input"
            type="number"
            min={1}
            value={match.matchNumber}
            onChange={(e) => onChange({ ...match, matchNumber: Number(e.target.value) || 0 })}
          />
        </label>
        <label className="inline-field">
          <span>Starts at</span>
          <input
            className="input mono"
            value={match.startTime}
            placeholder="00:00:00"
            pattern="\d{2}:\d{2}:\d{2}"
            onChange={(e) => onChange({ ...match, startTime: e.target.value })}
          />
        </label>
        <span className={`result-tag ${winner}`}>
          {winner === 'tie' ? 'Tie' : `${winner === 'red' ? 'Red' : 'Blue'} wins`}
        </span>
        <button type="button" className="icon-button" aria-label={`Remove match ${match.matchNumber}`} onClick={onRemove}>
          <Icon name="trash" />
        </button>
      </div>
      <div className="alliance-grid">
        {allianceFields('red', 0)}
        {allianceFields('blue', 2)}
      </div>
    </div>
  );
};

const UploadPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { uploadLoading, uploadError } = useAppSelector((state) => state.streams);

  const [step, setStep] = useState<Step>('video');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [event, setEvent] = useState<EventDraft>(emptyEvent);
  const [seasonTouched, setSeasonTouched] = useState(false);
  const [uploadedSlug, setUploadedSlug] = useState<string | null>(null);
  const [matches, setMatches] = useState<DraftMatch[]>([]);
  const [hasMetadata, setHasMetadata] = useState(false);
  const [metadata, setMetadata] = useState<any>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [ftcUrl, setFtcUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [progress, setProgress] = useState<Progress>(idleProgress);
  const tracking = useRef({ time: 0, bytes: 0, lastProgress: 0 });

  const thumbnailUrl = useObjectUrl(thumbnail);
  const updateEvent = (patch: Partial<EventDraft>) => setEvent((e) => ({ ...e, ...patch }));

  useEffect(() => () => {
    dispatch(clearError());
  }, [dispatch]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({
    accept: { 'video/*': ['.mp4', '.mkv', '.avi', '.mov', '.webm'] },
    maxFiles: 1,
    onDrop: (files) => {
      if (files[0]) {
        setVideoFile(files[0]);
        setStep('details');
      }
    },
  });

  const runImport = async () => {
    if (!ftcUrl) return;
    setImporting(true);
    setImportResult(null);
    try {
      const result = await importFtcEvents(ftcUrl.trim());
      const info = result.eventInfo;
      const importedSeason = resolveSeason(info.seasonYear ?? info.season);
      if (importedSeason) setSeasonTouched(true);
      setEvent((current) => ({
        ...current,
        eventCode: info.eventCode || current.eventCode,
        season: importedSeason?.game || info.season || current.season,
        venue: info.venue || current.venue,
        description: current.description || info.name || '',
        eventDate: info.startDate ? new Date(info.startDate).toISOString().slice(0, 10) : current.eventDate,
        ftcScoutLink: ftcScoutLinkFrom(ftcUrl, info.seasonYear ? String(info.seasonYear) : undefined, info.eventCode) || current.ftcScoutLink,
      }));
      setMatches(
        result.matches.map((m, index) => ({
          id: `match-${info.eventCode}-${m.matchNumber}`,
          matchNumber: Number(m.matchNumber) || index + 1,
          startTime: '00:00:00',
          participants: [
            { number: m.redTeams[0] || 0, name: m.redTeamNames?.[0] || '', alliance: 'red' },
            { number: m.redTeams[1] || 0, name: m.redTeamNames?.[1] || '', alliance: 'red' },
            { number: m.blueTeams[0] || 0, name: m.blueTeamNames?.[0] || '', alliance: 'blue' },
            { number: m.blueTeams[1] || 0, name: m.blueTeamNames?.[1] || '', alliance: 'blue' },
          ],
          scores: { red: m.redScore || 0, blue: m.blueScore || 0 },
        }))
      );
      setHasMetadata(true);
      setImportResult({
        ok: true,
        message: result.matches.length
          ? `Imported ${plural(result.matches.length, 'match', 'matches')} from FTC Events.`
          : 'Event details imported. FTC Events has no match results for this event yet, so add matches later or by hand.',
      });
    } catch (err: any) {
      setImportResult({ ok: false, message: err?.message || 'Could not import from FTC Events.' });
    } finally {
      setImporting(false);
    }
  };

  const continueToReview = () => {
    try {
      setMetadata(normalizeMetadata(buildMetadata(event, matches, hasMetadata)));
      setValidationError(null);
      setStep('review');
    } catch (err: any) {
      setValidationError(err?.message || 'Some details are invalid.');
    }
  };

  const skipDetails = () => {
    setMetadata(normalizeMetadata(placeholderMetadata(videoFile?.name || '')));
    setValidationError(null);
    setStep('review');
  };

  const startUpload = async () => {
    if (!videoFile || !metadata) return;
    const now = Date.now();
    tracking.current = { time: now, bytes: 0, lastProgress: now };
    setProgress(idleProgress);

    const result = await dispatch(
      uploadStream({
        videoFile,
        metadata: JSON.stringify(metadata),
        thumbnailFile: thumbnail || undefined,
        onProgress: (percent, loaded, total) => {
          const time = Date.now();
          const t = tracking.current;
          if (loaded > t.bytes) t.lastProgress = time;
          const elapsed = (time - t.time) / 1000;
          setProgress((p) => {
            const next = { ...p, percent, loaded, total, stalled: time - t.lastProgress > 10000 };
            if (elapsed >= 0.5) {
              next.speed = (loaded - t.bytes) / elapsed;
              t.time = time;
              t.bytes = loaded;
            }
            return next;
          });
        },
      })
    );

    if (uploadStream.fulfilled.match(result)) {
      const payload: any = result.payload;
      setUploadedSlug(payload?.slug || payload?.stream?.slug || payload?.data?.slug || null);
      setProgress((p) => ({ ...p, percent: 100 }));
      setStep('done');
    }
  };

  const reset = () => {
    setStep('video');
    setVideoFile(null);
    setThumbnail(null);
    setEvent(emptyEvent());
    setSeasonTouched(false);
    setUploadedSlug(null);
    setMatches([]);
    setHasMetadata(false);
    setMetadata(null);
    setFtcUrl('');
    setImportResult(null);
    setProgress(idleProgress);
    dispatch(clearError());
  };

  const eta = progress.speed > 0 ? formatDuration((progress.total - progress.loaded) / progress.speed) : '';

  return (
    <>
      <section className="page-hero compact-hero">
        <div className="section-inner">
          <div className="page-heading">
            <h1>Upload a stream</h1>
          </div>
          <Stepper current={step} />
        </div>
      </section>

      <section className="content-section">
        <div className="section-inner narrow">
          {step === 'video' && (
            <div className="panel">
              <div {...getRootProps({ className: isDragActive ? 'dropzone is-active' : 'dropzone' })}>
                <input {...getInputProps()} />
                <span className="dropzone-icon">
                  <Icon name="upload" />
                </span>
                <p className="dropzone-title">{isDragActive ? 'Drop to select this video' : 'Drag a video here, or browse'}</p>
                <p className="txt-light">MP4, MOV, MKV, AVI or WebM, up to 5 GB</p>
              </div>
              {fileRejections.length > 0 && (
                <p className="field-error">That file type isn’t supported. Choose a video file.</p>
              )}
            </div>
          )}

          {step === 'details' && videoFile && (
            <div className="form-stack">
              <div className="file-row">
                <Icon name="video" />
                <div>
                  <p>{videoFile.name}</p>
                  <small className="txt-light">{formatBytes(videoFile.size)}</small>
                </div>
                <button type="button" className="button secondary sm" onClick={() => setStep('video')}>
                  Change
                </button>
              </div>

              <div className="panel">
                <header className="panel-header">
                  <div>
                    <h2>Import from FTC Events</h2>
                    <p className="txt-light">Fills in the event details and every match result.</p>
                  </div>
                </header>
                <form
                  className="inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    runImport();
                  }}
                >
                  <input
                    className="input"
                    type="url"
                    aria-label="FTC Events URL"
                    placeholder={`https://ftc-events.firstinspires.org/${FTC_SEASONS[0].year}/USTXCREM1`}
                    value={ftcUrl}
                    onChange={(e) => setFtcUrl(e.target.value)}
                  />
                  <button type="submit" className="button primary" disabled={!ftcUrl || importing}>
                    {importing ? <Spinner label="Importing" /> : 'Import'}
                  </button>
                </form>
                {importResult && (
                  <p className={importResult.ok ? 'field-success' : 'field-error'} role="status">
                    {importResult.message}
                  </p>
                )}
              </div>

              <div className="panel">
                <header className="panel-header">
                  <h2>Event</h2>
                </header>
                <div className="form-grid">
                  <label className="field span-2">
                    <span className="field-label">Event name</span>
                    <input
                      className="input"
                      value={event.description}
                      onChange={(e) => updateEvent({ description: e.target.value })}
                      placeholder="FiT-Central GEMS League Emerald Meet 1"
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Event code</span>
                    <input
                      className="input"
                      value={event.eventCode}
                      onChange={(e) => updateEvent({ eventCode: e.target.value.toUpperCase() })}
                      placeholder="USTXCREM1"
                      required
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Date</span>
                    <input
                      className="input"
                      type="date"
                      value={event.eventDate}
                      onChange={(e) =>
                        updateEvent(
                          seasonTouched
                            ? { eventDate: e.target.value }
                            : { eventDate: e.target.value, season: defaultSeason(e.target.value) }
                        )
                      }
                      required
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Season</span>
                    <select
                      className="input"
                      value={event.season}
                      onChange={(e) => {
                        setSeasonTouched(true);
                        updateEvent({ season: e.target.value });
                      }}
                    >
                      {FTC_SEASONS.map((season) => (
                        <option key={season.year} value={season.game}>
                          {season.game}™ · {season.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Venue</span>
                    <input
                      className="input"
                      value={event.venue}
                      onChange={(e) => updateEvent({ venue: e.target.value })}
                      placeholder="Westwood High School"
                    />
                  </label>
                  <label className="field span-2">
                    <span className="field-label">FTCScout link</span>
                    <input
                      className="input"
                      type="url"
                      value={event.ftcScoutLink}
                      onChange={(e) => updateEvent({ ftcScoutLink: e.target.value })}
                      placeholder={`https://ftcscout.org/events/${FTC_SEASONS[0].year}/USTXCREM1/matches`}
                    />
                  </label>
                </div>
              </div>

              <div className="panel">
                <header className="panel-header">
                  <div>
                    <h2>Thumbnail</h2>
                    <p className="txt-light">Optional. A 16:9 image works best.</p>
                  </div>
                </header>
                <div className="thumb-picker">
                  <div className="thumb-preview">
                    {thumbnailUrl ? <img src={thumbnailUrl} alt="Thumbnail preview" /> : <Icon name="image" />}
                  </div>
                  <div className="button-row">
                    <label className="button secondary sm">
                      {thumbnail ? 'Replace image' : 'Choose image'}
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => e.target.files?.[0] && setThumbnail(e.target.files[0])}
                      />
                    </label>
                    {thumbnail && (
                      <button type="button" className="button secondary sm" onClick={() => setThumbnail(null)}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="panel">
                <header className="panel-header">
                  <div>
                    <h2>Matches</h2>
                    <p className="txt-light">
                      {matches.length === 0
                        ? 'Import from FTC Events or add matches by hand.'
                        : `${plural(matches.length, 'match', 'matches')}. Set each start time to where the match begins in the video.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="button secondary sm"
                    onClick={() => setMatches((list) => [...list, emptyMatch(list.length + 1)])}
                  >
                    Add match
                  </button>
                </header>
                <div className="match-editor-list">
                  {matches.map((match, index) => (
                    <MatchEditor
                      key={match.id}
                      match={match}
                      onChange={(next) => setMatches((list) => list.map((m, i) => (i === index ? next : m)))}
                      onRemove={() => setMatches((list) => list.filter((_, i) => i !== index))}
                    />
                  ))}
                </div>
              </div>

              {validationError && (
                <div className="notice tone-error" role="alert">
                  <Icon name="alert" />
                  <p>{validationError}</p>
                </div>
              )}

              <div className="action-bar">
                <label className="checkbox">
                  <input type="checkbox" checked={hasMetadata} onChange={(e) => setHasMetadata(e.target.checked)} />
                  Includes match-level metadata
                </label>
                <div className="button-row">
                  <button type="button" className="button secondary" onClick={skipDetails}>
                    Skip details
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={continueToReview}
                    disabled={!event.eventCode || !event.eventDate}
                  >
                    Review
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 'review' && videoFile && metadata && (
            <div className="form-stack">
              {uploadError && (
                <div className="notice tone-error" role="alert">
                  <Icon name="alert" />
                  <div>
                    <p>{uploadError.message}</p>
                    {uploadError.errors?.length ? (
                      <ul>
                        {uploadError.errors.map((err) => (
                          <li key={`${err.field}-${err.message}`}>
                            {err.field}: {err.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              )}

              <div className="panel review-card">
                <div className="review-media">
                  {thumbnailUrl ? <img src={thumbnailUrl} alt="" /> : <Icon name="video" />}
                </div>
                <div className="review-body">
                  <h2>{metadata.description || metadata.title}</h2>
                  <h3 className="review-code">{metadata.eventInfo.eventCode}</h3>
                  <dl className="spec-list">
                    <div>
                      <dt>Date</dt>
                      <dd>{formatDate(metadata.eventInfo.date, 'MMMM d, yyyy')}</dd>
                    </div>
                    <div>
                      <dt>Venue</dt>
                      <dd>{metadata.eventInfo.venue}</dd>
                    </div>
                    <div>
                      <dt>Season</dt>
                      <dd>{metadata.eventInfo.season}</dd>
                    </div>
                    <div>
                      <dt>Matches</dt>
                      <dd>{metadata.matches.length}</dd>
                    </div>
                    <div>
                      <dt>Video</dt>
                      <dd>
                        {videoFile.name} · {formatBytes(videoFile.size)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <details className="disclosure">
                <summary>
                  Metadata JSON
                  {cheveron_down()}
                </summary>
                <pre className="code-block">{JSON.stringify(metadata, null, 2)}</pre>
              </details>

              {uploadLoading && (
                <div className={progress.stalled ? 'panel upload-progress is-stalled' : 'panel upload-progress'}>
                  <div className="progress-head">
                    <p>{progress.percent >= 100 ? 'Processing on the server…' : progress.stalled ? 'Upload stalled' : 'Uploading…'}</p>
                    <span>{progress.percent.toFixed(1)}%</span>
                  </div>
                  <div className="progress-track" role="progressbar" aria-valuenow={Math.round(progress.percent)} aria-valuemin={0} aria-valuemax={100}>
                    <span style={{ transform: `scaleX(${progress.percent / 100})` }} />
                  </div>
                  <div className="progress-foot txt-light">
                    <span>
                      {formatBytes(progress.loaded)} of {formatBytes(progress.total || videoFile.size)}
                    </span>
                    {progress.speed > 0 && !progress.stalled && progress.percent < 100 && (
                      <span>
                        {formatBytes(progress.speed)}/s{eta ? ` · ${eta} left` : ''}
                      </span>
                    )}
                  </div>
                  {progress.stalled && (
                    <p className="field-error">
                      No data has been sent for 10 seconds. The connection may have dropped or the file may exceed the
                      server’s size limit. Refresh and try again if it doesn’t resume.
                    </p>
                  )}
                </div>
              )}

              <div className="action-bar">
                <button type="button" className="button secondary" onClick={() => setStep('details')} disabled={uploadLoading}>
                  Edit details
                </button>
                <button type="button" className="button primary" onClick={startUpload} disabled={uploadLoading}>
                  {uploadLoading ? <Spinner label="Uploading" /> : 'Upload stream'}
                </button>
              </div>
            </div>
          )}

          {step === 'done' && (
            <div className="panel empty-state">
              <span className="success-mark">
                <Icon name="check" />
              </span>
              <h2>Stream uploaded</h2>
              <p className="lede">It’s now live in the archive.</p>
              <div className="button-row">
                <Link className="button primary" to={uploadedSlug ? `/stream/${uploadedSlug}` : '/'}>
                  {uploadedSlug ? 'View the stream' : 'View the archive'}
                </Link>
                <button type="button" className="button secondary" onClick={reset}>
                  Upload another
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
};

export default UploadPage;
