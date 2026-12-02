import React, { Suspense, lazy, useEffect, useLayoutEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Nav from './components/Nav';
import Footer from './components/Footer';
import Home from './pages/Home';
import Galeria from './pages/Galeria';
import Subastas from './pages/Subastas';
import Eventos from './pages/Eventos';
import Nosotros from './pages/Nosotros';

const Admin = lazy(() => import('./pages/Admin'));

const ROUTE_SEO = {
  '/': {
    canonical: 'https://subastasinsignia.com.ar/',
    description:
      'Galería de arte y subastas en Río Cuarto, Córdoba. Exhibiciones de maestros de la pintura argentina y contemporáneos. Tasaciones oficiales, catálogo exclusivo y subastas en vivo en Alberdi 355.',
  },
  '/preoferta': {
    canonical: 'https://subastasinsignia.com.ar/preoferta',
    description:
      'Catálogo oficial de preoferta de Subastas Insignia. Consultá lotes disponibles, técnicas, medidas y postulá tu oferta antes del remate presencial en Río Cuarto.',
  },
  '/eventos': {
    canonical: 'https://subastasinsignia.com.ar/eventos',
    description:
      'Agenda de próximas subastas presenciales, muestras e inauguraciones de Galería Insignia en Alberdi 355, Río Cuarto, Córdoba.',
  },
  '/galeria': {
    canonical: 'https://subastasinsignia.com.ar/galeria',
    description:
      'Recorrido visual por Galería Insignia en Alberdi 355, Río Cuarto: salas de exhibición, muestras colectivas y noches de subasta en vivo.',
  },
  '/nosotros': {
    canonical: 'https://subastasinsignia.com.ar/nosotros',
    description:
      'Conocé la misión, visión y vías de contacto directo de Subastas Insignia · Casa de Arte en Río Cuarto, Córdoba.',
  },
};

function RouteSeoSync() {
  const { pathname } = useLocation();

  useEffect(() => {
    const seo = ROUTE_SEO[pathname];
    if (!seo) return;

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', seo.canonical);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', seo.canonical);

    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', seo.description);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', seo.description);
  }, [pathname]);

  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    // Posiciona instantáneamente arriba antes de pintar la nueva vista
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}

export default function App() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/panel-insignia');

  return (
    <>
      <ScrollToTop />
      <RouteSeoSync />
      {!isAdmin && <Nav />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/preoferta" element={<Subastas />} />
        <Route path="/subastas" element={<Navigate to="/preoferta" replace />} />
        <Route path="/eventos" element={<Eventos />} />
        <Route path="/galeria" element={<Galeria />} />
        <Route path="/nosotros" element={<Nosotros />} />
        <Route
          path="/panel-insignia"
          element={
            <Suspense
              fallback={
                <div className="min-h-screen bg-[var(--ink)] flex items-center justify-center text-xs uppercase tracking-widest text-[var(--ivory-dim)]">
                  Cargando panel…
                </div>
              }
            >
              <Admin />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!isAdmin && <Footer />}
    </>
  );
}
