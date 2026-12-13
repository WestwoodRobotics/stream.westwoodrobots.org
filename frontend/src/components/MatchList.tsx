import React, { useMemo, useState } from 'react';
import { formatTimestamp, parseTimestamp, plural } from '../lib/format';
import Icon from './Icon';
import { ref } from '../icons';

interface Participant {
  number: number;
  name?: string;
  alliance: 'red' | 'blue';
}

interface MatchEvent {
  description: string;
  time: string;
  type?: string;
}

export interface StreamMatch {
  id?: string;
  matchNumber: number;
  startTime: string;
  endTime?: string;
  participants?: Participant[];
  scores?: { red?: number; blue?: number };
  events?: MatchEvent[];
  winner?: 'red' | 'blue' | 'tie';
  start: number;
  end: number;
}

interface Chapter {
  description: string;
  time: string;
  seconds: number;
}

interface MatchListProps {
  matches: StreamMatch[];
  chapters: Chapter[];
  currentTime: number;
  onSeek: (seconds: number) => void;
}

const phaseLabel: Record<string, string> = {
  autonomous_start: 'Auto',
  autonomous_end: 'Auto end',
  teleop_start: 'TeleOp',
  match_end: 'End',
};

const winnerOf = (match: StreamMatch) => {
  if (match.winner) return match.winner;
  const red = Number(match.scores?.red || 0);
  const blue = Number(match.scores?.blue || 0);
  if (red === blue) return red > 0 ? 'tie' : undefined;
  return red > blue ? 'red' : 'blue';
};

const AllianceLine: React.FC<{
  alliance: 'red' | 'blue';
  match: StreamMatch;
  winner?: string;
  team: string;
}> = ({ alliance, match, winner, team }) => {
  const teams = (match.participants || []).filter((p) => p.alliance === alliance);
  const score = match.scores?.[alliance];
  return (
    <span className={`alliance-line ${alliance}${winner === alliance ? ' is-winner' : ''}`}>
      <span className="alliance-dot" aria-hidden="true" />
      <span className="alliance-teams">
        {teams.length === 0
          ? '—'
          : teams.map((p) => (
              <span key={p.number} className={team && String(p.number) === team ? 'is-match' : undefined}>
                {p.number}
              </span>
            ))}
      </span>
      <span className="alliance-score">{typeof score === 'number' ? score : ''}</span>
    </span>
  );
};

const MatchList: React.FC<MatchListProps> = ({ matches, chapters, currentTime, onSeek }) => {
  const [team, setTeam] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);

  const filtered = useMemo(
    () =>
      team
        ? matches.filter((m) => (m.participants || []).some((p) => String(p.number).startsWith(team)))
        : matches,
    [matches, team]
  );

  const activeIndex = matches.findIndex((m) => currentTime >= m.start && currentTime < m.end);
  const active = activeIndex >= 0 ? matches[activeIndex] : null;

  return (
    <aside className="match-panel" aria-label="Matches">
      {matches.length > 0 && (
        <>
          <div className="match-panel-header">
            <div className="match-panel-title">
              <h2>Matches</h2>
              <span>{team ? `${filtered.length} of ${matches.length}` : plural(matches.length, 'match', 'matches')}</span>
            </div>
            <label className="input-with-icon dark">
              <Icon name="search" />
              <span className="sr-only">Filter matches by team number</span>
              <input
                className="input"
                inputMode="numeric"
                placeholder="Filter by team number"
                value={team}
                onChange={(e) => setTeam(e.target.value.replace(/\D/g, ''))}
              />
            </label>
          </div>

          <ol className="match-list">
            {filtered.map((match) => {
              const key = match.matchNumber;
              const isOpen = openId === key;
              const isActive = active === match;
              const winner = winnerOf(match);
              const phases = (match.events || []).filter((e) => e.type ? phaseLabel[e.type] : true);
              return (
                <li key={`${match.id || ''}-${key}`} className={`match${isActive ? ' is-active' : ''}${isOpen ? ' is-open' : ''}`}>
                  <button
                    type="button"
                    className="match-summary"
                    aria-expanded={isOpen}
                    onClick={() => {
                      setOpenId(isOpen ? null : key);
                      if (!isOpen) onSeek(match.start);
                    }}
                  >
                    <span className="match-number">
                      <small>Match</small>
                      {match.matchNumber}
                    </span>
                    <span className="match-alliances">
                      <AllianceLine alliance="red" match={match} winner={winner} team={team} />
                      <AllianceLine alliance="blue" match={match} winner={winner} team={team} />
                    </span>
                    <span className="match-time">
                      {isActive ? <span className="now-playing">Playing</span> : formatTimestamp(match.start)}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="match-details">
                      {phases.length > 0 && (
                        <div className="phase-row" role="group" aria-label={`Jump within match ${match.matchNumber}`}>
                          {phases.map((event) => (
                            <button
                              key={`${event.type}-${event.time}`}
                              type="button"
                              className="phase-chip"
                              onClick={() => onSeek(parseTimestamp(event.time))}
                            >
                              {(event.type && phaseLabel[event.type]) || event.description}
                              <span>{formatTimestamp(parseTimestamp(event.time))}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      <ul className="team-list">
                        {(match.participants || []).map((p) => (
                          <li key={`${p.alliance}-${p.number}`} className={p.alliance}>
                            <a href={`https://ftcscout.org/teams/${p.number}`} target="_blank" rel="noopener noreferrer">
                              <span className="team-number">{p.number}</span>
                              <span className="team-name">{p.name && p.name !== `Team ${p.number}` ? p.name : ''}</span>
                              {ref()}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
            {filtered.length === 0 && <li className="match-empty">No matches with team {team}.</li>}
          </ol>
        </>
      )}

      {chapters.length > 0 && (
        <div className="chapter-block">
          <h2>Chapters</h2>
          <ol className="chapter-list">
            {chapters.map((chapter) => (
              <li key={`${chapter.time}-${chapter.description}`}>
                <button type="button" onClick={() => onSeek(chapter.seconds)}>
                  <span>{chapter.description || 'Chapter'}</span>
                  <time>{formatTimestamp(chapter.seconds)}</time>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </aside>
  );
};

export default MatchList;
