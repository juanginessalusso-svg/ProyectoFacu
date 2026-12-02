import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X, ArrowRight } from 'lucide-react';
import { getLots, getHome, getArtists } from '../lib/storage';
import { ARTISTS as DEFAULT_ARTISTS } from '../data/content';

const normalizeName = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const getArtistNameParts = (fullName) => {
  const clean = String(fullName || '').trim();
  if (!clean) return { first: '', last: '' };
  if (normalizeName(clean) === 'alicia diaz rinaldi') {
    return { first: 'ALICIA', last: 'DÍAZ RINALDI' };
  }
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return { first: '', last: parts[0].toUpperCase() };
  const first = parts.slice(0, -1).join(' ').toUpperCase();
  const last = parts[parts.length - 1].toUpperCase();
  return { first, last };
};

export default function Artists() {
  const navigate = useNavigate();
  const [lots, setLots] = useState(() => getLots());
  const [artistsList, setArtistsList] = useState(() => getArtists());
  const [home, setHome] = useState(() => getHome());
  const [activeArtistIndex, setActiveArtistIndex] = useState(null);
  const [activeWorkIndex, setActiveWorkIndex] = useState(0);
  const openerRef = useRef(null);
  const modalPanelRef = useRef(null);

  useEffect(() => {
    const onChange = () => {
      setLots(getLots());
      setArtistsList(getArtists());
      setHome(getHome());
    };
    window.addEventListener('insignia-data-change', onChange);
    return () => window.removeEventListener('insignia-data-change', onChange);
  }, []);

  // Cruza automáticamente los lotes vigentes (Subastas & Obras) con las fichas biográficas (Admin -> Inicio)
  const collectionArtists = useMemo(() => {
    const profileByName = new Map();
    for (const a of artistsList || []) {
      const key = normalizeName(a?.name);
      if (key && !profileByName.has(key)) {
        profileByName.set(key, a);
      }
    }
    for (const a of DEFAULT_ARTISTS || []) {
      const key = normalizeName(a?.name);
      if (key && !profileByName.has(key)) {
        profileByName.set(key, a);
      }
    }

    if (Array.isArray(lots) && lots.length > 0) {
      const grouped = new Map();
      for (const lot of lots) {
        const artistName = String(lot?.artist || '').trim();
        if (!artistName) continue;
        const key = normalizeName(artistName);
        if (!grouped.has(key)) {
          const profile = profileByName.get(key);
          grouped.set(key, {
            id: profile?.id || `lot-artist-${key}`,
            name: profile?.name || artistName,
            years: profile?.years || '',
            discipline: profile?.discipline || '',
            bio: profile?.bio || '',
            portrait: profile?.portrait || '',
            portraitPosition: profile?.portraitPosition || 'center top',
            works: [],
          });
        }
        grouped.get(key).works.push({
          title: lot.title || 'Obra en colección',
          technique: lot.technique || '',
          dimensions: lot.dimensions || '',
          year: lot.year || '',
          lote: lot.lote || '',
          img: lot.image || '',
          src: lot.image || '',
        });
      }

      const result = Array.from(grouped.values());
      if (result.length > 0) return result;
    }

    // Fallback si no hubiera lotes cargados: mostrar fichas de artistas
    return (artistsList || []).map((a) => {
      const fallbackWorks =
        Array.isArray(a.works) && a.works.length > 0
          ? a.works
          : a.artwork
          ? [a.artwork]
          : [];
      return {
        ...a,
        works: fallbackWorks.filter(Boolean),
      };
    });
  }, [lots, artistsList]);

  const activeArtist =
    activeArtistIndex !== null && collectionArtists[activeArtistIndex]
      ? collectionArtists[activeArtistIndex]
      : null;

  const works = activeArtist ? activeArtist.works || [] : [];
  const currentWork = works[activeWorkIndex] || works[0] || null;
  const hasMultipleWorks = works.length > 1;
  const hasBioProfile = Boolean(
    activeArtist && (activeArtist.portrait || activeArtist.bio || activeArtist.years || activeArtist.discipline)
  );

  const handleOpen = (index, buttonEl) => {
    openerRef.current = buttonEl;
    setActiveArtistIndex(index);
    setActiveWorkIndex(0);
  };

  const handleClose = () => {
    setActiveArtistIndex(null);
    setActiveWorkIndex(0);
    if (openerRef.current) {
      openerRef.current.focus();
    }
  };

  const handleWorkStep = (dir) => {
    if (!works.length) return;
    const n = works.length;
    setActiveWorkIndex((prev) => (prev + dir + n) % n);
  };

  useEffect(() => {
    if (activeArtistIndex === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modalPanelRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      } else if (e.key === 'ArrowLeft') {
        if (hasMultipleWorks) {
          handleWorkStep(-1);
        } else if (collectionArtists.length > 1) {
          setActiveArtistIndex((prev) => (prev > 0 ? prev - 1 : collectionArtists.length - 1));
          setActiveWorkIndex(0);
        }
      } else if (e.key === 'ArrowRight') {
        if (hasMultipleWorks) {
          handleWorkStep(1);
        } else if (collectionArtists.length > 1) {
          setActiveArtistIndex((prev) => (prev < collectionArtists.length - 1 ? prev + 1 : 0));
          setActiveWorkIndex(0);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeArtistIndex, hasMultipleWorks, works.length, collectionArtists.length]);

  // Duplicamos la lista para crear el bucle infinito continuo del marquee
  const displayArtists = [...collectionArtists, ...collectionArtists];

  const sectionTitle = home.artistsTitle
    ? home.artistsTitle.toUpperCase()
    : 'ARTISTAS DE LA COLECCIÓN';

  return (
    <>
      {/* ===== CARRUSEL CONTINUO DE ARTISTAS DE LA COLECCIÓN ===== */}
      <section className="artistas" id="artistas">
        <div className="artistas__inner">
          <h2 className="artistas__title uppercase tracking-wide">
            {sectionTitle}
          </h2>
        </div>

        {/* Carrusel Marquee infinito (se desplaza solo y se pausa al hover) */}
        <div className="art-marquee-container">
          <div className="art-marquee-track">
            {displayArtists.map((artist, i) => {
              const originalIndex = i % collectionArtists.length;
              const { first, last } = getArtistNameParts(artist.name);
              const primaryWork = artist.works && artist.works[0];
              const artworkImg =
                (primaryWork && (primaryWork.img || primaryWork.src)) ||
                artist.portrait ||
                '/img/subasta-evento.jpg';
              const previewTitle = (primaryWork && primaryWork.title) || artist.name;

              return (
                <div
                  key={`${artist.id || artist.name}-${i}`}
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
                  aria-label={`Ver obras y perfil de ${artist.name}`}
                >
                  {/* Tarjeta rectangular: negra por defecto, al pasar el mouse revela la obra */}
                  <div className="art-box">
                    {/* Estado 1 (Default): Fondo negro con nombre y apellido centrados */}
                    <div className="art-box__front">
                      <div className="art-box__text">
                        {first && <span className="art-box__first">{first}</span>}
                        <span className="art-box__last">{last}</span>
                      </div>
                    </div>

                    {/* Estado 2 (Hover): Ficha catálogo clara con la obra vigente */}
                    <div className="art-box__back">
                      <span className="art-box__watermark">OBRAS DE SU AUTORÍA</span>
                      <div className="art-box__artwork-wrap">
                        {artworkImg ? (
                          <img
                            src={artworkImg}
                            alt={previewTitle}
                            className="art-box__artwork-img"
                            loading="lazy"
                          />
                        ) : (
                          <div className="art-box__artwork-ph">[OBRA]</div>
                        )}
                      </div>
                      <div className="art-box__preview-caption">
                        <span className="art-box__preview-title">{previewTitle}</span>
                      </div>
                    </div>
                  </div>

                  {/* Pie de la tarjeta */}
                  <div className="art-card-caption">
                    Colección {artist.name}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== MODAL DE DETALLE DEL ARTISTA Y SUS OBRAS EN COLECCIÓN (SIN PRECIO) ===== */}
      {activeArtist && (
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
            className="art-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="art-modal-title"
            tabIndex={-1}
          >
            {/* Barra superior */}
            <div className="art-modal-topbar">
              <div className="art-modal-topbar__eyebrow">
                <span>COLECCIÓN INSIGNIA</span>
              </div>

              <button
                type="button"
                className="art-modal-close-btn"
                onClick={handleClose}
                aria-label="Cerrar ventana de artista"
              >
                <span>CERRAR</span>
                <X size={16} />
              </button>
            </div>

            {/* Contenido en 2 columnas si tiene ficha biográfica, o 1 columna si solo tiene obras */}
            <div className={`art-modal-body${hasBioProfile ? '' : ' art-modal-body--solo'}`}>
              {/* Columna Izquierda: Perfil del Artista (editable desde Admin -> Inicio) */}
              {hasBioProfile && (
                <div className="art-modal-col art-modal-col--bio">
                  {activeArtist.portrait && (
                    <div className="art-modal-portrait-wrap">
                      <img
                        src={activeArtist.portrait}
                        alt={`Retrato de ${activeArtist.name}`}
                        className="art-modal-portrait"
                        style={{ objectPosition: activeArtist.portraitPosition || 'center top' }}
                      />
                    </div>
                  )}

                  <div className="art-modal-info">
                    <h3 id="art-modal-title" className="art-modal-name">
                      {activeArtist.name}
                    </h3>
                    {(activeArtist.years || activeArtist.discipline) && (
                      <p className="art-modal-meta">
                        {[activeArtist.years, activeArtist.discipline].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {activeArtist.bio && (
                      <p className="art-modal-bio-text">{activeArtist.bio}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Columna Derecha: Obras activas de la tanda actual (sin precio) */}
              {currentWork && (
                <div className="art-modal-col art-modal-col--work">
                  {!hasBioProfile && (
                    <h3 id="art-modal-title" className="art-modal-name">
                      {activeArtist.name}
                    </h3>
                  )}

                  <div className="art-modal-work-badge">
                    <span>{currentWork.lote ? currentWork.lote.toUpperCase() : 'OBRA EN COLECCIÓN'}</span>
                    {hasMultipleWorks && (
                      <span className="art-modal-work-count">
                        {activeWorkIndex + 1} / {works.length}
                      </span>
                    )}
                  </div>

                  <div className="art-modal-work-frame">
                    {currentWork.img || currentWork.src ? (
                      <img
                        src={currentWork.img || currentWork.src}
                        alt={`${currentWork.title}${
                          currentWork.technique ? `, ${currentWork.technique}` : ''
                        }`}
                        className="art-modal-work-img"
                      />
                    ) : (
                      <div className="art-modal-ph">[OBRA]</div>
                    )}

                    {hasMultipleWorks && (
                      <div className="art-modal-work-nav">
                        <button
                          type="button"
                          onClick={() => handleWorkStep(-1)}
                          className="art-modal-work-arrow"
                          aria-label="Obra anterior"
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWorkStep(1)}
                          className="art-modal-work-arrow"
                          aria-label="Obra siguiente"
                        >
                          <ChevronRight size={18} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="art-modal-work-details">
                    <h4 className="art-modal-work-title">
                      {currentWork.title || 'Obra destacada'}
                    </h4>
                    {currentWork.technique && (
                      <p className="art-modal-work-technique">
                        {currentWork.technique}
                      </p>
                    )}
                    {(currentWork.dimensions || currentWork.year) && (
                      <p className="art-modal-work-desc">
                        {[
                          currentWork.dimensions ? `Medidas: ${currentWork.dimensions}` : '',
                          currentWork.year ? `Año: ${currentWork.year}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    {currentWork.desc && (
                      <p className="art-modal-work-desc">{currentWork.desc}</p>
                    )}
                  </div>

                  <div className="pt-2 mt-auto">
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
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
