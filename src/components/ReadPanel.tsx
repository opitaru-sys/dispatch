import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Search } from 'lucide-react';
import { fetchOcrText } from '../lib/locApi';

interface ReadPanelProps {
  imageUrl: string;
  onClose: () => void;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) {
    return <pre className="ocr-text">{text}</pre>;
  }

  const regex = new RegExp(`(${escapeRegex(query)})`, 'gi');
  const parts = text.split(regex);

  return (
    <pre className="ocr-text">
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={i} className="ocr-highlight">{part}</mark>
        ) : (
          part
        )
      )}
    </pre>
  );
}

export const ReadPanel: React.FC<ReadPanelProps> = ({ imageUrl, onClose }) => {
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isVisible, setIsVisible] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Trigger slide-up animation on mount (mobile)
  useEffect(() => {
    requestAnimationFrame(() => setIsVisible(true));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setOcrText(null);

    fetchOcrText(imageUrl)
      .then(text => { if (!cancelled) setOcrText(text); })
      .catch(err => { if (!cancelled) setError(err.message || 'Text not available for this page.'); })
      .finally(() => { if (!cancelled) setIsLoading(false); });

    return () => { cancelled = true; };
  }, [imageUrl]);

  useEffect(() => {
    if (!isLoading && !error && searchRef.current) {
      searchRef.current.focus();
    }
  }, [isLoading, error]);

  const handleClose = useCallback(() => {
    setIsVisible(false);
    // Let the slide-down animation finish before unmounting
    setTimeout(onClose, 350);
  }, [onClose]);

  const matchCount = (() => {
    if (!searchQuery.trim() || !ocrText) return 0;
    const regex = new RegExp(escapeRegex(searchQuery), 'gi');
    return (ocrText.match(regex) || []).length;
  })();

  return (
    <>
      {/* Mobile backdrop */}
      <div className="panel-backdrop" onClick={handleClose} />

      <div className={`read-panel${isVisible ? ' panel-visible' : ''}`}>
        {/* Mobile drag handle */}
        <div className="read-panel-drag-handle" onClick={handleClose}>
          <div className="drag-handle-pill" />
        </div>

        {/* Header: search + close */}
        <div className="read-panel-header">
          <div className="read-panel-search">
            <Search size={15} className="search-icon" />
            <input
              ref={searchRef}
              type="text"
              placeholder="Search this page..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="search-input"
              disabled={isLoading || !!error}
            />
            {searchQuery && (
              <span className="search-match-count">
                {matchCount > 0 ? `${matchCount} match${matchCount !== 1 ? 'es' : ''}` : 'no matches'}
              </span>
            )}
          </div>
          <button className="panel-close-btn" onClick={handleClose} aria-label="Close reader">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="read-panel-body">
          {isLoading && (
            <div className="panel-loading">
              <div className="typewriter">Transcribing the archive...</div>
            </div>
          )}

          {error && !isLoading && (
            <div className="panel-error">
              {error}
            </div>
          )}

          {ocrText && !isLoading && (
            <HighlightedText text={ocrText} query={searchQuery} />
          )}
        </div>

        {/* Footer note */}
        <div className="read-panel-footer">
          Text extracted automatically — some errors are normal for century-old newsprint.
        </div>
      </div>
    </>
  );
};
