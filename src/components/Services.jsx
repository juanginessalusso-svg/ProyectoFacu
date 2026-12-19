import React, { useState, useEffect } from 'react';
import { getHome, getWhatsappContacts } from '../lib/storage';
import { X, ArrowRight, MessageCircle } from 'lucide-react';

export default function Services() {
  const [home, setHome] = useState(() => getHome());
  const [activeService, setActiveService] = useState(null);
  const [whatsappContacts, setWhatsappContacts] = useState(() => getWhatsappContacts());

  useEffect(() => {
    const onChange = () => {
      setHome(getHome());
      setWhatsappContacts(getWhatsappContacts());
    };
    window.addEventListener('insignia-data-change', onChange);
    return () => window.removeEventListener('insignia-data-change', onChange);
  }, []);

  useEffect(() => {
    if (activeService) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') setActiveService(null);
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [activeService]);

  return (
    <section className="m2-servicios">
      <div className="wrap">
        <div className="m2-servicios__inner">
          <div>
            <div className="m2-head">
              <h2 className="uppercase tracking-wider">{home.servicesTitle ? home.servicesTitle.toUpperCase() : 'ÁREAS INSIGNIA'}</h2>
            </div>
          </div>

          <div className="m2-grid">
            {home.services.map((svc, idx) => (
              <article
                key={`${svc.title}-${idx}`}
                className="m2-panel group cursor-pointer transition-all duration-300 hover:scale-[1.01]"
                role="button"
                tabIndex={0}
                onClick={() => setActiveService(svc)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveService(svc);
                  }
                }}
                aria-label={`Ver información detallada sobre ${svc.title}`}
              >
                {svc.image && <img src={svc.image} alt={svc.alt || svc.title} loading="lazy" decoding="async" />}
                <div className="m2-panel__body">
                  <h3 className="uppercase tracking-wide">{svc.title}</h3>
                  <p>{svc.text}</p>
                  <div className="pt-2 flex items-center gap-1.5 text-xs text-[#e6d9a8] font-medium opacity-90 group-hover:opacity-100 group-hover:translate-x-1 transition-all">
                    <span>Ver información</span>
                    <ArrowRight size={14} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>

      {/* MODAL DETALLADO DE LA PLACA */}
      {activeService && (
        <div
          className="art-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveService(null);
          }}
        >
          <div
            className="art-modal-dialog !max-w-2xl bg-[#1c1c18] border border-white/20 p-6 md:p-8 rounded-xl shadow-2xl relative text-[var(--ivory)] !overflow-y-auto"
            role="dialog"
            aria-modal="true"
          >
            {/* Header del Modal */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-6">
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[var(--gold)]">
                Información de Área
              </span>
              <button
                type="button"
                onClick={() => setActiveService(null)}
                className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Cerrar ventana"
              >
                <X size={20} />
              </button>
            </div>

            {/* Imagen del servicio */}
            {activeService.image && (
              <div className="w-full h-56 sm:h-72 rounded-lg overflow-hidden mb-6 border border-white/10 shadow-lg">
                <img
                  src={activeService.image}
                  alt={activeService.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Textos */}
            <h3 className="font-serif text-2xl sm:text-3xl font-medium text-white uppercase tracking-wide mb-3">
              {activeService.title}
            </h3>
            <p className="text-base sm:text-lg text-[#ece8dc] leading-relaxed whitespace-pre-line mb-8 font-light">
              {activeService.text}
            </p>

            {/* Botones WhatsApp (ambas líneas oficiales) */}
            <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {whatsappContacts.map((wa) => (
                  <a
                    key={wa.waNumber}
                    href={`https://wa.me/${wa.waNumber}?text=Hola%20Insignia%20Casa%20de%20Arte,%20quisiera%20recibir%20informaci%C3%B3n%20sobre%20el%20servicio%20de%20${encodeURIComponent(
                      activeService.title
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-gold inline-flex items-center gap-2 px-4 py-2.5 rounded text-xs font-semibold uppercase tracking-wider"
                  >
                    <MessageCircle size={15} />
                    <span>WhatsApp {wa.display}</span>
                  </a>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveService(null)}
                  className="text-xs uppercase tracking-wider text-zinc-400 hover:text-white px-4 py-2"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
