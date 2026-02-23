
import React, { useState, useRef, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { ViewMode, User } from '../types';
import KedsLogo from './KedsLogo';

interface NavbarProps {
  activeView: ViewMode;
  onNavigate: (view: ViewMode) => void;
  onLogout: () => void;
  user: User;
}

const Navbar: React.FC<NavbarProps> = ({ activeView, onNavigate, onLogout, user }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLeximiOpen, setIsLeximiOpen] = useState(false);
  const [isKalkulatoriOpen, setIsKalkulatoriOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  
  const leximiRef = useRef<HTMLDivElement>(null);
  const kalkulatoriRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const isAdmin = user.role === 'ADMIN';
  const isInkasant = user.role === 'INKASANT';
  
  const hasLeximiAccess = isAdmin || user.canAccessLeximi === true;
  const hasGrupetAccess = isAdmin || user.canAccessGrupetMatese === true;
  // Leja për Bashkëpunëtorët: Vetëm Admini ose Inkasantët
  const canManageCollabs = isAdmin || isInkasant;

  const unreadCount = useLiveQuery(() => db.admin_notifications.where('is_read').equals(0).count()) || 0;
  const notifications = useLiveQuery(() => db.admin_notifications.reverse().limit(10).toArray()) || [];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (leximiRef.current && !leximiRef.current.contains(event.target as Node)) setIsLeximiOpen(false);
      if (kalkulatoriRef.current && !kalkulatoriRef.current.contains(event.target as Node)) setIsKalkulatoriOpen(false);
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) setIsNotificationsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const NavLink = ({ view, label, activeMatches, hasDropdown = false, dropdownType }: any) => {
    const isActive = activeMatches.includes(activeView);
    return (
      <div className="relative h-20 flex items-center" ref={hasDropdown ? (dropdownType === 'LEXIMI' ? leximiRef : kalkulatoriRef) : null}>
        <button 
          onClick={() => {
            if (hasDropdown) {
              if (dropdownType === 'LEXIMI') { setIsLeximiOpen(!isLeximiOpen); setIsKalkulatoriOpen(false); }
              else { setIsKalkulatoriOpen(!isKalkulatoriOpen); setIsLeximiOpen(false); }
            } else if (view) { onNavigate(view); setIsMobileMenuOpen(false); }
          }}
          className={`relative h-20 px-4 text-[14px] font-bold transition-colors hover:text-blue-800 flex items-center gap-1 ${isActive ? 'text-blue-900' : 'text-gray-500'}`}
        >
          {label}
          {hasDropdown && <svg className={`w-4 h-4 transition-transform ${(dropdownType === 'LEXIMI' ? isLeximiOpen : isKalkulatoriOpen) ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>}
          {isActive && <div className="absolute bottom-0 left-4 right-4 h-[3px] bg-blue-900"></div>}
        </button>
        {hasDropdown && (dropdownType === 'LEXIMI' ? isLeximiOpen : isKalkulatoriOpen) && (
          <div className="absolute top-full left-0 w-56 bg-white shadow-2xl border border-gray-100 py-2 z-[110]">
            {dropdownType === 'LEXIMI' ? (
              <>
                <button onClick={() => { onNavigate(ViewMode.COMPLAINTS); setIsLeximiOpen(false); }} className="w-full text-left px-6 py-3 text-[13px] font-bold uppercase hover:bg-blue-50">Ankesat</button>
                <button onClick={() => { onNavigate(ViewMode.REPORTS); setIsLeximiOpen(false); }} className="w-full text-left px-6 py-3 text-[13px] font-bold uppercase hover:bg-blue-50">Raportimet</button>
                <button onClick={() => { onNavigate(ViewMode.STAFF_MANAGER); setIsLeximiOpen(false); }} className="w-full text-left px-6 py-3 text-[13px] font-bold uppercase hover:bg-blue-50">Punëtorët</button>
              </>
            ) : (
              <>
                <button onClick={() => { onNavigate(ViewMode.CALCULATOR); setIsKalkulatoriOpen(false); }} className="w-full text-left px-6 py-3 text-[13px] font-bold uppercase hover:bg-blue-50">Kalkulatori 1</button>
                <button onClick={() => { onNavigate(ViewMode.INVOICE_2026); setIsKalkulatoriOpen(false); }} className="w-full text-left px-6 py-3 text-[13px] font-bold uppercase hover:bg-blue-50">Kalkulatori 2</button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-[100]">
      <div className="max-w-[1600px] mx-auto px-4 md:px-8 flex justify-between items-center h-20">
        <div className="flex items-center gap-10">
          <div className="cursor-pointer py-2 -ml-4" onClick={() => onNavigate(ViewMode.DASHBOARD)}><KedsLogo className="h-10 md:h-12" /></div>
          <div className="hidden xl:flex items-center">
            <NavLink view={ViewMode.DASHBOARD} label="Kryefaqja" activeMatches={[ViewMode.DASHBOARD]} />
            <NavLink view={ViewMode.LIST} label="Lista Kryesore" activeMatches={[ViewMode.LIST, ViewMode.DETAIL]} />
            <NavLink view={ViewMode.EXTRA_LIST} label="Lista Shtesë" activeMatches={[ViewMode.EXTRA_LIST, ViewMode.EXTRA_LIST_DETAIL, ViewMode.EXTRA_LIST_ACTIVITIES, ViewMode.ACTIVITIES_HISTORY]} />
            {hasLeximiAccess && <NavLink label="Leximi" hasDropdown dropdownType="LEXIMI" activeMatches={[ViewMode.COMPLAINTS, ViewMode.REPORTS, ViewMode.STAFF_MANAGER]} />}
            <NavLink label="Kalkulatori" hasDropdown dropdownType="KALKULATORI" activeMatches={[ViewMode.CALCULATOR, ViewMode.INVOICE_2026]} />
            {hasGrupetAccess && <NavLink view={ViewMode.GRUPET_MATESE} label="Grupet Matëse" activeMatches={[ViewMode.GRUPET_MATESE, ViewMode.GRUPET_MATESE_DETAIL]} />}
            {canManageCollabs && <NavLink view={ViewMode.COLLABORATORS} label="Bashkëpunëtorët" activeMatches={[ViewMode.COLLABORATORS]} />}
            {isAdmin && <NavLink view={ViewMode.ADMIN_USERS} label="Administrimi" activeMatches={[ViewMode.ADMIN_USERS]} />}
          </div>
        </div>
        <div className="flex items-center gap-4">
           <button onClick={onLogout} className="hidden md:block px-4 py-2 text-[11px] font-bold text-red-500 uppercase">Çkyçu</button>
           <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="xl:hidden p-2 text-gray-500"><svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16m-7 6h7" /></svg></button>
        </div>
      </div>
      {isMobileMenuOpen && <div className="xl:hidden bg-white border-t p-4 space-y-1 shadow-2xl">
          <button onClick={() => { onNavigate(ViewMode.DASHBOARD); setIsMobileMenuOpen(false); }} className="w-full text-left p-3.5 text-[13px] font-bold uppercase">Kryefaqja</button>
          <button onClick={() => { onNavigate(ViewMode.LIST); setIsMobileMenuOpen(false); }} className="w-full text-left p-3.5 text-[13px] font-bold uppercase">Lista Kryesore</button>
          <button onClick={() => { onNavigate(ViewMode.EXTRA_LIST); setIsMobileMenuOpen(false); }} className="w-full text-left p-3.5 text-[13px] font-bold uppercase">Lista Shtesë</button>
          {canManageCollabs && <button onClick={() => { onNavigate(ViewMode.COLLABORATORS); setIsMobileMenuOpen(false); }} className="w-full text-left p-3.5 text-[13px] font-bold uppercase">Bashkëpunëtorët</button>}
          {hasGrupetAccess && <button onClick={() => { onNavigate(ViewMode.GRUPET_MATESE); setIsMobileMenuOpen(false); }} className="w-full text-left p-3.5 text-[13px] font-bold uppercase">Grupet Matëse</button>}
          {isAdmin && <button onClick={() => { onNavigate(ViewMode.ADMIN_USERS); setIsMobileMenuOpen(false); }} className="w-full text-left p-3.5 text-[13px] font-bold uppercase">Administrimi</button>}
          <button onClick={onLogout} className="w-full text-left p-3.5 text-red-500 font-bold uppercase">Çkyçu</button>
      </div>}
    </nav>
  );
};

export default Navbar;
