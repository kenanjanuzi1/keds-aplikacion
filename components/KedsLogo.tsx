
import React from 'react';

interface KedsLogoProps {
  className?: string;
}

const KedsLogo: React.FC<KedsLogoProps> = ({ className = "h-8" }) => {
  return (
    <div className={`flex items-center ${className}`}>
      <svg viewBox="0 0 320 100" className="h-full w-auto" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Harku rrethues Blu */}
        <path 
          d="M65 25 C 20 25, 20 75, 65 75" 
          stroke="#003399" 
          strokeWidth="6" 
          strokeLinecap="round" 
          fill="none" 
        />
        
        {/* Rrufeja e Kuqe */}
        <path 
          d="M60 5 L 45 45 L 55 45 L 35 90 L 80 35 L 65 35 L 75 5 Z" 
          fill="#EE3124"
        />

        {/* Teksti KEDS me font zyrtar */}
        <text 
          x="85" 
          y="72" 
          fill="#003399" 
          style={{ font: 'bold 75px sans-serif', letterSpacing: '-2px' }}
        >
          KEDS
        </text>
      </svg>
    </div>
  );
};

export default KedsLogo;
