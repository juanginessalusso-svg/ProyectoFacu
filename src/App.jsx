import React, { Suspense, lazy, useLayoutEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Nav from './components/Nav';
import Footer from './components/Footer';
import Home from './pages/Home';
import Galeria from './pages/Galeria';
import Subastas from './pages/Subastas';
import Eventos from './pages/Eventos';
import Nosotros from './pages/Nosotros';

const Admin = lazy(() => import('./pages/Admin'));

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
