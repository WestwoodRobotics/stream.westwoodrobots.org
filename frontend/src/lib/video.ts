import { StreamMetadata } from '../types';
import { BACKEND_ORIGIN, R2_PUBLIC_URL } from './config';

const isAbsolute = (url: string) => /^https?:\/\//.test(url);

export const getVideoCandidates = (stream: Pick<StreamMetadata, 'videoUrl' | 'slug'>): string[] => {
  const { videoUrl, slug } = stream;
  const candidates: string[] = [];

  if (videoUrl && isAbsolute(videoUrl)) {
    candidates.push(videoUrl.replace(/^http:\/\/localhost:\d+/, BACKEND_ORIGIN));
  }

  if (slug) {
    const baseSlug = slug.replace(/-\d{13}$/, '');
    [slug, baseSlug].forEach((key) => candidates.push(`${R2_PUBLIC_URL}/videos/${key}/${key}.mp4`));
  }

  if (videoUrl && !isAbsolute(videoUrl)) {
    candidates.push(`${BACKEND_ORIGIN}${videoUrl.startsWith('/') ? '' : '/uploads/'}${videoUrl}`);
  }

  return Array.from(new Set(candidates));
};
