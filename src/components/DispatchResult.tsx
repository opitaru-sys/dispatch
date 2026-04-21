import React, { useState, useCallback, useEffect } from 'react';
import type { DispatchItem } from '../lib/locApi';
import { checkOcrAvailable } from '../lib/locApi';
import { Share2, ExternalLink, ImageOff, Shuffle, BookOpen, Download } from 'lucide-react';
import { ReadPanel } from './ReadPanel';
import { generateShareCard, downloadBlob } from '../lib/shareCard';

interface Props {
  isLoading: boolean;
  error: string | null;
  dispatchData: DispatchItem | null;
  onRandom: () => void;
}

export const DispatchResult: React.FC<Props> = ({ isLoading, error, dispatchData, onRandom }) => {
  const [copied, setCopied] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  // Index into dispatchData.imageUrls — increments on each load failure to try the next size
  const [imgUrlIndex, setImgUrlIndex] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  // null = checking, false = not available, true = available
  const [ocrAvailable, setOcrAvailable] = useState<boolean | null>(null);

  const allImgUrls = dispatchData?.imageUrls ?? [];
  const currentImgUrl = allImgUrls[imgUrlIndex] ?? '';
  const imgError = imgUrlIndex >= allImgUrls.length && allImgUrls.length > 0;

  const handleImgError = useCallback(() => {
    setImgUrlIndex(i => i + 1); // try next fallback size
    setImgLoaded(false);
  }, []);

  const handleImgLoad = useCallback(() => {
    setImgLoaded(true);
  }, []);

  // Reset state and check OCR availability whenever a new dispatch loads
  useEffect(() => {
    let cancelled = false;
    setImgUrlIndex(0);
    setImgLoaded(false);
    setOcrAvailable(null);

    if (!dispatchData?.id) {
      setIsPanelOpen(false);
      return;
    }

    if (dispatchData.hasOcr) {
      // Confirmed with OCR — skip the network round-trip and open the reader
      setOcrAvailable(true);
      setIsPanelOpen(true);
    } else {
      setIsPanelOpen(false);
      checkOcrAvailable(dispatchData.imageUrl).then(result => {
        if (!cancelled) setOcrAvailable(result);
      });
    }

    return () => { cancelled = true; };
  }, [dispatchData?.id, dispatchData?.imageUrl]);

  const handleShare = () => {
    if (!dispatchData) return;
    const url = new URL(window.location.href);
    url.searchParams.set('date', dispatchData.date);
    navigator.clipboard.writeText(url.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveCard = async () => {
    if (!dispatchData || savingCard) return;
    setSavingCard(true);
    try {
      const blob = await generateShareCard(dispatchData);
      const filename = `dispatch-${dispatchData.date}.png`;
      downloadBlob(blob, filename);
    } catch (e) {
      console.error('Share card generation failed', e);
    } finally {
      setSavingCard(false);
    }
  };

  if (isLoading) {
    return (
      <div className="result-card">
        <div className="loading-container">
          <div className="typewriter">Pulling from the archive...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="result-card">
        <div className="error-message">
          <strong>Error:</strong> {error}
        </div>
      </div>
    );
  }

  if (!dispatchData) return null;

  return (
    <div className="result-card" id="dispatch-result">
      {!dispatchData.isExactMatch && (
        <div className="warning-banner">
          Note: No exact match found. Displaying the closest available date: {formatDate(dispatchData.date)}
        </div>
      )}

      <div className="result-meta">
        <h2 className="result-title">{dispatchData.title}</h2>
        <div className="result-details">
          {dispatchData.city.join(', ')} • {formatDate(dispatchData.date)}
        </div>
      </div>

      {/* Image + optional side panel */}
      <div className={`dispatch-content-row${isPanelOpen ? ' panel-open' : ''}`}>
        <div className="newspaper-image-container" style={{ position: 'relative', minHeight: '300px' }}>
          {currentImgUrl && !imgLoaded && !imgError && (
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}>
              <div className="typewriter" style={{ opacity: 0.6 }}>Developing image...</div>
            </div>
          )}

          {currentImgUrl && !imgError ? (
            /* Render with key so React replaces the element (and fires onError) when URL changes */
            <img
              key={currentImgUrl}
              src={currentImgUrl}
              alt={`Front page of ${dispatchData.title} on ${formatDate(dispatchData.date)}`}
              className="newspaper-img"
              loading="eager"
              onError={handleImgError}
              onLoad={handleImgLoad}
              style={{ opacity: imgLoaded ? 1 : 0, transition: 'opacity 0.3s ease' }}
            />
          ) : imgError ? (
            /* All fallback sizes exhausted */
            <div className="img-fallback">
              <ImageOff size={40} style={{ marginBottom: '0.75rem', opacity: 0.35 }} />
              <p className="img-fallback-title">Image failed to load.</p>
              <p className="img-fallback-sub">The file exists in the archive but couldn't be retrieved right now.</p>
              <div className="img-fallback-actions">
                <button className="btn btn-dispatch-primary" onClick={() => setImgUrlIndex(0)}>
                  Retry Image
                </button>
                <button className="btn btn-secondary" onClick={onRandom}>
                  <Shuffle size={16} /> Try Another Dispatch
                </button>
                <a href={dispatchData.locUrl} target="_blank" rel="noopener noreferrer" className="loc-external-link">
                  View record on Library of Congress <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
                </a>
              </div>
            </div>
          ) : (
            /* No image URL at all — genuinely not digitized */
            <div className="img-fallback">
              <ImageOff size={40} style={{ marginBottom: '0.75rem', opacity: 0.35 }} />
              <p className="img-fallback-title">No image on file for this issue.</p>
              <p className="img-fallback-sub">The Library of Congress hasn't digitized an image for this page, but the record exists.</p>
              <div className="img-fallback-actions">
                <button className="btn btn-dispatch-primary" onClick={onRandom}>
                  <Shuffle size={16} /> Try Another Dispatch
                </button>
                <a href={dispatchData.locUrl} target="_blank" rel="noopener noreferrer" className="loc-external-link">
                  View record on Library of Congress <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
                </a>
              </div>
            </div>
          )}
        </div>

        {isPanelOpen && (
          <ReadPanel
            imageUrl={dispatchData.imageUrl}
            onClose={() => setIsPanelOpen(false)}
          />
        )}
      </div>

      <div className="actions-area">
        {/* Primary CTA — only shown when OCR text is confirmed available */}
        {ocrAvailable === true && (
          <div className="actions-primary">
            <div className="btn-read-wrapper">
              <button
                className={`btn btn-dispatch-primary${isPanelOpen ? ' btn-active' : ''}`}
                onClick={() => setIsPanelOpen(p => !p)}
              >
                <BookOpen size={18} />
                {isPanelOpen ? 'Close Reader' : 'Read This Page'}
              </button>
              <span className="btn-read-tooltip">
                Powered by automatic text recognition. Quality varies by page age and condition.
              </span>
            </div>
          </div>
        )}

        {/* Secondary actions */}
        <div className="actions-secondary">
          <button className="btn btn-secondary" onClick={onRandom}>
            <Shuffle size={16} />
            Another Random Dispatch
          </button>
          <button className="btn btn-secondary" onClick={handleShare}>
            <Share2 size={16} />
            {copied ? 'Link Copied!' : 'Share Link'}
          </button>
          <button className="btn btn-secondary" onClick={handleSaveCard} disabled={savingCard}>
            <Download size={16} />
            {savingCard ? 'Generating...' : 'Save Card'}
          </button>
        </div>

        {/* Tertiary — external link */}
        <div className="actions-tertiary">
          <a
            href={dispatchData.locUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="loc-external-link"
          >
            View original on Library of Congress
            <ExternalLink size={13} style={{ marginLeft: '0.35rem', verticalAlign: 'middle' }} />
          </a>
        </div>
      </div>
    </div>
  );
};

function formatDate(dateStr: string) {
  if (dateStr.length !== 8) return dateStr;
  const year = dateStr.substring(0, 4);
  const month = dateStr.substring(4, 6);
  const day = dateStr.substring(6, 8);
  const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
