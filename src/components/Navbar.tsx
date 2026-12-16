import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-stone-200">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="#accueil"
          className="font-display text-2xl font-semibold tracking-tight text-[#1C1B18] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B] rounded"
        >
          Maison Séréna
        </a>

        <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5850]">
          <a
            href="#prestations"
            className="hover:text-[#1C1B18] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Prestations
          </a>
          <a
            href="#apropos"
            className="hover:text-[#1C1B18] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            À Propos
          </a>
          <a
            href="#quartiers"
            className="hover:text-[#1C1B18] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Quartiers
          </a>
          <a
            href="#questions"
            className="hover:text-[#1C1B18] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Questions
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <a
            href="#reservation"
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-[#2F4A3B] rounded-lg hover:bg-[#23382C] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B] focus-visible:ring-offset-2"
          >
            Prendre rendez-vous
          </a>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-stone-200 text-[#1C1B18] hover:bg-stone-100 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-stone-200 bg-[#FAF9F6] px-5 py-4 space-y-3">
          <a
            href="#prestations"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#1C1B18]"
          >
            Prestations
          </a>
          <a
            href="#apropos"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#1C1B18]"
          >
            À Propos
          </a>
          <a
            href="#quartiers"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#1C1B18]"
          >
            Quartiers
          </a>
          <a
            href="#questions"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#1C1B18]"
          >
            Questions
          </a>
          <a
            href="#reservation"
            onClick={() => setMobileOpen(false)}
            className="block w-full text-center px-4 py-2.5 text-sm font-semibold text-white bg-[#2F4A3B] rounded-lg"
          >
            Prendre rendez-vous
          </a>
        </div>
      )}
    </header>
  );
}
