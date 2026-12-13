import React from 'react';
import { useNavigate } from 'react-router-dom';

const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <section className="not-found-page">
      <div className="not-found-panel">
        <h1>404 — Page not found</h1>
        <button type="button" onClick={() => navigate('/')} className="button secondary">
          Take me home
        </button>
      </div>
    </section>
  );
};

export default NotFoundPage;
