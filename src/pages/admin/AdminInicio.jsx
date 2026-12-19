import React, { useState, useEffect } from 'react';
import { Home, Upload, X, Plus, Pencil, Trash2, User, Image as ImageIcon } from 'lucide-react';
import { getHome, saveHome, getArtists, saveArtists, getLots, apiUploadImage } from '../../lib/storage';

const inputCls =
  'w-full bg-[var(--ink-2)]/60 border border-[var(--line-soft)] rounded p-2 text-xs text-[var(--ivory)] focus:border-[var(--gold)] outline-none';
const labelCls = 'block text-[11px] uppercase tracking-wider text-[var(--gold)] mb-1 font-semibold';
const cardCls = 'bg-[var(--ink-2)]/40 p-5 rounded-lg border border-[var(--line-soft)] space-y-4 text-sm';

export default function AdminInicio({ onNotify }) {
  const [form, setForm] = useState(() => getHome());
  const [artists, setArtists] = useState(() => getArtists());
  const [lots, setLots] = useState(() => getLots());
  const [editingArtistIndex, setEditingArtistIndex] = useState(null);
  const [artistForm, setArtistForm] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');

  // Si llegan datos del servidor y no se está editando, refrescar
  useEffect(() => {
    const onChange = () => {
      setLots(getLots());
      if (!dirty) {
        setForm(getHome());
        setArtists(getArtists());
      }
    };
    window.addEventListener('insignia-data-change', onChange);
    return () => window.removeEventListener('insignia-data-change', onChange);
  }, [dirty]);

  const normName = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();

  // Mapa de lotes activos en Subastas & Obras agrupados por artista
  const lotsByArtist = React.useMemo(() => {
    const map = new Map();
    for (const lot of lots || []) {
      const key = normName(lot?.artist);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(lot);
    }
    return map;
  }, [lots]);

  // Artistas presentes en los lotes actuales que todavía no tienen ficha biográfica cargada
  const missingCatalogArtists = React.useMemo(() => {
    const existing = new Set((artists || []).map((a) => normName(a?.name)));
    const missing = [];
    const seen = new Set();
    for (const lot of lots || []) {
      const name = String(lot?.artist || '').trim();
      const key = normName(name);
      if (key && !existing.has(key) && !seen.has(key)) {
        seen.add(key);
        missing.push(name);
      }
    }
    return missing;
  }, [lots, artists]);

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };

  const updateService = (i, patch) => {
    update({ services: form.services.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  };

  const uploadTo = async (key, file, apply) => {
    if (!file) return;
    try {
      setUploading(key);
      const url = await apiUploadImage(file);
      apply(url);
    } catch (err) {
      alert('No se pudo subir la imagen: ' + (err.message || err));
    } finally {
      setUploading('');
    }
  };

  const handleOpenEditArtist = (index) => {
    const a = artists[index];
    const primaryWork = a.works && a.works[0] ? a.works[0] : (a.artwork || {});
    setArtistForm({
      id: a.id || `art-${Date.now()}`,
      name: a.name || '',
      years: a.years || '',
      discipline: a.discipline || '',
      bio: a.bio || '',
      portrait: a.portrait || '',
      portraitPosition: a.portraitPosition || 'center top',
      workTitle: primaryWork.title || '',
      workTechnique: primaryWork.technique || '',
      workImage: primaryWork.img || primaryWork.src || '',
      workDesc: primaryWork.desc || '',
    });
    setEditingArtistIndex(index);
  };

  const handleOpenNewArtist = (prefillName = '') => {
    setArtistForm({
      id: `art-${Date.now()}`,
      name: typeof prefillName === 'string' ? prefillName : '',
      years: '',
      discipline: 'Pintura',
      bio: '',
      portrait: '',
      portraitPosition: 'center top',
      workTitle: '',
      workTechnique: '',
      workImage: '',
      workDesc: '',
    });
    setEditingArtistIndex('new');
  };

  const handleSaveArtistModal = () => {
    if (!artistForm.name.trim()) {
      alert('El nombre del artista es obligatorio');
      return;
    }
    const formattedArtist = {
      id: artistForm.id,
      name: artistForm.name.trim(),
      years: artistForm.years.trim(),
      discipline: artistForm.discipline.trim(),
      bio: artistForm.bio.trim(),
      portrait: artistForm.portrait,
      portraitPosition: artistForm.portraitPosition || 'center top',
      works: [
        {
          title: artistForm.workTitle || artistForm.name,
          technique: artistForm.workTechnique || '',
          img: artistForm.workImage || '',
          src: artistForm.workImage || '',
          desc: artistForm.workDesc || '',
        },
      ],
      artwork: {
        src: artistForm.workImage || '',
        title: artistForm.workTitle || artistForm.name,
        desc: artistForm.workDesc || '',
      },
    };

    let updated = [];
    if (editingArtistIndex === 'new') {
      updated = [formattedArtist, ...artists];
    } else {
      updated = artists.map((a, i) => (i === editingArtistIndex ? formattedArtist : a));
    }
    setArtists(updated);
    setEditingArtistIndex(null);
    setArtistForm(null);
    setDirty(true);
  };

  const handleDeleteArtist = (index) => {
    if (confirm(`¿Eliminar a ${artists[index].name} de la colección?`)) {
      setArtists(artists.filter((_, i) => i !== index));
      setDirty(true);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await saveHome(form);
      await saveArtists(artists);
      setDirty(false);
      onNotify('Cambios de Inicio y Artistas guardados');
    } catch (err) {
      alert('No se pudo guardar en el servidor: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-white/10 text-white">
          <Home size={20} />
        </div>
        <div>
          <h2 className="text-xl text-[var(--ivory)] uppercase tracking-wide font-medium">Inicio</h2>
          <p className="text-xs text-[var(--ivory-dim)]">
            Editá la portada, los artistas de colección y las áreas de servicios.
          </p>
        </div>
      </div>

      {/* Portada */}
      <section className={cardCls}>
        <h3 className="text-base text-[var(--ivory)] uppercase tracking-wide font-medium">Portada</h3>
        <div>
          <label className={labelCls}>Título principal</label>
          <input
            className={inputCls}
            value={form.heroTitle}
            onChange={(e) => update({ heroTitle: e.target.value })}
            maxLength={300}
          />
        </div>
        <div>
          <label className={labelCls}>Imágenes de fondo (se alternan solas)</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {form.heroSlides.map((src, i) => (
              <div key={`${src}-${i}`} className="relative group">
                <img src={src} alt="" className="w-full h-24 object-cover rounded border border-[var(--line-soft)]" />
                {form.heroSlides.length > 1 && (
                  <button
                    type="button"
                    aria-label="Quitar imagen"
                    onClick={() => update({ heroSlides: form.heroSlides.filter((_, k) => k !== i) })}
                    className="absolute top-1 right-1 p-1 rounded bg-black/70 text-white hover:bg-red-700"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
            <label className="h-24 rounded border border-dashed border-[var(--line)] flex flex-col items-center justify-center gap-1 text-[11px] text-[var(--ivory-dim)] cursor-pointer hover:border-[var(--gold)]">
              {uploading === 'hero' ? (
                'Subiendo…'
              ) : (
                <>
                  <Plus size={16} /> Agregar imagen
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  uploadTo('hero', e.target.files[0], (url) => update({ heroSlides: [...form.heroSlides, url] }))
                }
              />
            </label>
          </div>
        </div>
      </section>

      {/* SECCIÓN ARTISTA DE COLECCIÓN (Modificar y Cargar Fotos) */}
      <section className={cardCls}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base text-[var(--ivory)] uppercase tracking-wide font-medium">
              Artista de Colección
            </h3>
            <p className="text-xs text-[var(--ivory-dim)] mt-0.5">
              Cargá y modificá la biografía y retrato de cada artista ({artists.length} fichas). Al actualizar lotes en «Subastas &amp; Obras», el carrusel de Inicio cruza automáticamente los artistas de la tanda vigente con su ficha y sus obras.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenNewArtist('')}
            className="btn-gold text-xs py-2 px-3.5 rounded flex items-center justify-center gap-1.5 self-start sm:self-auto"
          >
            <Plus size={15} /> Agregar Artista
          </button>
        </div>

        {missingCatalogArtists.length > 0 && (
          <div className="p-3 rounded bg-[#3e3e37]/90 border border-[var(--gold)]/30 space-y-2">
            <p className="text-[11px] text-[var(--gold)] uppercase tracking-wider">
              Artistas en la tanda actual de Subastas sin ficha biográfica todavía:
            </p>
            <div className="flex flex-wrap gap-2">
              {missingCatalogArtists.map((artistName) => (
                <button
                  key={artistName}
                  type="button"
                  onClick={() => handleOpenNewArtist(artistName)}
                  className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus size={12} />
                  <span>Crear ficha de {artistName}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className={labelCls}>Título de la sección en Inicio</label>
          <input
            className={inputCls}
            value={form.artistsTitle}
            onChange={(e) => update({ artistsTitle: e.target.value })}
            maxLength={200}
          />
        </div>

        {/* Lista de Artistas */}
        <div className="space-y-3 pt-2">
          {artists.map((artist, idx) => {
            const activeLots = lotsByArtist.get(normName(artist.name)) || [];
            const previewThumbs = activeLots.slice(0, 4);
            const extraCount = Math.max(0, activeLots.length - previewThumbs.length);

            return (
              <div
                key={artist.id || idx}
                className="p-3 bg-[var(--ink-2)]/70 border border-white/10 rounded flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {artist.portrait ? (
                    <img
                      src={artist.portrait}
                      alt={artist.name}
                      className="w-12 h-12 rounded-full object-cover border border-white/20 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-zinc-400 shrink-0">
                      <User size={18} />
                    </div>
                  )}

                  <div className="min-w-0">
                    <h4 className="text-sm font-medium text-white">{artist.name}</h4>
                    <p className="text-xs text-zinc-400">
                      {[artist.years, artist.discipline].filter(Boolean).join(' · ')}
                    </p>
                    {activeLots.length > 0 ? (
                      <p className="text-[11px] text-[var(--gold)] mt-0.5 truncate">
                        {activeLots.length} {activeLots.length === 1 ? 'obra en catálogo actual' : 'obras en catálogo actual'}:{' '}
                        {activeLots.map((l) => l.title).filter(Boolean).slice(0, 3).join(', ')}
                        {activeLots.length > 3 ? '…' : ''}
                      </p>
                    ) : (
                      <p className="text-[11px] text-zinc-400/80 mt-0.5">
                        Sin obras en la tanda actual de Subastas (ficha guardada)
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  {previewThumbs.length > 0 && (
                    <div className="hidden md:flex items-center gap-1 mr-1">
                      {previewThumbs.map((lot) => (
                        <img
                          key={lot.id || lot.title}
                          src={lot.image}
                          alt={lot.title}
                          className="w-9 h-9 object-cover rounded border border-white/15"
                          title={`${lot.lote || ''} ${lot.title}`.trim()}
                        />
                      ))}
                      {extraCount > 0 && (
                        <span className="w-7 h-9 rounded bg-white/10 border border-white/15 text-[10px] text-[var(--gold)] flex items-center justify-center">
                          +{extraCount}
                        </span>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenEditArtist(idx)}
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white text-xs flex items-center gap-1"
                    title="Modificar datos y retrato del artista"
                  >
                    <Pencil size={13} />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteArtist(idx)}
                    className="p-1.5 rounded bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 text-xs"
                    title="Eliminar artista"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Áreas Insignia */}
      <section className={cardCls}>
        <h3 className="text-base text-[var(--ivory)] uppercase tracking-wide font-medium">Áreas Insignia</h3>
        <div>
          <label className={labelCls}>Título de la sección</label>
          <input
            className={inputCls}
            value={form.servicesTitle}
            onChange={(e) => update({ servicesTitle: e.target.value })}
            maxLength={200}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {form.services.map((s, i) => (
            <div key={i} className="space-y-2 p-3 rounded border border-[var(--line-soft)]">
              <div className="relative">
                {s.image && <img src={s.image} alt="" className="w-full h-28 object-cover rounded" />}
                <label className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--ivory-dim)] cursor-pointer hover:text-white">
                  <Upload size={13} /> {uploading === `svc${i}` ? 'Subiendo…' : 'Cambiar imagen'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => uploadTo(`svc${i}`, e.target.files[0], (url) => updateService(i, { image: url }))}
                  />
                </label>
              </div>
              <div>
                <label className={labelCls}>Título</label>
                <input
                  className={inputCls}
                  value={s.title}
                  onChange={(e) => updateService(i, { title: e.target.value })}
                  maxLength={120}
                />
              </div>
              <div>
                <label className={labelCls}>Descripción</label>
                <textarea
                  rows={4}
                  className={`${inputCls} resize-y`}
                  value={s.text}
                  onChange={(e) => updateService(i, { text: e.target.value })}
                  maxLength={600}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-end sticky bottom-4 z-20">
        <button
          type="submit"
          disabled={saving || !dirty}
          className="btn-gold text-xs py-3 px-8 rounded font-semibold uppercase tracking-wider disabled:opacity-50 shadow-xl"
        >
          {saving ? 'Guardando…' : dirty ? 'Guardar cambios de Inicio' : 'Sin cambios'}
        </button>
      </div>

      {/* MODAL PARA MODIFICAR Y CARGAR FOTOS DE ARTISTA */}
      {artistForm && (
        <div className="art-modal-overlay" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setArtistForm(null); }}>
          <div className="art-modal-dialog !max-w-2xl bg-[#1c1c18] border border-white/20 p-6 md:p-8 rounded-xl shadow-2xl relative text-[var(--ivory)] !max-h-[90vh]">
            <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-5 shrink-0">
              <h3 className="font-serif text-xl text-white uppercase tracking-wide">
                {editingArtistIndex === 'new' ? 'Agregar Artista de Colección' : `Modificar: ${artistForm.name}`}
              </h3>
              <button type="button" onClick={() => setArtistForm(null)} className="p-1 rounded text-zinc-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 flex-1 min-h-0 overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Nombre completo *</label>
                  <input
                    className={inputCls}
                    value={artistForm.name}
                    onChange={(e) => setArtistForm({ ...artistForm, name: e.target.value })}
                    placeholder="Ej: Guillermo Roux"
                  />
                </div>
                <div>
                  <label className={labelCls}>Período / Años</label>
                  <input
                    className={inputCls}
                    value={artistForm.years}
                    onChange={(e) => setArtistForm({ ...artistForm, years: e.target.value })}
                    placeholder="Ej: 1929 – 2021"
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Disciplina artística</label>
                <input
                  className={inputCls}
                  value={artistForm.discipline}
                  onChange={(e) => setArtistForm({ ...artistForm, discipline: e.target.value })}
                  placeholder="Ej: Pintura, acuarela y dibujo"
                />
              </div>

              <div>
                <label className={labelCls}>Biografía</label>
                <textarea
                  rows={4}
                  className={`${inputCls} resize-y`}
                  value={artistForm.bio}
                  onChange={(e) => setArtistForm({ ...artistForm, bio: e.target.value })}
                  placeholder="Reseña curricular del artista..."
                />
              </div>

              {/* FOTO RETRATO */}
              <div className="pt-3 border-t border-white/10">
                <label className={labelCls}>Foto de retrato del Artista</label>
                <div className="flex items-center gap-4">
                  {artistForm.portrait ? (
                    <img src={artistForm.portrait} alt="" className="w-16 h-16 rounded object-cover border border-white/20 shrink-0" />
                  ) : (
                    <div className="w-16 h-16 rounded bg-white/5 border border-dashed border-white/20 flex items-center justify-center text-zinc-500 shrink-0">
                      <User size={20} />
                    </div>
                  )}
                  <div className="flex-1 space-y-1.5">
                    <input
                      className={inputCls}
                      value={artistForm.portrait}
                      onChange={(e) => setArtistForm({ ...artistForm, portrait: e.target.value })}
                      placeholder="URL de la foto o subí archivo"
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer">
                      <Upload size={13} />
                      <span>{uploading === 'artPortrait' ? 'Subiendo…' : 'Cargar foto de retrato'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => uploadTo('artPortrait', e.target.files[0], (url) => setArtistForm((f) => ({ ...f, portrait: url })))}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* OBRAS SINCRONIZADAS AUTOMATICAMENTE DESDE SUBASTAS & OBRAS */}
              {(() => {
                const syncedLots = lotsByArtist.get(normName(artistForm.name)) || [];
                return (
                  <div className="pt-3 border-t border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className={`${labelCls} !mb-0`}>
                        Obras vinculadas del Catálogo ({syncedLots.length})
                      </label>
                      <span className="text-[10px] text-zinc-400">
                        Sincronizado con Subastas &amp; Obras
                      </span>
                    </div>
                    {syncedLots.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {syncedLots.map((lot) => (
                          <div
                            key={lot.id || lot.title}
                            className="flex items-center gap-2.5 p-2 rounded bg-white/5 border border-white/10"
                          >
                            {lot.image && (
                              <img
                                src={lot.image}
                                alt={lot.title}
                                className="w-11 h-11 rounded object-cover border border-white/15 shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs text-white truncate">{lot.title}</p>
                              <p className="text-[10px] text-zinc-400 truncate">
                                {[lot.lote, lot.technique].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-zinc-400">
                        Este artista no tiene lotes cargados en la tanda actual de «Subastas &amp; Obras». Apenas cargues lotes con su nombre, aparecerán aquí y en Inicio automáticamente.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* FOTO OBRA DE RESPALDO */}
              <div className="pt-3 border-t border-white/10 space-y-3">
                <label className={labelCls}>Obra de respaldo (opcional, solo si no hay lotes activos)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1">Título de la obra</label>
                    <input
                      className={inputCls}
                      value={artistForm.workTitle}
                      onChange={(e) => setArtistForm({ ...artistForm, workTitle: e.target.value })}
                      placeholder="Ej: San Martín"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1">Técnica</label>
                    <input
                      className={inputCls}
                      value={artistForm.workTechnique}
                      onChange={(e) => setArtistForm({ ...artistForm, workTechnique: e.target.value })}
                      placeholder="Ej: Acuarela y temple"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {artistForm.workImage ? (
                    <img src={artistForm.workImage} alt="" className="w-16 h-16 rounded object-cover border border-white/20 shrink-0" />
                  ) : (
                    <div className="w-16 h-16 rounded bg-white/5 border border-dashed border-white/20 flex items-center justify-center text-zinc-500 shrink-0">
                      <ImageIcon size={20} />
                    </div>
                  )}
                  <div className="flex-1 space-y-1.5">
                    <input
                      className={inputCls}
                      value={artistForm.workImage}
                      onChange={(e) => setArtistForm({ ...artistForm, workImage: e.target.value })}
                      placeholder="URL de la imagen de la obra o subí archivo"
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer">
                      <Upload size={13} />
                      <span>{uploading === 'artWork' ? 'Subiendo…' : 'Cargar foto de la obra'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => uploadTo('artWork', e.target.files[0], (url) => setArtistForm((f) => ({ ...f, workImage: url })))}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-5 mt-5 border-t border-white/10 shrink-0">
              <button type="button" onClick={() => setArtistForm(null)} className="px-4 py-2 text-xs text-zinc-400 hover:text-white">
                Cancelar
              </button>
              <button type="button" onClick={handleSaveArtistModal} className="btn-gold text-xs py-2 px-5 rounded font-semibold uppercase tracking-wider">
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
