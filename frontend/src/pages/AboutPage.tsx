import React from 'react';

const stack = [
  ['Frontend', 'React, TypeScript, Redux Toolkit, Vite'],
  ['Backend', 'Node.js, Express, TypeScript'],
  ['Database', 'MongoDB'],
  ['Video storage', 'Cloudflare R2'],
  ['Match data', 'FIRST Tech Challenge Events API'],
];

const AboutPage: React.FC = () => (
  <>
    <section className="page-hero compact-hero">
      <div className="section-inner">
        <div className="page-heading">
          <h1>About</h1>
        </div>
      </div>
    </section>

    <section className="content-section">
      <div className="section-inner resource-grid">
        <article className="feature-card resource-card">
          <h2>Credits</h2>
          <p className="txt-light">
            Built by Mikhail Gundogdu, Westwood Robotics Information Committee, and Teams 17113 Hunga Munga and 20240 Slingshot.
          </p>
        </article>

        <article className="feature-card resource-card">
          <h2>Built With</h2>
          <dl className="spec-list">
            {stack.map(([term, value]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </article>
      </div>
    </section>

    <section className="content-section">
      <div className="section-inner legal">
        <p>
          <i>FIRST</i>®, <i>FIRST</i>® Tech Challenge, FTC®, and all related game names and logos are trademarks of For
          Inspiration and Recognition of Science and Technology (<i>FIRST</i>®). Livestream content is licensed under{' '}
          <a className="txt-ul" href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY 4.0
          </a>
          , excluding third-party content.
        </p>
      </div>
    </section>
  </>
);

export default AboutPage;
