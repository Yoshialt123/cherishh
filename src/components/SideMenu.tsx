import React, { useEffect } from 'react';
import { Lock, X } from 'lucide-react';
import { GardenRoute } from './AdminConsole';

interface SideMenuProps {
  isOpen: boolean;
  currentRoute: GardenRoute;
  onClose: () => void;
  onNavigate: (route: GardenRoute) => void;
}

export const SideMenu: React.FC<SideMenuProps> = ({
  isOpen,
  currentRoute,
  onClose,
  onNavigate,
}) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const handleGo = (route: GardenRoute) => {
    onNavigate(route);
    onClose();
  };

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-[#1a273d]/40 transition-opacity duration-300 ${
          isOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      />

      <nav
        aria-label="Garden menu"
        aria-hidden={!isOpen}
        className={`fixed right-0 top-0 z-50 flex h-dvh w-[min(340px,88vw)] flex-col overflow-y-auto border-l border-[#e3ebf7] bg-[#fcfdff] px-7 pb-8 pt-16 text-left shadow-2xl transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-5 top-5 grid h-10 w-10 place-items-center rounded-full text-[#3d6399] transition-colors hover:bg-[#eef4fc] focus-visible:outline-2 focus-visible:outline-[#3b73c9]"
        >
          <X className="h-5 w-5" />
        </button>

        <h3 className="font-display mb-2.5 text-3xl font-normal text-[#254d85]">
          Winter menu ❄
        </h3>

        <p className="mb-6 text-xs leading-relaxed text-[#627591]">
          Little Christmas keepsakes and notes tucked inside this snowy garden.
        </p>

        <div className="divide-y divide-[#eaf0f9] border-t border-b border-[#eaf0f9]">
          <button
            type="button"
            onClick={() => handleGo('/')}
            className={`flex w-full items-start gap-3.5 px-2.5 py-4 text-left transition-colors hover:bg-[#f2f7ff] ${
              currentRoute === '/'
                ? 'bg-[#f4f8ff] text-[#1f4782]'
                : 'text-[#2e4970]'
            }`}
          >
            <span className="mt-0.5 text-base text-[#3b73c9]" aria-hidden="true">
              ✿
            </span>
            <span>
              <strong className="block text-sm font-semibold">The Bouquet</strong>
              <small className="mt-0.5 block text-xs text-[#687b96]">
                {currentRoute === '/'
                  ? "You're right here ♡"
                  : 'Return to the 3D blue bouquet'}
              </small>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGo('/little-notes')}
            className={`flex w-full items-start gap-3.5 px-2.5 py-4 text-left transition-colors hover:bg-[#f2f7ff] ${
              currentRoute === '/little-notes'
                ? 'bg-[#f4f8ff] text-[#1f4782]'
                : 'text-[#2e4970]'
            }`}
          >
            <span className="mt-0.5 text-base text-[#b86c8c]" aria-hidden="true">
              ♡
            </span>
            <span>
              <strong className="block text-sm font-semibold">Little Notes</strong>
              <small className="mt-0.5 block text-xs text-[#687b96]">
                Letters and little things to keep close
              </small>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGo('/sticky-notes')}
            className={`flex w-full items-start gap-3.5 px-2.5 py-4 text-left transition-colors hover:bg-[#f2f7ff] ${
              currentRoute === '/sticky-notes'
                ? 'bg-[#f4f8ff] text-[#1f4782]'
                : 'text-[#2e4970]'
            }`}
          >
            <span className="mt-0.5 text-base text-[#3b73c9]" aria-hidden="true">
              ☼
            </span>
            <span>
              <strong className="block text-sm font-semibold">Daily Words</strong>
              <small className="mt-0.5 block text-xs text-[#687b96]">
                A corkboard of daily reminders to keep close
              </small>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGo('/cherish-tree')}
            className={`flex w-full items-start gap-3.5 px-2.5 py-4 text-left transition-colors hover:bg-[#f2f7ff] ${
              currentRoute === '/cherish-tree'
                ? 'bg-[#f4f8ff] text-[#1f4782]'
                : 'text-[#2e4970]'
            }`}
          >
            <span className="mt-0.5 text-base text-[#3e7558]" aria-hidden="true">
              ❄
            </span>
            <span>
              <strong className="block text-sm font-semibold">
                The Cherish Tree
              </strong>
              <small className="mt-0.5 block text-xs text-[#687b96]">
                A snowy blue memory tree lit with fairy garlands
              </small>
            </span>
          </button>
        </div>

        <p className="mt-7 text-xs leading-relaxed text-[#7184a0]">
          This garden grows with every note, word, and memory shared for Cherish. ♡
        </p>

        <div className="mt-auto border-t border-[#eaf0f9] pt-5">
          <button
            type="button"
            onClick={() => handleGo('/admin')}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-colors ${
              currentRoute === '/admin'
                ? 'bg-[#eaf2ff] text-[#214b86]'
                : 'text-[#5b7192] hover:bg-[#f2f7ff] hover:text-[#214b86]'
            }`}
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Little Garden Admin</span>
          </button>
        </div>
      </nav>
    </>
  );
};
