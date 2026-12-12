import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Search,
  ZoomIn,
  Gavel,
  X,
  Mail,
  Lock,
} from 'lucide-react';
import {
  getLots,
  getDeadline,
  formatDeadlineText,
  apiSubmitBid,
  apiRegisterAccreditation,
  apiCheckAccreditation,
  syncFromServer,
} from '../lib/storage';
import Modal from '../components/Modal';
import Lightbox from '../components/Lightbox';
import PreofertaStepper from '../components/PreofertaStepper';
import usePageMeta from '../lib/usePageMeta';

// Correo receptor provisional de Insignia para notificaciones de preofertas
// (Se actualizará con la dirección de correo definitiva)
const INSIGNIA_NOTIFICATION_EMAIL = 'insignia.obrasdearte@gmail.com';

function calculateDeadlineTimeLeft(deadlineStr) {
  const now = new Date();
  let target = null;
  if (deadlineStr) {
    const raw = String(deadlineStr).trim();
    const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    target = new Date(hasTz ? raw : `${raw}-03:00`);
  }
  if (!target || isNaN(target.getTime())) {
    target = new Date(`${now.getFullYear()}-12-02T00:00-03:00`);
  }
  const diff = target.getTime() - now.getTime();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isClosed: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / 1000 / 60) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, isClosed: false };
}

export default function Subastas() {
  usePageMeta(
    'Preoferta · Catálogo Inaugural · Subastas Insignia',
    'Catálogo oficial de preoferta de Subastas Insignia. Consultá lotes disponibles, técnicas, medidas y postulá tu oferta antes del remate presencial en Río Cuarto.',
    '/preoferta'
  );
  const navigate = useNavigate();
  const location = useLocation();

  const [lots, setLots] = useState(() => getLots());
  const [deadline, setDeadline] = useState(() => getDeadline());
  const [timeLeft, setTimeLeft] = useState(() => calculateDeadlineTimeLeft(getDeadline()));
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [activePreofferLot, setActivePreofferLot] = useState(null);
  const [preofferSubmitted, setPreofferSubmitted] = useState(false);
  const [submittedData, setSubmittedData] = useState(null);
  const [submittingBid, setSubmittingBid] = useState(false);
  const [bidError, setBidError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArtist, setSelectedArtist] = useState(() => location.state?.artist || '');

  // Acreditación de usuario para acceder al catálogo de subastas (vinculada al plazo / edición de la subasta)
  const [accreditedUser, setAccreditedUser] = useState(() => {
    try {
      const saved = localStorage.getItem('insignia_accredited_user');
      if (!saved) return null;
      const u = JSON.parse(saved);
      const currentDl = getDeadline();
      // Si la subasta cambió de fecha / edición, la acreditación anterior expira
      if (u.auctionDeadline && currentDl && u.auctionDeadline !== currentDl) {
        return null;
      }
      return u;
    } catch {
      return null;
    }
  });

  const [showGateModal, setShowGateModal] = useState(() => {
    try {
      const saved = localStorage.getItem('insignia_accredited_user');
      if (!saved) return true;
      const u = JSON.parse(saved);
      const currentDl = getDeadline();
      if (u.auctionDeadline && currentDl && u.auctionDeadline !== currentDl) {
        return true;
      }
      return false;
    } catch {
      return true;
    }
  });

  const [accreditationForm, setAccreditationForm] = useState(() => {
    try {
      // Priorizar el perfil guardado para pre-completar los datos si es una nueva subasta
      const saved =
        localStorage.getItem('insignia_saved_profile') ||
        localStorage.getItem('insignia_accredited_user');
      if (saved) {
        const u = JSON.parse(saved);
        return {
          name: u.name || '',
          dni: u.dni || '',
          email: u.email || '',
          phone: u.phone || '',
        };
      }
    } catch {}
    return { name: '', dni: '', email: '', phone: '' };
  });

  const [accreditationError, setAccreditationError] = useState('');

  // Registro de últimas preofertas por cada lote (persistidas en localStorage)
  const [preoffersByLot, setPreoffersByLot] = useState(() => {
    try {
      const saved = localStorage.getItem('insignia_preoffers_v1');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Formulario de preoferta con datos completos de verificación
  const [formData, setFormData] = useState(() => {
    try {
      const saved =
        localStorage.getItem('insignia_saved_profile') ||
        localStorage.getItem('insignia_accredited_user');
      const u = saved ? JSON.parse(saved) : null;
      return {
        name: u?.name || '',
        email: u?.email || '',
        dni: u?.dni || '',
        phone: u?.phone || '',
        bid: '',
      };
    } catch {
      return {
        name: '',
        email: '',
        dni: '',
        phone: '',
        bid: '',
      };
    }
  });

  useEffect(() => {
    const handleDataChange = () => {
      setLots(getLots());
      const currentDl = getDeadline();
      setDeadline(currentDl);
      setTimeLeft(calculateDeadlineTimeLeft(currentDl));

      // Si cambió el plazo de la subasta, exigir nueva acreditación
      try {
        const saved = localStorage.getItem('insignia_accredited_user');
        if (saved) {
          const u = JSON.parse(saved);
          if (u.auctionDeadline && currentDl && u.auctionDeadline !== currentDl) {
            setAccreditedUser(null);
            setShowGateModal(true);
          }
        }
      } catch {}

      try {
        const saved = localStorage.getItem('insignia_preoffers_v1');
        if (saved) setPreoffersByLot(JSON.parse(saved));
      } catch {}
    };

    window.addEventListener('insignia-data-change', handleDataChange);

    const timer = setInterval(() => {
      setTimeLeft(calculateDeadlineTimeLeft(getDeadline()));
    }, 1000);

    return () => {
      window.removeEventListener('insignia-data-change', handleDataChange);
      clearInterval(timer);
    };
  }, []);

  // Verificar en el servidor si la acreditación fue eliminada por el administrador
  useEffect(() => {
    if (accreditedUser && (accreditedUser.dni || accreditedUser.email)) {
      apiCheckAccreditation({ dni: accreditedUser.dni, email: accreditedUser.email }).then((res) => {
        if (res && res.valid === false) {
          localStorage.removeItem('insignia_accredited_user');
          setAccreditedUser(null);
          setShowGateModal(true);
        }
      });
    }
  }, [accreditedUser?.dni, accreditedUser?.email]);

  // Slides para el Lightbox
  const lightboxSlides = useMemo(() => {
    return lots.map((lot) => ({
      src: lot.image,
      cap: `${lot.lote} · ${lot.title} — ${lot.artist} (${lot.technique}${
        lot.dimensions ? ` · ${lot.dimensions}` : ''
      }${lot.year ? ` · ${lot.year}` : ''}) · Base: ${lot.basePrice}`,
    }));
  }, [lots]);

  // Lista de artistas para el filtro
  const artists = useMemo(() => {
    return [...new Set(lots.map((l) => l.artist))].filter(Boolean).sort();
  }, [lots]);

  // Lotes filtrados por búsqueda y artista seleccionado
  const filteredLots = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return lots.filter((lot) => {
      const matchArtist = !selectedArtist || lot.artist === selectedArtist;
      const matchSearch =
        !q ||
        (lot.title && lot.title.toLowerCase().includes(q)) ||
        (lot.artist && lot.artist.toLowerCase().includes(q)) ||
        (lot.technique && lot.technique.toLowerCase().includes(q)) ||
        String(lot.id).includes(q) ||
        (lot.lote && lot.lote.toLowerCase().includes(q));
      return matchArtist && matchSearch;
    });
  }, [lots, searchQuery, selectedArtist]);

  // Procesar y registrar acreditación de usuario para ingresar al catálogo
  const handleAccreditationSubmit = (e) => {
    e.preventDefault();
    setAccreditationError('');

    const cleanName = (accreditationForm.name || '').trim();
    const cleanDni = (accreditationForm.dni || '').trim();
    const cleanEmail = (accreditationForm.email || '').trim();
    const cleanPhone = (accreditationForm.phone || '').trim();

    if (!cleanName || !cleanDni || !cleanEmail || !cleanPhone) {
      setAccreditationError('Todos los campos son obligatorios para ingresar.');
      return;
    }

    // Misma validación que el servidor: si no coincide, el backend rechaza la acreditación
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAccreditationError('El correo electrónico no es válido. Revisá que esté completo (ej: nombre@gmail.com).');
      return;
    }

    const userData = {
      name: cleanName,
      dni: cleanDni,
      email: cleanEmail,
      phone: cleanPhone,
      auctionDeadline: deadline,
    };

    try {
      localStorage.setItem('insignia_accredited_user', JSON.stringify(userData));
      localStorage.setItem(
        'insignia_saved_profile',
        JSON.stringify({
          name: cleanName,
          dni: cleanDni,
          email: cleanEmail,
          phone: cleanPhone,
        })
      );
    } catch (err) {
      console.warn('LocalStorage error:', err);
    }

    setAccreditedUser(userData);
    setShowGateModal(false);

    // Auto-completar los datos personales para la preoferta
    setFormData((prev) => ({
      ...prev,
      name: userData.name,
      dni: userData.dni,
      email: userData.email,
      phone: userData.phone,
    }));

    // Registrar en base de datos SQLite de forma transparente vinculando a la subasta
    apiRegisterAccreditation({ ...userData, auctionDeadline: deadline }).catch((err) => {
      console.warn('[Acreditación] Error registrando en backend:', err);
    });
  };

  // Abrir modal de preoferta (el campo de puja inicia vacío o superador)
  const handleOpenPreoffer = useCallback((lot) => {
    if (timeLeft.isClosed) return;
    if (!accreditedUser) {
      setShowGateModal(true);
      return;
    }
    setActivePreofferLot(lot);
    setPreofferSubmitted(false);
    setSubmittedData(null);
    setBidError('');
    setSubmittingBid(false);
    setFormData({
      name: accreditedUser.name || '',
      email: accreditedUser.email || '',
      dni: accreditedUser.dni || '',
      phone: accreditedUser.phone || '',
      bid: '',
    });
  }, [accreditedUser, timeLeft.isClosed]);

  const handleClosePreoffer = useCallback(() => {
    setActivePreofferLot(null);
    setPreofferSubmitted(false);
    setSubmittedData(null);
    setBidError('');
    setSubmittingBid(false);
  }, []);

  // Enviar preoferta al backend y abrir notificación por correo
  const handleSendPreoffer = async (e) => {
    e.preventDefault();
    if (!activePreofferLot || submittingBid) return;
    setBidError('');

    if (calculateDeadlineTimeLeft(getDeadline()).isClosed) {
      setBidError('El plazo oficial de preofertas ha finalizado. Ya no se reciben nuevas posturas.');
      return;
    }

    const basePrice = Number(activePreofferLot.priceValue) || 0;
    const currentHighest = Number(preoffersByLot[activePreofferLot.id]?.highestBid) || 0;
    const currentThreshold = Math.max(basePrice, currentHighest);
    const BID_INCREMENT = 50; // Escalón obligatorio de +$USD 50 (la primera puja nunca puede igualar la base)
    const minAllowedBid = currentThreshold + BID_INCREMENT;
    const bidNum = Number(formData.bid);

    // Validación estricta: nunca igual o menor al precio base, y al menos +$50 USD sobre el valor vigente
    if (!Number.isFinite(bidNum) || bidNum <= basePrice || bidNum < minAllowedBid) {
      setBidError(
        !currentHighest
          ? `La primera preoferta debe superar el precio base en al menos $USD ${BID_INCREMENT} (mínimo: $USD ${minAllowedBid.toLocaleString()}). No se permiten ofertas iguales al precio base.`
          : `El monto de la preoferta debe ser de al menos $USD ${minAllowedBid.toLocaleString()} (las posturas aumentan de a $USD ${BID_INCREMENT}).`
      );
      return;
    }

    setSubmittingBid(true);
    const apiRes = await apiSubmitBid({
      lotId: activePreofferLot.id,
      name: formData.name,
      phone: formData.phone,
      email: formData.email,
      dni: formData.dni,
      amount: bidNum,
    });
    setSubmittingBid(false);

    if (!apiRes.success && !apiRes.isOffline) {
      setBidError(apiRes.error || 'No se pudo registrar la preoferta. Revisá el monto e intentá nuevamente.');
      syncFromServer();
      return;
    }

    const deposit30 = Math.round(bidNum * 0.3);

    const emailSubject = `Preoferta por Lote ${activePreofferLot.lote} — ${activePreofferLot.title} ($USD ${bidNum})`;
    const emailBody = `NOTIFICACIÓN DE PREOFERTA — INSIGNIA SUBASTAS
========================================
DATOS DEL LOTE Y OBRA:
• Lote: ${activePreofferLot.lote}
• Obra: ${activePreofferLot.title}
• Artista: ${activePreofferLot.artist}
• Técnica: ${activePreofferLot.technique}
${activePreofferLot.dimensions ? `• Medidas: ${activePreofferLot.dimensions}\n` : ''}${
      activePreofferLot.year ? `• Año: ${activePreofferLot.year}\n` : ''
    }• Precio Base: ${activePreofferLot.basePrice}
• Último pujante previo: ${currentHighest ? `$USD ${currentHighest}` : 'Sin pujas previas'}

DATOS DE LA NUEVA PREOFERTA:
• Nuevo monto ofertado: $USD ${bidNum}
• Seña requerida del 30%: $USD ${deposit30}

DATOS DEL POSTULANTE:
• Nombre completo: ${formData.name}
• Correo electrónico: ${formData.email}
• DNI / Documento: ${formData.dni}
• Teléfono de contacto: ${formData.phone}
========================================
Notificación generada desde el catálogo de Subastas Insignia.`;

    const summary = {
      lot: activePreofferLot,
      bid: bidNum,
      deposit: deposit30,
      name: formData.name,
      email: formData.email,
      dni: formData.dni,
      phone: formData.phone,
      emailSubject,
      emailBody,
    };

    // Actualizar registro completo de pujas y ofertantes para este lote
    const existingLotData = preoffersByLot[activePreofferLot.id] || {};
    const existingBidders = Array.isArray(existingLotData.bidders)
      ? existingLotData.bidders
      : existingLotData.bidderName
      ? [
          {
            name: existingLotData.bidderName,
            email: existingLotData.bidderEmail || '',
            dni: existingLotData.bidderDni || '',
            phone: existingLotData.bidderPhone || '',
            bid: existingLotData.highestBid,
            date: existingLotData.date || new Date().toISOString(),
          },
        ]
      : [];

    const newBidder = {
      name: formData.name,
      email: formData.email,
      dni: formData.dni,
      phone: formData.phone,
      bid: bidNum,
      deposit: deposit30,
      date: new Date().toISOString(),
    };

    const updated = {
      ...preoffersByLot,
      [activePreofferLot.id]: {
        highestBid: bidNum,
        bidderName: formData.name,
        bidderEmail: formData.email,
        bidderPhone: formData.phone,
        bidderDni: formData.dni,
        date: new Date().toISOString(),
        bidders: [newBidder, ...existingBidders],
      },
    };
    setPreoffersByLot(updated);
    try {
      localStorage.setItem('insignia_preoffers_v1', JSON.stringify(updated));
      window.dispatchEvent(new Event('insignia-data-change'));
    } catch (err) {
      console.warn('LocalStorage error:', err);
    }

    setSubmittedData(summary);
    setPreofferSubmitted(true);

    // Disparar cliente de correo predeterminado dirigido al mail de Insignia
    const mailtoUrl = `mailto:${INSIGNIA_NOTIFICATION_EMAIL}?subject=${encodeURIComponent(
      emailSubject
    )}&body=${encodeURIComponent(emailBody)}`;

    try {
      const link = document.createElement('a');
      link.href = mailtoUrl;
      link.click();
    } catch (err) {
      console.warn('Mailto error:', err);
    }
  };

  return (
    <main className="min-h-screen">
      <section className="section spot-top" style={{ paddingTop: '110px', paddingBottom: '90px' }}>
        <div className="wrap">
          {/* CABECERA PRINCIPAL */}
          <div className="sec-head">
            <div>
              <h1 className="h2 uppercase tracking-wide" style={{ fontSize: 'clamp(2.8rem, 6.2vw, 4.6rem)' }}>
                CATÁLOGO
              </h1>
            </div>
          </div>

          {/* STEPPER ANIMADO DE PREOFERTAS */}
          <PreofertaStepper />

          {/* BANNER DE FECHA LÍMITE & CONTADOR REGRESIVO */}
          <div className="p-6 md:p-8 border-2 border-[var(--gold)]/40 bg-gradient-to-r from-[var(--ink-3)] via-[var(--ink-2)] to-[var(--ink-3)] rounded-lg my-10 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[var(--gold)] text-white flex items-center justify-center shrink-0 shadow-md">
                <Clock size={22} />
              </div>
              <div>
                <span className="text-[11px] font-mono uppercase tracking-widest text-[var(--gold)] font-bold block mb-1">
                  Plazo Oficial de Preoferta
                </span>
                <h3 className="font-serif text-xl sm:text-2xl text-[var(--ivory)] font-medium leading-tight">
                  Cada ofertante tendrá tiempo de pujar hasta el{' '}
                  <span className="underline decoration-[var(--gold)] font-semibold text-[var(--gold-hi)]">
                    {formatDeadlineText(deadline)}
                  </span>
                </h3>
                <p className="text-xs sm:text-sm text-[var(--ivory-dim)] mt-1.5 max-w-2xl leading-relaxed">
                  Las preofertas registradas fijan la base de inicio del remate presencial. Asegurá tu postura antes del cierre del sistema.
                </p>
              </div>
            </div>

            {/* Contador regresivo en tiempo real */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0 bg-[var(--ink-1)]/70 p-3 sm:p-4 rounded-lg border border-[var(--line-soft)] shadow-inner">
              <div className="text-center min-w-[48px]">
                <span className="font-mono text-xl sm:text-2xl font-bold text-[var(--ivory)] block">
                  {String(timeLeft.days).padStart(2, '0')}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-[var(--ivory-dim)] font-medium">Días</span>
              </div>
              <span className="font-mono text-lg text-[var(--gold)] font-bold">:</span>
              <div className="text-center min-w-[48px]">
                <span className="font-mono text-xl sm:text-2xl font-bold text-[var(--ivory)] block">
                  {String(timeLeft.hours).padStart(2, '0')}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-[var(--ivory-dim)] font-medium">Horas</span>
              </div>
              <span className="font-mono text-lg text-[var(--gold)] font-bold">:</span>
              <div className="text-center min-w-[48px]">
                <span className="font-mono text-xl sm:text-2xl font-bold text-[var(--ivory)] block">
                  {String(timeLeft.minutes).padStart(2, '0')}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-[var(--ivory-dim)] font-medium">Min</span>
              </div>
              <span className="font-mono text-lg text-[var(--gold)] font-bold">:</span>
              <div className="text-center min-w-[48px]">
                <span className="font-mono text-xl sm:text-2xl font-bold text-[var(--gold-hi)] block">
                  {String(timeLeft.seconds).padStart(2, '0')}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-[var(--ivory-dim)] font-medium">Seg</span>
              </div>
            </div>
          </div>

          {/* CATÁLOGO DE LOTES DISPONIBLES · MODELO 3 EDITORIAL VERDE */}
          <div id="catalogo" className="mt-12">
            {accreditedUser && (
              <div className="mb-8 p-3.5 bg-[#3e3e37]/80 border border-[var(--gold)]/30 flex items-center gap-3 text-xs">
                <div className="w-8 h-8 rounded-full bg-[var(--gold)]/20 border border-[var(--gold)]/50 flex items-center justify-center text-[var(--gold-hi)] shrink-0">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <span className="text-[var(--gold-hi)] font-mono uppercase tracking-wider text-[10px] block font-semibold">
                    Acreditación Verificada
                  </span>
                  <div className="text-xs text-[var(--ivory)] mt-0.5">
                    <span className="font-medium">{accreditedUser.name}</span>
                    <span className="text-[var(--ivory-dim)] ml-2 font-mono">· DNI: {accreditedUser.dni}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 my-8">
              <div>
                <p className="eyebrow">Catálogo Oficial</p>
                <h2 className="h2" style={{ fontSize: 'clamp(2.4rem, 5vw, 3.8rem)', marginTop: '4px' }}>
                  Lotes <em>disponibles</em>
                </h2>
              </div>

              {/* HERRAMIENTAS DE BÚSQUEDA Y FILTRADO */}
              <div className="m3-tools">
                <div className="relative">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ivory-dim)] pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar obra o artista…"
                    className="m3-input !pl-9"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ivory-dim)] hover:text-[var(--ivory)]"
                      title="Limpiar búsqueda"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <select
                  value={selectedArtist}
                  onChange={(e) => setSelectedArtist(e.target.value)}
                  className="m3-select"
                >
                  <option value="">Todos los artistas</option>
                  {artists.map((artist) => (
                    <option key={artist} value={artist}>
                      {artist}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* GRILLA DE LOTES MODELO 3 (PROTEGIDA POR ACREDITACIÓN) */}
            {!accreditedUser ? (
              <div className="p-10 md:p-14 text-center border border-[var(--gold)]/30 bg-[#3e3e37]/90 max-w-2xl mx-auto my-8">
                <div className="w-16 h-16 rounded-full bg-[var(--gold)]/10 border border-[var(--gold)]/40 flex items-center justify-center text-[var(--gold)] mx-auto mb-5">
                  <Lock size={28} />
                </div>
                <h3 className="font-serif text-2xl md:text-3xl text-[var(--ivory)] font-medium mb-3">
                  Catálogo Oficial de Preoferta
                </h3>
                <p className="text-sm text-[var(--ivory-dim)] max-w-md mx-auto leading-relaxed mb-6">
                  Para ingresar y consultar las {lots.length} obras disponibles, sus bases y participar en las preofertas de la colección inaugural, completá tu acreditación obligatoria.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowGateModal(true)}
                    className="btn-gold !py-3 !px-8 text-xs uppercase tracking-wider font-semibold w-full sm:w-auto"
                  >
                    Completar Acreditación e Ingresar
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="btn-ghost !py-3 !px-6 text-xs uppercase tracking-wider w-full sm:w-auto"
                  >
                    ← Volver al inicio
                  </button>
                </div>
              </div>
            ) : filteredLots.length === 0 ? (
              <div className="p-12 text-center border border-[var(--line)] bg-[#4a4a42] my-8">
                <p className="text-[var(--ivory-dim)] text-sm mb-3">
                  No se encontraron obras o artistas para los filtros seleccionados.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedArtist('');
                  }}
                  className="text-xs uppercase tracking-wider text-[var(--ivory)] font-semibold underline underline-offset-4"
                >
                  Restablecer filtros
                </button>
              </div>
            ) : (
              <div className="m3-grid">
                {filteredLots.map((lot) => {
                  const globalIdx = lots.findIndex((l) => l.id === lot.id);
                  const highestBid = preoffersByLot[lot.id]?.highestBid;

                  return (
                    <article key={lot.id} className="m3-card group">
                      {/* CUADRO / MARCO EXHIBIDOR CON MARCA DE AGUA */}
                      <div className="m3-frame">

                        <div
                          role="button"
                          tabIndex={0}
                          className="relative flex items-center justify-center w-full h-full cursor-pointer z-[2]"
                          onClick={() => setLightboxIndex(globalIdx)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setLightboxIndex(globalIdx);
                            }
                          }}
                          title="Ampliar obra en alta resolución"
                          aria-label={`Ver imagen ampliada de ${lot.title}`}
                        >
                          <img
                            src={lot.image}
                            alt={`${lot.title} - ${lot.artist}`}
                            className="max-h-[290px] sm:max-h-[310px] max-w-[88%] w-auto object-contain transition-transform duration-500 group-hover:scale-105"
                            style={{ boxShadow: '0 12px 24px -10px rgba(0, 0, 0, 0.45)' }}
                            loading="lazy"
                          />
                        </div>

                        {/* Botón lupa sutil en esquina */}
                        <button
                          type="button"
                          onClick={() => setLightboxIndex(globalIdx)}
                          className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black/90 hover:text-white text-[var(--ivory)] border border-white/20 transition-colors z-[3]"
                          title="Ampliar fotografía"
                          aria-label={`Ampliar imagen de ${lot.title}`}
                        >
                          <ZoomIn size={14} />
                        </button>
                      </div>

                      {/* INFORMACIÓN EDITORIAL DE LA OBRA */}
                      <div className="m3-info">
                        <div className="m3-top">
                          <span className="truncate pr-2 font-medium">{lot.artist}</span>
                          <span>{lot.year || ''}</span>
                        </div>

                        <h3 className="m3-title">
                          {lot.title}
                        </h3>

                        <dl className="m3-dl">
                          <dt>Técnica</dt>
                          <dd>{lot.technique}</dd>
                          {lot.dimensions && (
                            <>
                              <dt>Medidas</dt>
                              <dd>{lot.dimensions}</dd>
                            </>
                          )}
                        </dl>

                        <div className="flex-1 min-h-[16px]"></div>

                        <div className="m3-price">
                          {highestBid ? (
                            <>
                              <span className="m3-lbl">Última oferta</span>
                              <strong>$USD {highestBid.toLocaleString()}</strong>
                            </>
                          ) : (
                            <>
                              <span className="m3-lbl">Precio base</span>
                              <strong>{lot.basePrice}</strong>
                              <div className="m3-last">
                                <i>Sin ofertas aún</i>
                              </div>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenPreoffer(lot)}
                          disabled={timeLeft.isClosed}
                          className="m3-btn disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Gavel size={14} />
                          <span>{timeLeft.isClosed ? 'Preofertas cerradas' : 'Hacer preoferta'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* MODAL DE PREOFERTA */}
      {activePreofferLot && (() => {
        const basePrice = Number(activePreofferLot.priceValue) || 0;
        const currentHighest = Number(preoffersByLot[activePreofferLot.id]?.highestBid) || 0;
        const currentThreshold = Math.max(basePrice, currentHighest);
        const BID_INCREMENT = 50; // Escalón obligatorio de +$USD 50 (la primera puja nunca puede igualar la base)
        const minAllowedBid = currentThreshold + BID_INCREMENT;
        const enteredBid = Number(formData.bid) || 0;
        const isBidValid = enteredBid > basePrice && enteredBid >= minAllowedBid;

        return (
          <Modal
            label={`Preofertar por ${activePreofferLot.title}`}
            onClose={handleClosePreoffer}
            size="md"
          >
            <div className="p-6 md:p-8 bg-[var(--ink-2)] text-[var(--ivory)]">
              {/* ENCABEZADO DEL MODAL */}
              <div className="flex items-start gap-4 pb-5 border-b border-[var(--line-soft)]">
                <div className="w-20 h-20 shrink-0 border border-[var(--line-soft)] overflow-hidden bg-[var(--ink-4)]">
                  <img
                    src={activePreofferLot.image}
                    alt={activePreofferLot.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="inline-block px-2 py-0.5 text-[10px] font-mono font-semibold bg-[var(--ink-1)] text-[var(--gold-hi)] border border-[var(--line-soft)] uppercase tracking-wider mb-1">
                    {activePreofferLot.lote}
                  </span>
                  <h3 className="font-serif text-2xl text-[var(--ivory)] font-medium leading-tight truncate">
                    {activePreofferLot.title}
                  </h3>
                  <p className="text-xs text-[var(--ivory-dim)] font-mono uppercase tracking-wider mt-0.5">
                    {activePreofferLot.artist}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs font-mono">
                    {currentHighest ? (
                      <span className="text-[var(--gold)] font-medium">
                        Última oferta:{' '}
                        <strong className="text-[var(--gold-hi)]">
                          $USD {currentHighest.toLocaleString()}
                        </strong>
                      </span>
                    ) : (
                      <span className="text-[var(--ivory-dim)]">
                        Precio Base: <strong className="text-[var(--ivory)] font-sans">{activePreofferLot.basePrice}</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {preofferSubmitted && submittedData ? (
                <div className="py-6 text-center">
                  <div className="w-14 h-14 mx-auto rounded-full bg-[var(--gold)] text-white flex items-center justify-center mb-4 shadow-lg">
                    <CheckCircle2 size={28} />
                  </div>
                  <h3 className="font-serif text-2xl text-[var(--ivory)] font-medium mb-2">
                    ¡Preoferta registrada con éxito!
                  </h3>
                  <p className="text-sm text-[var(--ivory-dim)] max-w-md mx-auto leading-relaxed mb-6">
                    Se ha generado la notificación formal para <strong className="text-[var(--ivory)]">Insignia Casa de Arte</strong> informando tu postura y datos de contacto.
                  </p>

                  <div className="p-4 bg-[var(--ink-1)]/60 border border-[var(--line-soft)] text-left text-xs space-y-2 mb-6 max-w-md mx-auto">
                    <div className="flex justify-between border-b border-[var(--line-soft)] pb-1.5">
                      <span className="text-[var(--ivory-dim)]">Lote:</span>
                      <strong className="text-[var(--ivory)]">{submittedData.lot.lote} — {submittedData.lot.title}</strong>
                    </div>
                    <div className="flex justify-between border-b border-[var(--line-soft)] pb-1.5">
                      <span className="text-[var(--ivory-dim)]">Monto ofertado:</span>
                      <strong className="text-[var(--gold-hi)] font-mono text-sm">$USD {submittedData.bid}</strong>
                    </div>
                    <div className="flex justify-between border-b border-[var(--line-soft)] pb-1.5">
                      <span className="text-[var(--ivory-dim)]">Seña del 30% (72h hábiles previas):</span>
                      <strong className="text-[var(--gold-hi)] font-mono text-sm">$USD {submittedData.deposit}</strong>
                    </div>
                    <div className="pt-1 text-[11px] text-[var(--ivory-dim)] leading-relaxed">
                      <strong className="text-[var(--ivory)]">Postulante:</strong> {submittedData.name} · {submittedData.email} · {submittedData.phone}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                    <a
                      href={`mailto:${INSIGNIA_NOTIFICATION_EMAIL}?subject=${encodeURIComponent(
                        submittedData.emailSubject
                      )}&body=${encodeURIComponent(submittedData.emailBody)}`}
                      className="btn-ghost !py-2.5 !px-5 text-xs gap-2 w-full sm:w-auto"
                    >
                      <Mail size={14} />
                      <span>Abrir en mi correo para reenviar</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleClosePreoffer}
                      className="btn-gold !py-2.5 !px-6 text-xs w-full sm:w-auto"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              ) : (
                /* FORMULARIO */
                <form onSubmit={handleSendPreoffer} className="mt-5 space-y-4">
                  {/* AVISO DE PLAZO LÍMITE */}
                  <div className="p-3 bg-[#4a4a42]/80 border border-[var(--gold)]/40 rounded flex items-center gap-2.5 text-xs text-[var(--ivory)]">
                    <Clock size={16} className="text-[var(--gold)] shrink-0" />
                    <span>
                      <strong>Plazo de recepción:</strong> Tenés tiempo de pujar hasta el{' '}
                      <strong className="text-[var(--gold-hi)] font-semibold">{formatDeadlineText(deadline)}</strong>.
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                      <label className="text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium">
                        Monto de tu preoferta ($USD) *
                      </label>
                      <span className="text-[11px] font-mono text-[var(--gold-hi)] font-semibold">
                        Mínimo requerido: $USD {minAllowedBid.toLocaleString()} (escalón de a $50)
                      </span>
                    </div>

                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-[var(--ivory-dim)]">
                        $USD
                      </span>
                      <input
                        type="number"
                        step={50}
                        required
                        min={minAllowedBid}
                        value={formData.bid}
                        onChange={(e) => setFormData({ ...formData, bid: e.target.value })}
                        className="w-full pl-16 pr-4 py-2.5 text-sm font-mono bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                        placeholder={`Mínimo sugerido $USD ${minAllowedBid}`}
                      />
                    </div>

                    {/* BOTONES DE PUJA RÁPIDA */}
                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                      <span className="text-[10px] text-[var(--ivory-dim)] font-mono uppercase tracking-wider mr-1">
                        Pujas sugeridas:
                      </span>
                      {[currentThreshold + 50, currentThreshold + 100, currentThreshold + 150, currentThreshold + 200].map((quickBid) => (
                        <button
                          key={quickBid}
                          type="button"
                          onClick={() => setFormData({ ...formData, bid: String(quickBid) })}
                          className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors ${
                            Number(formData.bid) === quickBid
                              ? 'bg-[var(--gold)] text-black font-bold border-[var(--gold)]'
                              : 'bg-[#4a4a42] text-[var(--gold-hi)] border-[var(--line-soft)] hover:border-[var(--gold)] hover:text-white'
                          }`}
                        >
                          ${quickBid.toLocaleString()} (+${quickBid - currentThreshold})
                        </button>
                      ))}
                    </div>

                    {/* ALERTA DE VALIDACIÓN SI ES MENOR AL ESCALÓN MÍNIMO O IGUAL A LA BASE */}
                    {formData.bid && !isBidValid && (
                      <p className="mt-2 text-xs text-red-900 bg-red-100/90 p-2 border border-red-300 font-medium flex items-center gap-1.5">
                        <AlertCircle size={14} className="shrink-0 text-red-700" />
                        <span>
                          {!currentHighest
                            ? <>La primera preoferta no puede ser igual al precio base. Debe ser de al menos <strong>$USD {minAllowedBid.toLocaleString()}</strong> (+$USD 50 sobre la base).</>
                            : <>El monto debe ser de al menos <strong>$USD {minAllowedBid.toLocaleString()}</strong> (las posturas aumentan en escalones de a $USD 50).</>}
                        </span>
                      </p>
                    )}

                    {bidError && (
                      <p className="mt-2 text-xs text-red-100 bg-red-950/90 p-2.5 border border-red-500/60 font-medium flex items-center gap-1.5">
                        <AlertCircle size={14} className="shrink-0 text-red-400" />
                        <span>{bidError}</span>
                      </p>
                    )}

                    {/* CÁLCULO DE SEÑA DEL 30% */}
                    <div className="mt-2 p-2.5 bg-[#4a4a42]/70 border border-[var(--line-soft)] flex items-center justify-between text-xs">
                      <span className="text-[var(--ivory-dim)]">
                        Seña requerida del 30%:
                      </span>
                      <strong className="font-mono text-sm text-[var(--gold-hi)]">
                        $USD {Math.round((enteredBid || minAllowedBid) * 0.3).toLocaleString()}
                      </strong>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                      Nombre y Apellido completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Tu nombre y apellido completo"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                        Correo electrónico *
                      </label>
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="tu@correo.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                        DNI / Documento *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.dni}
                        onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                        placeholder="Número de DNI"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                      Teléfono de contacto / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+54 ..."
                      className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                    />
                  </div>

                  <div className="p-3 bg-[#4a4a42]/50 border border-[var(--gold)]/20 text-[11px] text-[var(--ivory-dim)] leading-relaxed">
                    Al confirmar tu preoferta se notificará a <strong className="text-[var(--ivory)]">Insignia</strong> por correo electrónico con tus datos de contacto y el valor postulado para su registro oficial.
                  </div>

                  <div className="pt-3 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={handleClosePreoffer}
                      className="px-4 py-2.5 text-xs font-sans uppercase tracking-wider text-[var(--ivory-dim)] hover:text-[var(--ivory)]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!formData.bid || !isBidValid || submittingBid || timeLeft.isClosed}
                      className="btn-gold !py-2.5 !px-5 text-xs gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Mail size={14} />
                      <span>{submittingBid ? 'Registrando...' : 'Enviar preoferta'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </Modal>
        );
      })()}

      {/* MODAL DE ACREDITACIÓN OBLIGATORIA PARA INGRESAR A SUBASTAS */}
      {showGateModal && (
        <Modal
          label="Acreditación previa para ingresar a Preoferta"
          onClose={() => {
            setShowGateModal(false);
          }}
          size="md"
          dismissOnBackdrop={Boolean(accreditedUser)}
        >
          <div className="p-6 md:p-8 bg-[var(--ink-2)] text-[var(--ivory)]">
            <div className="text-center pb-5 border-b border-[var(--line-soft)]">
              <div className="w-12 h-12 rounded-full bg-[var(--gold)]/15 border border-[var(--gold)]/50 flex items-center justify-center text-[var(--gold)] mx-auto mb-3">
                <ShieldCheck size={24} />
              </div>
              <p className="eyebrow !text-[var(--gold-hi)]">Registro Oficial</p>
              <h3 className="font-serif text-2xl md:text-3xl text-[var(--ivory)] font-medium mt-1">
                Acreditación
              </h3>
              <p className="text-xs text-[var(--ivory-dim)] max-w-md mx-auto leading-relaxed mt-2">
                Para ingresar a la sección y participar en las preofertas de la colección inaugural, completá tus datos de contacto e identificación.
              </p>
            </div>

            {accreditationError && (
              <div className="mt-4 p-3 bg-red-950/80 border border-red-500/50 text-red-200 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="text-red-400 shrink-0" />
                <span>{accreditationError}</span>
              </div>
            )}

            <form onSubmit={handleAccreditationSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                  Nombre y Apellido completo *
                </label>
                <input
                  type="text"
                  required
                  value={accreditationForm.name}
                  onChange={(e) =>
                    setAccreditationForm({ ...accreditationForm, name: e.target.value })
                  }
                  placeholder="Tu nombre y apellido completo"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                    DNI / Documento *
                  </label>
                  <input
                    type="text"
                    required
                    value={accreditationForm.dni}
                    onChange={(e) =>
                      setAccreditationForm({ ...accreditationForm, dni: e.target.value })
                    }
                    placeholder="Número de DNI"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                    Correo electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    value={accreditationForm.email}
                    onChange={(e) =>
                      setAccreditationForm({ ...accreditationForm, email: e.target.value })
                    }
                    placeholder="tu@correo.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase font-mono tracking-wider text-[var(--ivory)] font-medium mb-1.5">
                  Teléfono de contacto / WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={accreditationForm.phone}
                  onChange={(e) =>
                    setAccreditationForm({ ...accreditationForm, phone: e.target.value })
                  }
                  placeholder="+54 ..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#3e3e37] border border-[var(--line)] focus:border-white text-[var(--ivory)] placeholder:text-[var(--ivory-dim)]/50 outline-none transition-colors"
                />
              </div>

              <div className="p-3 bg-[#4a4a42]/50 border border-[var(--gold)]/20 text-[11px] text-[var(--ivory-dim)] leading-relaxed">
                Tus datos quedan registrados para respaldar la autenticidad y seriedad de las posturas en sala conforme a los estándares de <strong className="text-[var(--ivory)]">Insignia Casa de Arte</strong>.
              </div>

              <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                {accreditedUser ? (
                  <button
                    type="button"
                    onClick={() => setShowGateModal(false)}
                    className="px-4 py-2.5 text-xs font-sans uppercase tracking-wider text-[var(--ivory-dim)] hover:text-[var(--ivory)] order-2 sm:order-1"
                  >
                    Cancelar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="px-4 py-2.5 text-xs font-sans uppercase tracking-wider text-[var(--ivory-dim)] hover:text-[var(--ivory)] order-2 sm:order-1"
                  >
                    ← Volver al inicio
                  </button>
                )}

                <button
                  type="submit"
                  className="btn-gold !py-2.5 !px-6 text-xs gap-2 w-full sm:w-auto justify-center order-1 sm:order-2"
                >
                  <ShieldCheck size={14} />
                  <span>Ingresar al Catálogo de Preoferta</span>
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {/* VISOR LIGHTBOX PARA AMPLIAR CUALQUIER OBRA */}
      {lightboxIndex !== null && (
        <Lightbox
          items={lightboxSlides}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onGo={setLightboxIndex}
        />
      )}
    </main>
  );
}
