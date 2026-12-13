import React from 'react';

interface State {
  error: Error | null;
}

class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <section className="content-section">
        <div className="section-inner empty-state">
          <h1>Something went wrong</h1>
          <p className="lede">This page failed to load. Reloading usually fixes it.</p>
          <div className="button-row">
            <button type="button" className="button primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
            <a className="button secondary" href="/">
              Go to the archive
            </a>
          </div>
          {import.meta.env.DEV && <pre className="code-block">{this.state.error.stack || this.state.error.message}</pre>}
        </div>
      </section>
    );
  }
}

export default ErrorBoundary;
