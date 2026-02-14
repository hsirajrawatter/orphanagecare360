import React, { useState, useEffect } from 'react';
import { getDailyInspirationalQuote } from '../services/aiModels';

const InspirationalQuote: React.FC = () => {
  const [quote, setQuote] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    const fetchQuote = async () => {
      try {
        // Check if we have a cached quote for today
        const today = new Date().toDateString();
        const cachedQuote = localStorage.getItem(`inspirational_quote_${today}`);

        if (cachedQuote) {
          setQuote(cachedQuote);
          setLoading(false);
          return;
        }

        // Fetch new quote from AI
        const newQuote = await getDailyInspirationalQuote();
        if (newQuote) {
          setQuote(newQuote);
          localStorage.setItem(`inspirational_quote_${today}`, newQuote);
        } else {
          setQuote("A small act of kindness creates ripples of hope that can change a child's entire world.");
        }
      } catch (err) {
        console.warn('Failed to fetch inspirational quote:', err);
        setQuote("Your generosity today builds the foundation for a brighter tomorrow for every child in need.");
        setError('');
      } finally {
        setLoading(false);
      }
    };

    fetchQuote();
  }, []);

  if (loading) {
    return (
      <div className="bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 rounded-2xl p-6 mb-8">
        <div className="flex items-center space-x-3 mb-4">
          <div className="w-8 h-8 bg-indigo-500/20 rounded-full flex items-center justify-center">
            <i className="fa-solid fa-quote-left text-indigo-400"></i>
          </div>
          <div className="text-xs text-indigo-400 font-black uppercase tracking-widest">Daily Inspiration</div>
        </div>
        <div className="flex items-center justify-center py-4">
          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 rounded-2xl p-6 mb-8 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 blur-3xl rounded-full"></div>

      <div className="flex items-center space-x-3 mb-4 relative z-10">
        <div className="w-8 h-8 bg-indigo-500/20 rounded-full flex items-center justify-center">
          <i className="fa-solid fa-quote-left text-indigo-400"></i>
        </div>
        <div className="text-xs text-indigo-400 font-black uppercase tracking-widest">Daily Inspiration</div>
        <div className="ml-auto">
          <i className="fa-solid fa-heart text-rose-400 text-sm"></i>
        </div>
      </div>

      <div className="relative z-10">
        <blockquote className="text-white text-lg font-medium leading-relaxed mb-4 italic">
          "{quote}"
        </blockquote>

        <div className="flex items-center justify-between">
          <div className="text-xs text-slate-500 font-bold uppercase tracking-widest">
            <i className="fa-solid fa-brain mr-2 text-indigo-400"></i>
            AI-Generated Inspiration
          </div>
          <button
            onClick={() => {
              const today = new Date().toDateString();
              localStorage.removeItem(`inspirational_quote_${today}`);
              window.location.reload(); // Refresh to get new quote
            }}
            className="text-xs text-slate-600 hover:text-indigo-400 font-bold uppercase tracking-widest transition-colors"
          >
            <i className="fa-solid fa-rotate-right mr-1"></i>
            Refresh
          </button>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 w-24 h-24 bg-purple-500/5 blur-2xl rounded-full"></div>
    </div>
  );
};

export default InspirationalQuote;
