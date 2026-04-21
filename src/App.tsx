import { useState, useEffect, useCallback, useRef } from 'react';
import { SearchControls, getRandomParams } from './components/SearchControls';
import { DispatchResult } from './components/DispatchResult';
import { Footer } from './components/Footer';
import { fetchDispatch, fetchRandomDispatchWithOcr } from './lib/locApi';
import type { DispatchItem } from './lib/locApi';
import { supabase } from './lib/supabase';

// States with strong digitization — used by "On This Day" for a better hit rate
const COVERED_STATES = [
  'New York', 'Illinois', 'Pennsylvania', 'Ohio', 'California',
  'Virginia', 'Massachusetts', 'Missouri', 'Minnesota', 'Oregon',
  'Indiana', 'Colorado', 'Wisconsin', 'Georgia', 'Texas',
  'Washington', 'Michigan', 'Kentucky', 'Tennessee', 'Louisiana',
];

function App() {
  const [selectedState, setSelectedState] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dispatchData, setDispatchData] = useState<DispatchItem | null>(null);
  // Lifted so both SearchControls and the result's random button respect the same toggle
  const [requireOcr, setRequireOcr] = useState(false);
  // Cancellation controller — replaced on every new search, used by home button
  const abortRef = useRef<AbortController | null>(null);

  // Initial load check for query parameters
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dateParam = params.get('date');
    const stateParam = params.get('state');

    if (dateParam && stateParam) {
      // Input from locApi format (YYYYMMDD) or standard (YYYY-MM-DD)?
      // The prompt suggests ?date=19231005&state=Illinois
      // Let's format it for the input state which expects YYYY-MM-DD
      let formattedDate = dateParam;
      if (dateParam.length === 8 && !dateParam.includes('-')) {
        formattedDate = `${dateParam.substring(0, 4)}-${dateParam.substring(4, 6)}-${dateParam.substring(6, 8)}`;
      }
      setSelectedState(stateParam);
      setSelectedDate(formattedDate);
      
      // We only want to search if we haven't already.
      // Easiest is to trigger handleSearch directly once.
      // But we have a dependency on selectedState/selectedDate.
      // We can just call handleSearch with explicit arguments.
      handleSearch(stateParam, formattedDate);
    }
  }, []);

  const handleSearch = useCallback(async (stateOverride?: string, dateOverride?: string) => {
    const stateToSearch = stateOverride || selectedState;
    const dateToSearch = dateOverride || selectedDate;

    if (!stateToSearch || !dateToSearch) return;

    // Cancel any previous in-flight search
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;

    setIsLoading(true);
    setError(null);
    setDispatchData(null);

    try {
      const locDate = dateToSearch.replace(/-/g, '');
      const data = await fetchDispatch(stateToSearch, locDate, abort.signal);
      
      setDispatchData(data);

      // Insert search into Supabase
      const { error: dbError } = await supabase
        .from('searches')
        .insert([{ state: stateToSearch, date: locDate }]);

      if (dbError) {
        console.error("Failed to insert search record:", dbError);
      }
      
      // Update the URL without reloading the page, to make sharing easy manually if needed
      // (Though the share button already does this)
      const url = new URL(window.location.href);
      url.searchParams.set('state', stateToSearch);
      url.searchParams.set('date', data.date); // Use the actual date found!
      window.history.pushState({}, '', url.toString());

      // Scroll to result after a short delay
      setTimeout(() => {
        document.getElementById('dispatch-result')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);

    } catch (err: any) {
      if (!abort.signal.aborted) {
        setError(err.message || 'An unknown error occurred');
      }
    } finally {
      if (!abort.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedState, selectedDate]);

  const handleRandom = useCallback(() => {
    const { state, date } = getRandomParams();
    setSelectedState(state);
    setSelectedDate(date);
    handleSearch(state, date);
  }, [handleSearch]);

  // Finds a random page guaranteed to have OCR text via the CA search API,
  // which only indexes OCR-indexed pages — no guess-and-check loop needed.
  const handleRandomWithOcr = useCallback(async () => {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;

    // Hard 30s wall-clock limit — gives 2 full attempts before falling back
    const globalTimer = setTimeout(() => abort.abort(), 30000);

    setIsLoading(true);
    setError(null);
    setDispatchData(null);

    // Retry up to 3 times (different random state/year each call)
    for (let attempt = 0; attempt < 3; attempt++) {
      if (abort.signal.aborted) break;
      try {
        const data = await fetchRandomDispatchWithOcr(abort.signal);
        if (abort.signal.aborted) break;

        clearTimeout(globalTimer);

        // Derive state/date strings for UI state from the result
        const dateForInput = `${data.date.substring(0, 4)}-${data.date.substring(4, 6)}-${data.date.substring(6, 8)}`;
        setSelectedState(data.city[0] ?? '');
        setSelectedDate(dateForInput);
        setDispatchData(data);

        await supabase.from('searches').insert([{ state: data.city[0] ?? '', date: data.date }]);
        const url = new URL(window.location.href);
        url.searchParams.set('state', data.city[0] ?? '');
        url.searchParams.set('date', data.date);
        window.history.pushState({}, '', url.toString());

        setTimeout(() => {
          document.getElementById('dispatch-result')?.scrollIntoView({ behavior: 'smooth' });
        }, 100);

        setIsLoading(false);
        return;
      } catch (err: any) {
        if (abort.signal.aborted || err.message === 'CANCELLED') break;
        // That state/year had no results — retry with a different one
      }
    }

    clearTimeout(globalTimer);
    // Only touch state if we're still the active search — a newer search may
    // have already taken over abortRef, in which case we must not interfere.
    if (abortRef.current === abort) {
      setIsLoading(false);
      if (!abort.signal.aborted) {
        // All attempts exhausted — fall back to a plain random dispatch silently
        handleRandom();
      }
    }
  }, [handleRandom]);

  // Searches for a paper from today's month + day in a random historical year
  const handleOnThisDay = useCallback(() => {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    // Pick a random year in the archive's sweet spot for digitization
    const year = 1880 + Math.floor(Math.random() * 70); // 1880–1949
    const date = `${year}-${month}-${day}`;
    const state = COVERED_STATES[Math.floor(Math.random() * COVERED_STATES.length)];
    setSelectedState(state);
    setSelectedDate(date);
    handleSearch(state, date);
  }, [handleSearch]);

  const handleHome = useCallback(() => {
    // Cancel any in-flight search
    abortRef.current?.abort();
    abortRef.current = null;
    setSelectedState('');
    setSelectedDate('');
    setDispatchData(null);
    setError(null);
    setIsLoading(false);
    window.history.pushState({}, '', window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="app-container">
      <header className="header">
        <div className="container">
          <div className="header-top">
            <div className="weather-edition">Est. 1770</div>
            <div className="date-issue">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
            <div className="weather-edition">Final Edition</div>
          </div>
          <div className="header-rules-top" />
          <h1 className="masthead masthead-link" onClick={handleHome} title="Back to home">Dispatch</h1>
          <p className="tagline">Every front page. Every day. Since 1770.</p>
          <div className="header-rules-bottom" />
        </div>
      </header>

      <main className="container main-content">
        <SearchControls
          selectedState={selectedState}
          selectedDate={selectedDate}
          onStateChange={setSelectedState}
          onDateChange={setSelectedDate}
          onSearch={handleSearch}
          onRandom={handleRandom}
          onRandomWithOcr={handleRandomWithOcr}
          requireOcr={requireOcr}
          onRequireOcrChange={setRequireOcr}
          onThisDay={handleOnThisDay}
          isLoading={isLoading}
        />

        {(dispatchData || isLoading || error) && (
          <DispatchResult
            isLoading={isLoading}
            error={error}
            dispatchData={dispatchData}
            onRandom={requireOcr ? handleRandomWithOcr : handleRandom}
          />
        )}
      </main>

      <Footer />

    </div>
  );
}

export default App;
