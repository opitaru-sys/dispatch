import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export const Footer: React.FC = () => {
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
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

    const subscription = supabase
      .channel('searches-footer')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'searches' }, () => {
        setTotal(prev => (prev !== null ? prev + 1 : 1));
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const footerText = total !== null
    ? `${total.toLocaleString()} people visited the morgue.`
    : 'Welcome to the morgue.';

  return (
    <footer className="footer">
      <div className="container">
        <p>
          <span className="easter-egg">
            {footerText}
            <span className="easter-egg-tooltip">
              That's what journalists have always called the archive. Now you know.
            </span>
          </span>
        </p>
        <p className="footer-credit">
          Built by{' '}
          <a
            href="https://www.linkedin.com/in/omripitaru"
            target="_blank"
            rel="noopener noreferrer"
          >
            Omri Pitaru
          </a>
          {' '}· Powered by the{' '}
          <a
            href="https://chroniclingamerica.loc.gov"
            target="_blank"
            rel="noopener noreferrer"
          >
            Library of Congress
          </a>
        </p>
      </div>
    </footer>
  );
};
