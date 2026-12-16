import { buildWhatsAppUrl, WHATSAPP_DISPLAY } from '../types/annonce';

export function WhatsAppOfficialIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16.004c0 2.348.613 4.642 1.778 6.663L2.667 29.333l6.837-1.744a13.28 13.28 0 0 0 6.5 1.693h.005c7.362 0 13.331-5.973 13.331-13.335 0-3.562-1.387-6.912-3.904-9.431a13.255 13.255 0 0 0-9.432-3.849zm7.756 18.885c-.329.927-1.916 1.771-2.667 1.883-.682.102-1.546.145-2.496-.156-.577-.183-1.316-.427-2.262-.835-3.98-1.718-6.578-5.736-6.777-6.001-.198-.265-1.618-2.154-1.618-4.108 0-1.954 1.023-2.915 1.387-3.312.364-.397.795-.497 1.059-.497.265 0 .529.002.761.014.244.012.571-.093.893.681.329.794 1.123 2.749 1.222 2.948.099.198.166.43.033.695-.133.265-.199.43-.397.662-.199.232-.418.518-.596.695-.199.199-.406.414-.174.812.231.397 1.029 1.698 2.21 2.75 1.519 1.353 2.799 1.773 3.196 1.971.397.199.629.166.86-.099.232-.265.993-1.158 1.258-1.555.265-.397.529-.331.893-.199.364.133 2.316 1.092 2.713 1.291.397.198.662.298.761.463.1.166.1.96-.229 1.887z" />
    </svg>
  );
}

export function WhatsAppFloatingButton() {
  const defaultHref = buildWhatsAppUrl(
    'Bonjour, je souhaite obtenir des informations et réserver une séance de massage pour femme à Casablanca.'
  );

  return (
    <a
      href={defaultHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Contacter directement sur WhatsApp au ${WHATSAPP_DISPLAY}`}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 bg-[#25D366] hover:bg-[#1EBE5D] active:scale-[0.98] text-white font-semibold text-sm px-4 py-3 rounded-full shadow-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#128C7E] focus-visible:ring-offset-2"
    >
      <WhatsAppOfficialIcon className="w-6 h-6 shrink-0" />
      <span className="whitespace-nowrap shrink-0">WhatsApp</span>
    </a>
  );
}
