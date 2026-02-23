
import React, { useState } from 'react';
import ChatPanel from './ChatPanel';
import { User } from '../types';

interface FloatingChatButtonProps {
  user: User;
}

const FloatingChatButton: React.FC<FloatingChatButtonProps> = ({ user }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button 
        onClick={() => setIsOpen(true)}
        className={`fixed bottom-24 right-6 md:bottom-10 md:right-10 z-[1000] w-16 h-16 bg-blue-700 text-white rounded-full shadow-2xl flex items-center justify-center hover:bg-blue-800 transition-all hover:scale-110 active:scale-95 group no-print ${isOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
        title="Ndihmë / Chat"
      >
        <div className="absolute -top-12 right-0 bg-gray-900 text-white text-[10px] font-black px-3 py-1.5 rounded-none uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none hidden md:block">
           KEDS Assistant
        </div>
        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
      </button>

      {isOpen && <ChatPanel user={user} onClose={() => setIsOpen(false)} />}
    </>
  );
};

export default FloatingChatButton;
