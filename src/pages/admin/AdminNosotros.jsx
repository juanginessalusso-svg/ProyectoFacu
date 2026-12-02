import React, { useState, useEffect } from 'react';
import { Users, Upload, Image as ImageIcon, Check } from 'lucide-react';
import { getNosotros, saveNosotros, apiUploadImage } from '../../lib/storage';

const inputCls =
  'w-full bg-[var(--ink-2)]/60 border border-[var(--line-soft)] rounded p-2.5 text-xs text-[var(--ivory)] focus:border-[var(--gold)] outline-none';
const labelCls = 'block text-[11px] uppercase tracking-wider text-[var(--gold)] mb-1 font-semibold';
const cardCls = 'bg-[var(--ink-2)]/40 p-5 rounded-lg border border-[var(--line-soft)] space-y-4 text-sm';

export default function AdminNosotros({ onNotify }) {
  const [form, setForm] = useState(() => getNosotros());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');

  useEffect(() => {
    const onChange = () => {
      if (!dirty) setForm(getNosotros());
    };
    window.addEventListener('insignia-data-change', onChange);
    return () => window.removeEventListener('insignia-data-change', onChange);
  }, [dirty]);

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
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

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await saveNosotros(form);
      setDirty(false);
      if (onNotify) onNotify('Sección Nosotros actualizada');
    } catch (err) {
      alert('Error al guardar: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-white/10 text-white">
          <Users size={20} />
        </div>
        <div>
          <h2 className="text-xl text-[var(--ivory)] uppercase tracking-wide font-medium">Nosotros</h2>
          <p className="text-xs text-[var(--ivory-dim)]">
            Modificá la misión, visión, fotografías y datos de contacto de la sección institucional.
          </p>
        </div>
      </div>

      {/* BLOQUE MISIÓN */}
      <section className={cardCls}>
        <h3 className="text-base text-[var(--ivory)] font-medium uppercase tracking-wide">1. Nuestra Misión</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Título</label>
            <input
              className={inputCls}
              value={form.misionTitle || ''}
              onChange={(e) => update({ misionTitle: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Pilares / Lema</label>
            <input
              className={inputCls}
              value={form.misionBadge || ''}
              onChange={(e) => update({ misionBadge: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Texto de la Misión</label>
          <textarea
            rows={5}
            className={`${inputCls} resize-y`}
            value={form.misionText || ''}
            onChange={(e) => update({ misionText: e.target.value })}
          />
        </div>

        <div>
          <label className={labelCls}>Fotografía Institucional 1 (Misión)</label>
          <div className="flex flex-col sm:flex-row items-center gap-4">
            {form.misionImage ? (
              <img
                src={form.misionImage}
                alt="Preview Misión"
                className="w-36 h-24 object-cover rounded border border-white/20 shrink-0"
              />
            ) : (
              <div className="w-36 h-24 rounded border border-dashed border-white/20 flex items-center justify-center text-xs text-zinc-500 shrink-0">
                Sin foto
              </div>
            )}
            <div className="flex-1 w-full space-y-2">
              <input
                className={inputCls}
                value={form.misionImage || ''}
                onChange={(e) => update({ misionImage: e.target.value })}
                placeholder="URL de la imagen"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer py-1">
                <Upload size={14} />
                <span>{uploading === 'mision' ? 'Subiendo...' : 'Subir foto desde la computadora'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => uploadTo('mision', e.target.files[0], (url) => update({ misionImage: url }))}
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* BLOQUE VISIÓN */}
      <section className={cardCls}>
        <h3 className="text-base text-[var(--ivory)] font-medium uppercase tracking-wide">2. Nuestra Visión</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Título</label>
            <input
              className={inputCls}
              value={form.visionTitle || ''}
              onChange={(e) => update({ visionTitle: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Pilares / Lema</label>
            <input
              className={inputCls}
              value={form.visionBadge || ''}
              onChange={(e) => update({ visionBadge: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Texto de la Visión</label>
          <textarea
            rows={5}
            className={`${inputCls} resize-y`}
            value={form.visionText || ''}
            onChange={(e) => update({ visionText: e.target.value })}
          />
        </div>

        <div>
          <label className={labelCls}>Fotografía Institucional 2 (Visión)</label>
          <div className="flex flex-col sm:flex-row items-center gap-4">
            {form.visionImage ? (
              <img
                src={form.visionImage}
                alt="Preview Visión"
                className="w-36 h-24 object-cover rounded border border-white/20 shrink-0"
              />
            ) : (
              <div className="w-36 h-24 rounded border border-dashed border-white/20 flex items-center justify-center text-xs text-zinc-500 shrink-0">
                Sin foto
              </div>
            )}
            <div className="flex-1 w-full space-y-2">
              <input
                className={inputCls}
                value={form.visionImage || ''}
                onChange={(e) => update({ visionImage: e.target.value })}
                placeholder="URL de la imagen"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer py-1">
                <Upload size={14} />
                <span>{uploading === 'vision' ? 'Subiendo...' : 'Subir foto desde la computadora'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => uploadTo('vision', e.target.files[0], (url) => update({ visionImage: url }))}
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* BLOQUE ATENCIÓN Y CONTACTO */}
      <section className={cardCls}>
        <h3 className="text-base text-[var(--ivory)] font-medium uppercase tracking-wide">3. Datos de Contacto Directo</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Teléfono / WhatsApp 1</label>
            <input
              className={inputCls}
              value={form.phone || ''}
              onChange={(e) => update({ phone: e.target.value })}
              placeholder="+54 358 429-0929"
            />
          </div>
          <div>
            <label className={labelCls}>Teléfono / WhatsApp 2</label>
            <input
              className={inputCls}
              value={form.phone2 || ''}
              onChange={(e) => update({ phone2: e.target.value })}
              placeholder="+54 9 358 485-2932"
            />
          </div>
          <div>
            <label className={labelCls}>E-mail Oficial</label>
            <input
              className={inputCls}
              value={form.email || ''}
              onChange={(e) => update({ email: e.target.value })}
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end sticky bottom-4 z-20">
        <button
          type="submit"
          disabled={saving || !dirty}
          className="btn-gold text-xs py-3 px-8 rounded font-semibold uppercase tracking-wider disabled:opacity-50 shadow-xl"
        >
          {saving ? 'Guardando…' : dirty ? 'Guardar cambios en Nosotros' : 'Sin cambios'}
        </button>
      </div>
    </form>
  );
}
