import React, { useEffect, useMemo, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { fetchStreams } from '../store/slices/streamsSlice';
import { clearFilters, fetchFilterOptions, setFilters } from '../store/slices/filtersSlice';
import { StreamMetadata, StreamQueryParams } from '../types';
import apiClient from '../services/api';
import StreamCard, { StreamCardSkeleton } from '../components/StreamCard';
import Pagination from '../components/Pagination';
import Icon from '../components/Icon';
import { plural } from '../lib/format';
import { fallbackSummaries, resolveSeason, seasonLabel, SeasonSummary } from '../lib/seasons';

type SortKey = 'newest' | 'oldest' | 'points';

const sortParams: Record<SortKey, Pick<StreamQueryParams, 'sortBy' | 'sortDir'>> = {
  newest: { sortBy: 'date', sortDir: 'desc' },
  oldest: { sortBy: 'date', sortDir: 'asc' },
  points: { sortBy: 'points', sortDir: 'desc' },
};

const sortKeyOf = (filters: StreamQueryParams): SortKey =>
  filters.sortBy === 'points' ? 'points' : filters.sortDir === 'asc' ? 'oldest' : 'newest';

const seasonKey = (stream: StreamMetadata) => resolveSeason(stream.season)?.game ?? (stream.season || 'Other');

const groupBySeason = (streams: StreamMetadata[]) =>
  streams.reduce<Array<{ key: string; streams: StreamMetadata[] }>>((groups, stream) => {
    const key = seasonKey(stream);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.streams.push(stream);
    else groups.push({ key, streams: [stream] });
    return groups;
  }, []);

const useSeasons = (fallbackNames: string[] | undefined) => {
  const [summaries, setSummaries] = useState<SeasonSummary[] | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .getSeasonDetails()
      .then((response) => active && response.success && response.data && setSummaries(response.data.seasons))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return summaries ?? fallbackSummaries(fallbackNames);
};

const ArchivePage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { streams, pagination, loading, error } = useAppSelector((state) => state.streams);
  const { options, currentFilters } = useAppSelector((state) => state.filters);
  const seasons = useSeasons(options?.seasons);
  const [draft, setDraft] = useState({
    description: currentFilters.description || '',
    eventCode: currentFilters.eventCode || '',
    team: currentFilters.team || '',
  });

  const hasFilters = Boolean(
    currentFilters.description || currentFilters.eventCode || currentFilters.team || currentFilters.season
  );

  useEffect(() => {
    dispatch(fetchStreams(currentFilters));
  }, [dispatch, currentFilters]);

  useEffect(() => {
    if (!options) dispatch(fetchFilterOptions());
  }, [dispatch, options]);

  const totalStreams = seasons.reduce((sum, s) => sum + Math.max(0, s.streamCount), 0);
  const groups = useMemo(() => groupBySeason(streams), [streams]);
  const grouped = !currentFilters.season && currentFilters.sortBy !== 'points';

  const apply = (patch: Partial<StreamQueryParams>) => dispatch(setFilters({ ...patch, page: 1 }));

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    apply({
      description: draft.description.trim(),
      eventCode: draft.eventCode.trim(),
      team: draft.team.trim(),
    });
  };

  const reset = () => {
    setDraft({ description: '', eventCode: '', team: '' });
    dispatch(clearFilters());
  };

  const changePage = (page: number) => {
    dispatch(setFilters({ page }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showSkeleton = loading && streams.length === 0;
  const total = pagination?.total ?? streams.length;

  const seasonTabs = seasons.filter(
    (s) => s.current || s.streamCount !== 0 || resolveSeason(s.name)?.game === resolveSeason(currentFilters.season)?.game
  );
  const activeSeason = resolveSeason(currentFilters.season)?.game ?? currentFilters.season ?? '';

  return (
    <>
      <section className="archive-top">
        <div className="section-inner">
          <h1 className="sr-only">FTC Archive</h1>
          <div className="season-tabs" role="group" aria-label="Season">
            <button
              type="button"
              className={!activeSeason ? 'season-tab is-active' : 'season-tab'}
              aria-pressed={!activeSeason}
              onClick={() => apply({ season: '' })}
            >
              All seasons
              {totalStreams > 0 && <span className="season-tab-count">{totalStreams}</span>}
            </button>
            {seasonTabs.map((s) => {
              const known = resolveSeason(s.name);
              const key = known?.game ?? s.name;
              const active = activeSeason === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={active ? 'season-tab is-active' : 'season-tab'}
                  aria-pressed={active}
                  onClick={() => apply({ season: key })}
                >
                  {known ? `${known.game}™` : s.name}
                  {known && <span className="season-tab-year">{known.label}</span>}
                  {s.streamCount >= 0 && <span className="season-tab-count">{s.streamCount}</span>}
                </button>
              );
            })}
          </div>

          <form className="filter-bar" onSubmit={onSubmit} role="search">
            <label className="field field-grow">
              <span className="sr-only">Event name</span>
              <span className="input-with-icon">
                <Icon name="search" />
                <input
                  className="input"
                  type="search"
                  placeholder="Search events"
                  value={draft.description}
                  onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                />
              </span>
            </label>
            <label className="field">
              <span className="sr-only">Event code</span>
              <input
                className="input"
                placeholder="Event code"
                value={draft.eventCode}
                onChange={(e) => setDraft((d) => ({ ...d, eventCode: e.target.value.toUpperCase() }))}
              />
            </label>
            <label className="field">
              <span className="sr-only">Team number</span>
              <input
                className="input"
                inputMode="numeric"
                placeholder="Team #"
                value={draft.team}
                onChange={(e) => setDraft((d) => ({ ...d, team: e.target.value.replace(/\D/g, '') }))}
              />
            </label>
            <label className="field">
              <span className="sr-only">Sort</span>
              <select
                className="input"
                value={sortKeyOf(currentFilters)}
                onChange={(e) => apply(sortParams[e.target.value as SortKey])}
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="points">Top scores</option>
              </select>
            </label>
            <button type="submit" className="button primary filter-submit">
              Search
            </button>
          </form>
        </div>
      </section>

      <section className="content-section archive-results">
        <div className="section-inner">
          {hasFilters && (
            <div className="results-bar">
              <p className="txt-light" aria-live="polite">
                {showSkeleton ? 'Loading streams…' : `${plural(total, 'stream')} match your filters`}
              </p>
              <button type="button" className="text-link" onClick={reset}>
                Clear filters
              </button>
            </div>
          )}

          {error && (
            <div className="notice tone-error" role="alert">
              <Icon name="alert" />
              <p>{error}</p>
              <button type="button" className="button secondary sm" onClick={() => dispatch(fetchStreams(currentFilters))}>
                Try again
              </button>
            </div>
          )}

          {showSkeleton ? (
            <div className="stream-grid">
              {Array.from({ length: 8 }, (_, i) => (
                <StreamCardSkeleton key={i} />
              ))}
            </div>
          ) : streams.length === 0 && !error ? (
            <div className="empty-state">
                <h2>No streams found</h2>
                <p className="lede">
                  {currentFilters.season && !currentFilters.description && !currentFilters.eventCode && !currentFilters.team
                    ? `No ${seasonLabel(currentFilters.season)} streams have been posted yet.`
                    : 'Try a different event name, team number or season.'}
                </p>
                {hasFilters && (
                  <button type="button" className="button secondary" onClick={reset}>
                    Clear filters
                  </button>
                )}
              </div>
          ) : grouped ? (
            <div className={loading ? 'season-groups is-refreshing' : 'season-groups'} aria-busy={loading}>
              {groups.map((group) => {
                const known = resolveSeason(group.key);
                return (
                  <section key={group.key} className="season-group" aria-label={seasonLabel(group.key)}>
                    <div className="section-heading inline">
                      <h2>{known ? `${known.game}™` : group.key}</h2>
                      {known && <p className="txt-light">{known.label} season</p>}
                    </div>
                    <div className="stream-grid">
                      {group.streams.map((stream) => (
                        <StreamCard key={stream.id} stream={stream} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className={loading ? 'stream-grid is-refreshing' : 'stream-grid'} aria-busy={loading}>
              {streams.map((stream) => (
                <StreamCard key={stream.id} stream={stream} />
              ))}
            </div>
          )}

          {pagination && <Pagination page={pagination.page} pages={pagination.pages} onChange={changePage} />}
        </div>
      </section>
    </>
  );
};

export default ArchivePage;
