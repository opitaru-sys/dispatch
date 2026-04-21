import React from 'react';
import { Shuffle, FileText, BookOpen, Calendar } from 'lucide-react';

export const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida",
  "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine",
  "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
  "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma",
  "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah",
  "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
  "District of Columbia", "Puerto Rico"
];

// Exported so App.tsx can use it for OCR-mode random searches
export const HISTORICAL_POOL = [
  { state: "New York", date: "1912-04-16" }, // Titanic sinking reported
  { state: "Illinois", date: "1871-10-10" }, // Great Chicago Fire
  { state: "California", date: "1906-04-19" }, // San Francisco Earthquake
  { state: "District of Columbia", date: "1865-04-15" }, // Lincoln Assassinated
  { state: "Texas", date: "1900-09-10" }, // Galveston Hurricane
  { state: "Pennsylvania", date: "1863-07-04" }, // Battle of Gettysburg ends
  { state: "Ohio", date: "1903-12-18" }, // Wright Brothers flight
  { state: "New York", date: "1918-11-12" }, // WWI Armistice
  { state: "Virginia", date: "1865-04-10" }, // Lee surrenders at Appomattox
  { state: "Florida", date: "1898-02-16" }, // USS Maine explodes
  { state: "Michigan", date: "1908-10-02" }, // Model T introduced
  { state: "Arizona", date: "1912-02-15" }  // Arizona statehood
];

export function getRandomParams(): { state: string; date: string } {
  if (Math.random() < 0.5) {
    const event = HISTORICAL_POOL[Math.floor(Math.random() * HISTORICAL_POOL.length)];
    return { state: event.state, date: event.date };
  } else {
    const randomState = US_STATES[Math.floor(Math.random() * US_STATES.length)];
    
    const start = new Date(1890, 0, 1).getTime();
    const end = new Date(1922, 11, 31).getTime();
    const randomTime = new Date(start + Math.random() * (end - start));
    
    const yyyy = randomTime.getFullYear();
    const mm = String(randomTime.getMonth() + 1).padStart(2, '0');
    const dd = String(randomTime.getDate()).padStart(2, '0');
    const randomDate = `${yyyy}-${mm}-${dd}`;

    return { state: randomState, date: randomDate };
  }
}

interface Props {
  selectedState: string;
  selectedDate: string; // YYYY-MM-DD
  onStateChange: (state: string) => void;
  onDateChange: (date: string) => void;
  onSearch: (stateOverride?: string, dateOverride?: string) => void;
  onRandom: () => void;
  onRandomWithOcr: () => void;
  requireOcr: boolean;
  onRequireOcrChange: (value: boolean) => void;
  onThisDay: () => void;
  isLoading: boolean;
}

export const SearchControls: React.FC<Props> = ({
  selectedState,
  selectedDate,
  onStateChange,
  onDateChange,
  onSearch,
  onRandom,
  onRandomWithOcr,
  requireOcr,
  onRequireOcrChange,
  onThisDay,
  isLoading
}) => {
  const handleRandom = () => {
    if (requireOcr) {
      onRandomWithOcr();
    } else {
      onRandom();
    }
  };

  return (
    <div className="controls-card">
      <div className="controls-section-header">
        <span>Search the Archive</span>
      </div>
      <div className="controls-body">
      <div className="control-group">
        <label htmlFor="state-select">US State</label>
        <select
          id="state-select"
          className="input-field"
          value={selectedState}
          onChange={(e) => onStateChange(e.target.value)}
          disabled={isLoading}
        >
          <option value="" disabled>Select a state</option>
          {US_STATES.map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="control-group">
        <label htmlFor="date-input">Date (1770 - 1963)</label>
        <input
          id="date-input"
          type="date"
          className="input-field"
          min="1770-01-01"
          max="1963-12-31"
          value={selectedDate}
          onChange={(e) => onDateChange(e.target.value)}
          disabled={isLoading}
        />
      </div>

      <button
        className="btn"
        onClick={() => onSearch()}
        disabled={isLoading || !selectedState || !selectedDate}
      >
        <FileText size={18} />
        Pull the Dispatch
      </button>

      <div className="shuffle-group">
        <button
          className="btn btn-secondary shuffle-btn"
          onClick={handleRandom}
          disabled={isLoading}
          title={requireOcr ? 'Random page with readable text' : 'Random page'}
        >
          <Shuffle size={18} />
        </button>
        <div className="ocr-toggle-row">
          <button
            className={`ocr-toggle-btn${requireOcr ? ' active' : ''}`}
            onClick={() => onRequireOcrChange(!requireOcr)}
            disabled={isLoading}
          >
            <BookOpen size={13} />
            {requireOcr ? 'With text ✓' : 'With text'}
          </button>
          <div className="ocr-help-icon" aria-label="What is 'With text'?">
            ?
            <div className="ocr-help-tooltip">
              <strong>With text</strong> — only finds pages where the Library of Congress has digitized readable text via OCR. Lets you search inside the article using the reader panel.
            </div>
          </div>
        </div>
      </div>

      <div className="discover-row">
        <button
          className="btn btn-discover"
          onClick={onThisDay}
          disabled={isLoading}
          title="See what was on the front page on today's date in history"
        >
          <Calendar size={14} />
          On This Day in History
        </button>
      </div>
      </div>
    </div>
  );
};
