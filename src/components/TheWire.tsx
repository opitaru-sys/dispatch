import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export const TheWire: React.FC = () => {
  const [total, setTotal] = useState<number>(0);

  useEffect(() => {
    // Initial Fetch
    const fetchStats = async () => {
      const { data, error, count } = await supabase
        .from('searches')
        .select('state', { count: 'exact' });

      if (error) {
        console.error("Error fetching stats", error);
        return;
      }

      setTotal(count || (data ? data.length : 0));
    };

    fetchStats();

    // Subscribe to realtime changes
    const subscription = supabase
      .channel('searches-changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'searches' }, () => {
        setTotal(prev => prev + 1);
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <div className="wire-panel">
      <div className="live-indicator" title="Live Archives"></div>
      <span className="counter-label">Vol.</span>
      <span className="counter-value">{total.toLocaleString()}</span>
    </div>
  );
};
