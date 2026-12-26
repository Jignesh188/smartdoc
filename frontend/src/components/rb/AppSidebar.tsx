'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  FolderOpen,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { Brand } from '@/app/Brand';
import type { ChatSessionItem } from '@/types';
import './AppSidebar.css';

interface SessionGroup {
  label: string;
  items: ChatSessionItem[];
}

interface AppSidebarProps {
  open: boolean;
  onClose: () => void;
  activeView: 'chat' | 'images' | 'documents' | 'links' | 'settings';
  onNavigate: (view: 'chat' | 'images' | 'documents' | 'links' | 'settings') => void;
  onNewChat: () => void;
  onOpenSearch: () => void;
  shortcutLabel: string;
  groups: SessionGroup[];
  sessionId: string | null;
  sessionListFailed: boolean;
  onRetrySessions: () => void;
  onLoadSession: (session: ChatSessionItem) => void;
  onRenameSession?: (session: ChatSessionItem) => void;
  onDeleteSession: (session: ChatSessionItem) => void;
  initials: string;
  userName?: string;
  workspaceName?: string;
}

const NAV_ITEMS = [
  { key: 'chat', label: 'Chats', Icon: MessageSquare },
  { key: 'documents', label: 'My Documents', Icon: FolderOpen },
  { key: 'links', label: 'Links Data', Icon: Globe },
  { key: 'images', label: 'Images', Icon: ImageIcon },
] as const;

export function AppSidebar({
  open,
  onClose,
  activeView,
  onNavigate,
  onNewChat,
  onOpenSearch,
  shortcutLabel,
  groups,
  sessionId,
  sessionListFailed,
  onRetrySessions,
  onLoadSession,
  onRenameSession,
  onDeleteSession,
  initials,
  userName,
  workspaceName,
}: AppSidebarProps) {
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const inner = (isDrawer: boolean) => (
    <div className="app-sb__inner">
      <div className="app-sb__head">
        <Brand />
        {isDrawer && (
          <button
            type="button"
            className="app-sb__close"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="app-sb__actions">
        <button
          type="button"
          className="app-sb__cta"
          onClick={() => {
            onNewChat();
            if (isDrawer) onClose();
          }}
        >
          <SquarePen size={16} />
          <span>New chat</span>
        </button>

        <button
          type="button"
          className="app-sb__search"
          onClick={() => {
            onOpenSearch();
            if (isDrawer) onClose();
          }}
        >
          <Search size={15} />
          <span>Search chats</span>
          <kbd>{shortcutLabel}</kbd>
        </button>
      </div>

      <nav className="app-sb__nav" aria-label="Workspace navigation">
        {NAV_ITEMS.map(({ key, label, Icon }) => {
          const active = activeView === key;
          return (
            <button
              key={key}
              type="button"
              className={`app-sb__nav-item${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                onNavigate(key);
                if (isDrawer) onClose();
              }}
            >
              {active && (
                <motion.span
                  layoutId={isDrawer ? 'sb-drawer-pill' : 'sb-desktop-pill'}
                  className="app-sb__pill"
                  transition={
                    reduce
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 460, damping: 36 }
                  }
                />
              )}
              <span className="app-sb__nav-content">
                <Icon size={17} />
                <span>{label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="app-sb__history">
        {sessionListFailed && (
          <button
            type="button"
            className="app-sb__retry"
            onClick={onRetrySessions}
          >
            Retry loading chats
          </button>
        )}
        {groups.map((g) => (
          <section key={g.label} className="app-sb__group">
            <small className="app-sb__group-label">{g.label}</small>
            {g.items.map((s) => {
              const selected = sessionId === s.id;
              return (
                <div
                  key={s.id}
                  className={`app-sb__session${selected ? ' is-selected' : ''}`}
                >
                  <button
                    type="button"
                    className="app-sb__session-btn"
                    onClick={() => {
                      onLoadSession(s);
                      if (isDrawer) onClose();
                    }}
                  >
                    <span>{s.title}</span>
                  </button>
                  {onRenameSession && (
                    <button
                      type="button"
                      className="app-sb__session-edit"
                      aria-label="Rename conversation"
                      onClick={() => onRenameSession(s)}
                    >
                      <Pencil size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="app-sb__session-del"
                    aria-label="Delete conversation"
                    onClick={() => onDeleteSession(s)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </section>
        ))}
      </div>

      <button
        type="button"
        className={`app-sb__profile${activeView === 'settings' ? ' is-active' : ''}`}
        onClick={() => {
          onNavigate('settings');
          if (isDrawer) onClose();
        }}
      >
        <span className="app-sb__avatar">{initials || 'U'}</span>
        <span className="app-sb__profile-copy">
          <strong>{userName || 'Account'}</strong>
          <small>{workspaceName || 'Workspace'}</small>
        </span>
        <Settings size={16} className="app-sb__gear" />
      </button>
    </div>
  );

  return (
    <>
      <aside className="app-sb app-sb--desktop" aria-label="Sidebar">
        {inner(false)}
      </aside>

      <AnimatePresence>
        {open && (
          <div className="app-sb__drawer-root" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <motion.button
              type="button"
              className="app-sb__backdrop"
              aria-label="Close navigation"
              onClick={onClose}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
            />
            <motion.aside
              className="app-sb app-sb--drawer"
              initial={reduce ? { opacity: 0 } : { x: '-100%' }}
              animate={reduce ? { opacity: 1 } : { x: 0 }}
              exit={reduce ? { opacity: 0 } : { x: '-100%' }}
              transition={
                reduce
                  ? { duration: 0.12 }
                  : { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }
              }
            >
              {inner(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
