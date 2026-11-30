import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X, Eye, ArrowRight } from 'lucide-react';
import { getLots, getHome } from '../lib/storage';

export default function Artists() {
  const navigate = useNavigate();
  const [lots, setLots] = useState(() => getLots());
  const [activeLotIndex, setActiveLotIndex] = useState(null);
  const openerRef = useRef(null);
  const modalPanelRef = useRef(null);
  const [home, setHome] = useState(() => getHome());

  useEffect(() => {
    const onChange = () => {
      setLots(getLots());
      setHome(getHome());
    };
    window.addEventListener('insignia-data-change', onChange);
    return () => window.removeEventListener('insignia-data-change', onChange);
  }, []);

  const activeLot = activeLotIndex !== null ? lots[activeLotIndex] : null;

  const handleOpen = (index, buttonEl) => {
    openerRef.current = buttonEl;
    setActiveLotIndex(index);
  };

  const handleClose = () => {
    setActiveLotIndex(null);
    if (openerRef.current) {
      openerRef.current.focus();
    }
  };

  const handlePrevLot = () => {
    setActiveLotIndex((prev) => (prev > 0 ? prev - 1 : lots.length - 1));
  };

  const handleNextLot = () => {
    setActiveLotIndex((prev) => (prev < lots.length - 1 ? prev + 1 : 0));
  };

  useEffect(() => {
    if (activeLotIndex === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modalPanelRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      } else if (e.key === 'ArrowLeft') {
        handlePrevLot();
      } else if (e.key === 'ArrowRight') {
        handleNextLot();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeLotIndex, lots.length]);

  // Duplicamos la lista de lotes para el bucle continuo del marquee
  const displayLots = [...lots, ...lots];

  const sectionTitle = home.artistsTitle
    ? home.artistsTitle.toUpperCase()
    : 'OBRAS DE LA COLECCIÓN EN VENTA';

  return (
    <>
      {/* ===== CARRUSEL CONTINUO DE OBRAS A LA VENTA (SIN PRECIO) ===== */}
      <section className="artistas" id="artistas">
        <div className="artistas__inner">
          <h2 className="artistas__title uppercase tracking-wide">
            {sectionTitle}
          </h2>
        </div>

        {/* Carrusel Marquee infinito (se desplaza solo y se pausa al hover) */}
        <div className="art-marquee-container">
          <div className="art-marquee-track">
            {displayLots.map((lot, i) => {
              const originalIndex = i % lots.length;
              const artworkImg = lot.image || '/img/subasta-evento.jpg';

              return (
                <div
                  key={`${lot.id || lot.lote}-${i}`}
                  className="art-card-wrapper"
                  onClick={(e) => handleOpen(originalIndex, e.currentTarget)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpen(originalIndex, e.currentTarget);
                    }
                  }}
                  aria-label={`Ver obra ${lot.title} de ${lot.artist}`}
                >
                  {/* Tarjeta rectangular de la obra con foto directa */}
                  <div className="art-box group !bg-[#181714] border border-white/10 rounded overflow-hidden relative">
                    <img
                      src={artworkImg}
                      alt={lot.title}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      loading="lazy"
                    />

                    {/* Gradiente inferior para legibilidad */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent flex flex-col justify-end p-4 transition-opacity">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-[#d8cfae] mb-1">
                        {lot.lote || 'OBRA EN VENTA'}
                      </span>
                      <h3 className="font-serif text-lg font-medium text-white leading-snug line-clamp-1">
                        {lot.title}
                      </h3>
                      <p className="text-xs text-[#ece6d4] opacity-90 mt-0.5 line-clamp-1">
                        {lot.artist}
                      </p>
                    </div>

                    <div className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity">
                      <Eye size={14} />
                    </div>
                  </div>

                  {/* Pie de la tarjeta */}
                  <div className="art-card-caption !text-xs !text-[#d8cfae] font-sans mt-2 line-clamp-1 uppercase tracking-wider">
                    {lot.artist} · {lot.title}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== MODAL DE LA OBRA EN VENTA (SIN PRECIO) ===== */}
      {activeLot && (
        <div
          className="art-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleClose();
            }
          }}
        >
          <div
            ref={modalPanelRef}
            className="art-modal-dialog !max-w-4xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="art-modal-title"
            tabIndex={-1}
          >
            {/* Barra superior */}
            <div className="art-modal-topbar">
              <div className="art-modal-topbar__eyebrow">
                <span className="font-mono text-xs text-[var(--gold)]">
                  {activeLot.lote ? activeLot.lote.toUpperCase() : 'OBRA EN SUBASTA'}
                </span>
              </div>

              <button
                type="button"
                className="art-modal-close-btn"
                onClick={handleClose}
                aria-label="Cerrar ventana de obra"
              >
                <span>CERRAR</span>
                <X size={16} />
              </button>
            </div>

            {/* Contenido en 2 columnas: Imagen de la obra e Información */}
            <div className="art-modal-body grid grid-cols-1 md:grid-cols-12 gap-8 items-center p-6 md:p-8">
              {/* Imagen principal */}
              <div className="md:col-span-7 flex flex-col justify-center relative">
                <div className="w-full max-h-[500px] rounded-lg overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center shadow-xl">
                  <img
                    src={activeLot.image}
                    alt={activeLot.title}
                    className="w-full h-auto max-h-[480px] object-contain"
                  />
                </div>

                {/* Controles anterior / siguiente */}
                <div className="flex items-center justify-between mt-3 px-2">
                  <button
                    type="button"
                    onClick={handlePrevLot}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
                  >
                    <ChevronLeft size={16} />
                    <span>Anterior</span>
                  </button>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {activeLotIndex + 1} de {lots.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextLot}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
                  >
                    <span>Siguiente</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              {/* Ficha técnica de la obra (sin precio) */}
              <div className="md:col-span-5 flex flex-col justify-between space-y-5 text-[var(--ivory)]">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-widest text-[var(--gold)] block mb-1">
                    Colección Insignia
                  </span>
                  <h3 id="art-modal-title" className="font-serif text-2xl sm:text-3xl font-medium leading-tight mb-2">
                    {activeLot.title}
                  </h3>
                  <h4 className="text-base sm:text-lg text-[var(--gold-hi)] font-light tracking-wide mb-4">
                    {activeLot.artist}
                  </h4>

                  <div className="space-y-2.5 text-xs text-zinc-300 border-t border-b border-white/10 py-4 my-4 font-sans">
                    {activeLot.technique && (
                      <p>
                        <strong className="text-white font-medium">Técnica:</strong> {activeLot.technique}
                      </p>
                    )}
                    {activeLot.dimensions && (
                      <p>
                        <strong className="text-white font-medium">Medidas:</strong> {activeLot.dimensions}
                      </p>
                    )}
                    {activeLot.year && (
                      <p>
                        <strong className="text-white font-medium">Año:</strong> {activeLot.year}
                      </p>
                    )}
                  </div>
                </div>

                {/* Botón Ver en Catálogo */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      navigate('/preoferta');
                    }}
                    className="btn-gold w-full py-3 px-5 rounded text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <span>Ver en Catálogo</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
