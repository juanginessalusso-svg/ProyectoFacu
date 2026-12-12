import React from 'react';
import Hero from '../components/Hero';
import Artists from '../components/Artists';
import Services from '../components/Services';
import usePageMeta from '../lib/usePageMeta';

export default function Home() {
  usePageMeta(
    'Subastas Insignia · Galería de Arte & Subastas | Río Cuarto, Córdoba',
    'Galería de arte y subastas en Río Cuarto, Córdoba. Exhibiciones de maestros de la pintura argentina y contemporáneos. Tasaciones oficiales, catálogo exclusivo y subastas en vivo en Alberdi 355.',
    '/'
  );
  return (
    <main>
      <Hero />
      <Artists />
      <Services />
    </main>
  );
}
