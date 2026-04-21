import React, { useState } from 'react';
import { X, Newspaper } from 'lucide-react';
import { US_STATES } from './SearchControls';

interface Props {
  onSearch: (state: string, date: string) => void;
  onClose: () => void;
}

export const BornModal: React.FC<Props> = ({ onSearch, onClose }) => {
  const [date, setDate] = useState('');
  const [state, setState] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !state) return;
    onSearch(state, date);
    onClose();
  };

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="born-modal-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>

        <Newspaper size={28} className="modal-icon" />
        <h2 className="modal-title" id="born-modal-title">Find Your Front Page</h2>
        <p className="modal-subtitle">
          Enter your birthday and the state you were born in. We'll pull the newspaper
          from that exact day.
        </p>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="control-group">
            <label htmlFor="born-date">Your Birthday</label>
            <input
              id="born-date"
              type="date"
              className="input-field"
              min="1770-01-01"
              max="1963-12-31"
              value={date}
              onChange={e => setDate(e.target.value)}
              autoFocus
            />
            {date && new Date(date) > new Date('1963-12-31') && (
              <p className="modal-date-warning">
                The archive only covers up to 1963 — but try your parents' or grandparents' birthday.
              </p>
            )}
          </div>

          <div className="control-group">
            <label htmlFor="born-state">Birth State</label>
            <select
              id="born-state"
              className="input-field"
              value={state}
              onChange={e => setState(e.target.value)}
            >
              <option value="" disabled>Select a state</option>
              {US_STATES.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <button
            className="btn btn-dispatch-primary modal-submit"
            type="submit"
            disabled={!date || !state || new Date(date) > new Date('1963-12-31')}
          >
            Pull My Front Page
          </button>
        </form>
      </div>
    </>
  );
};
