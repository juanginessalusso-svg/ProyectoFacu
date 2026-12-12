import React from 'react';
import Gallery from '../components/Gallery';
import usePageMeta from '../lib/usePageMeta';

export default function Galeria() {
  usePageMeta(
    'Galería Insignia · Espacio de Arte Alberdi 355 | Subastas Insignia',
    'Recorrido visual por Galería Insignia en Alberdi 355, Río Cuarto: salas de exhibición, muestras colectivas y noches de subasta en vivo.',
    '/galeria'
  );
  return (
    <main>
      <Gallery />
    </main>
  );
}
