import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { StreamMetadata } from '../types';
import { assetUrl } from '../lib/config';
import { formatDate, plural } from '../lib/format';
import { seasonName } from '../lib/seasons';
import Icon from './Icon';

const StreamCard: React.FC<{ stream: StreamMetadata }> = ({ stream }) => {
  const [thumbFailed, setThumbFailed] = useState(false);
  const thumb = assetUrl(stream.thumbnailUrl);
  const title = stream.description || stream.title || stream.eventCode;
  const matchCount = Array.isArray(stream.matches) ? stream.matches.length : 0;

  return (
    <Link to={`/stream/${stream.slug || stream.id}`} className="stream-card">
      <div className="stream-thumb">
        {thumb && !thumbFailed ? (
          <img src={thumb} alt="" loading="lazy" onError={() => setThumbFailed(true)} />
        ) : (
          <span className="thumb-fallback" aria-hidden="true">
            <Icon name="video" />
          </span>
        )}
        <span className="thumb-play" aria-hidden="true">
          <Icon name="play" />
        </span>
      </div>
      <div className="stream-body">
        <p className="stream-meta">
          <span className="event-code">{stream.eventCode}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={stream.date}>{formatDate(stream.date)}</time>
        </p>
        <h3>{title}</h3>
        <p className="stream-venue">{stream.venue}</p>
        <div className="stream-footer">
          {seasonName(stream.season) && <span className="tag">{seasonName(stream.season)}</span>}
          {matchCount > 0 && <span className="txt-light">{plural(matchCount, 'match', 'matches')}</span>}
        </div>
      </div>
    </Link>
  );
};

export const StreamCardSkeleton: React.FC = () => (
  <div className="stream-card is-skeleton" aria-hidden="true">
    <div className="stream-thumb skeleton" />
    <div className="stream-body">
      <span className="skeleton line short" />
      <span className="skeleton line" />
      <span className="skeleton line medium" />
    </div>
  </div>
);

export default StreamCard;
