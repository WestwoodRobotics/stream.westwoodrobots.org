import React from 'react';

const Spinner: React.FC<{ label?: string }> = ({ label = 'Loading' }) => (
  <span className="spinner" role="status">
    <span className="sr-only">{label}</span>
  </span>
);

export default Spinner;
