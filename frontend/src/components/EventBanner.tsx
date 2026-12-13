import React from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { dismissBanner, extractYouTubeId, getYouTubeThumbnail, isBannerVisible } from '../store/slices/bannerSlice';
import { formatDate } from '../lib/format';
import Icon from './Icon';
import { ref } from '../icons';
import Modal from './Modal';

const isSameDay = (value: string) => new Date(value).toDateString() === new Date().toDateString();

const EventBanner: React.FC = () => {
  const dispatch = useAppDispatch();
  const { banners, dismissedIds } = useAppSelector((state) => state.banner);
  const banner = banners.find((item) => isBannerVisible(item) && !dismissedIds.includes(item.id));

  if (!banner) return null;

  const youtubeId = extractYouTubeId(banner.youtubeUrl);
  const watchUrl = youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : banner.youtubeUrl;
  const rankingsUrl = banner.ftcEventsUrl ? banner.ftcEventsUrl.replace(/\/?$/, '/rankings') : '';
  const today = isSameDay(banner.eventDate);
  const upcoming = new Date(banner.eventDate) > new Date() && !today;
  const close = () => dispatch(dismissBanner(banner.id));

  return (
    <Modal
      open
      onClose={close}
      size="md"
      eyebrow={
        today ? (
          <span className="live-label">
            <span className="live-dot" aria-hidden="true" />
            Streaming today
          </span>
        ) : upcoming ? (
          `Upcoming · ${formatDate(banner.eventDate, 'EEEE, MMMM d')}`
        ) : (
          formatDate(banner.eventDate, 'EEEE, MMMM d')
        )
      }
      title={banner.title}
      footer={
        <>
          <button type="button" className="button secondary" onClick={close}>
            Not now
          </button>
          {watchUrl && (
            <a className="button primary" href={watchUrl} target="_blank" rel="noopener noreferrer">
              <Icon name="play" />
              {today ? 'Watch live' : 'Open stream'}
            </a>
          )}
        </>
      }
    >
      {youtubeId && (
        <a className="banner-media" href={watchUrl} target="_blank" rel="noopener noreferrer" aria-label="Watch on YouTube">
          <img src={getYouTubeThumbnail(youtubeId)} alt="" />
          <span className="banner-play" aria-hidden="true">
            <Icon name="play" />
          </span>
        </a>
      )}
      {banner.description && <p className="banner-description">{banner.description}</p>}
      {banner.ftcEventsUrl && (
        <div className="link-list">
          <a className="text-link" href={banner.ftcEventsUrl} target="_blank" rel="noopener noreferrer">
            Event page on FTC Events {ref()}
          </a>
          <a className="text-link" href={rankingsUrl} target="_blank" rel="noopener noreferrer">
            Live rankings {ref()}
          </a>
        </div>
      )}
    </Modal>
  );
};

export default EventBanner;
