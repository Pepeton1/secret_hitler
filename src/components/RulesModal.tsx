import { BookOpen, ExternalLink, X } from 'lucide-react';
import { ASSETS } from '../shared/assets.ts';
import { RULES_SECTIONS } from '../shared/gameContent.ts';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[86dvh] flex flex-col bg-[#24211E] border border-[#F4E9D7]/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F4E9D7]/10">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#DF4A30]" />
            <h2 id="rules-modal-title" className="font-display text-xl tracking-wide text-[#F4E9D7]">
              Reglamento Oficial — Secret Hitler
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#B6AA99] hover:text-[#F4E9D7] hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Cerrar reglamento"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto rules-scroll p-5 space-y-5 text-sm leading-relaxed text-[#E6DAC7]">
          {RULES_SECTIONS.map((sec) => (
            <section key={sec.title} className="space-y-2">
              <h3 className="font-display text-base tracking-wide text-[#D6A84A] uppercase">
                {sec.title}
              </h3>
              <ul className="space-y-1.5 list-disc pl-5 text-[#E6DAC7]/90">
                {sec.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#F4E9D7]/10 bg-[#1D1B19]/70">
          <a
            href={ASSETS.rulesPdf}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F4E9D7]/10 hover:bg-[#F4E9D7]/15 text-xs font-medium text-[#F4E9D7] transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4 text-[#D6A84A]" />
            Abrir PDF original completo
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#DF4A30] hover:bg-[#c83f28] text-xs font-semibold text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
