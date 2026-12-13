import React from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { dismissNote, Note } from '../store/slices/noteSlice';
import { close } from '../icons';

const Announcements: React.FC = () => {
  const dispatch = useAppDispatch();
  const { notes, dismissedIds } = useAppSelector((state) => state.note);
  const visible = notes.filter((note) => note.active && !dismissedIds.includes(note.id));

  if (visible.length === 0) return null;

  return (
    <div className="announcements" role="region" aria-label="Announcements">
      {visible.map((note) => (
        <div key={note.id} className={`announcement tone-${note.color}`}>
          <div className="announcement-inner">
            <p>{note.message}</p>
            {note.dismissible && (
              <button
                type="button"
                className="icon-button sm"
                aria-label="Dismiss announcement"
                onClick={() => dispatch(dismissNote(note.id))}
              >
                {close()}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

export default Announcements;
