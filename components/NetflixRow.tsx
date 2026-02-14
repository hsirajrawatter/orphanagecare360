
import React, { useRef } from 'react';

interface NetflixRowProps {
  title: string;
  children: React.ReactNode;
}

const NetflixRow: React.FC<NetflixRowProps> = ({ title, children }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const { scrollLeft, clientWidth } = scrollRef.current;
      const scrollTo = direction === 'left' ? scrollLeft - clientWidth / 2 : scrollLeft + clientWidth / 2;
      scrollRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
    }
  };

  return (
    <div className="mb-10 relative group">
      <h2 className="text-xl font-bold mb-4 ml-2">{title}</h2>
      <button 
        onClick={() => scroll('left')}
        className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-black/50 p-3 rounded-full opacity-0 group-hover:opacity-100 transition-opacity ml-4"
      >
        <i className="fa-solid fa-chevron-left text-white"></i>
      </button>
      
      <div 
        ref={scrollRef}
        className="netflix-row flex overflow-x-auto space-x-4 px-2 pb-4 scroll-smooth"
      >
        {children}
      </div>

      <button 
        onClick={() => scroll('right')}
        className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-black/50 p-3 rounded-full opacity-0 group-hover:opacity-100 transition-opacity mr-4"
      >
        <i className="fa-solid fa-chevron-right text-white"></i>
      </button>
    </div>
  );
};

export default NetflixRow;
