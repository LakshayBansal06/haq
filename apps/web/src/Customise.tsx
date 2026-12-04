import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import type { Key } from './i18n.ts'
import { ACCENTS, THEMES, usePrefs, type Prefs } from './prefs.tsx'
import { useWords } from './state.tsx'

type Choice = Exclude<keyof Prefs, 'tiles'>

function Options<K extends Choice>({ name, values, swatch = false }: { name: K; values: readonly Prefs[K][]; swatch?: boolean }) {
  const { t } = useWords()
  const { prefs, set } = usePrefs()
  const id = useId()
  return (
    <fieldset className={swatch ? 'opts swatches' : 'opts'}>
      <legend>{t(`cz.${name}` as Key)}</legend>
      <div>
        {values.map((v) => (
          <label key={String(v)} data-v={String(v)}>
            <input type="radio" name={id} checked={prefs[name] === v} onChange={() => set({ [name]: v } as Partial<Prefs>)} />
            <span>{swatch && <i aria-hidden="true" />}{t(`cz.${name}.${String(v)}` as Key)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A native dialog: focus is held inside it and Escape closes it without any code of ours. */
export function Customise({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useWords()
  const { reset } = usePrefs()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="customise" aria-label={t('cz.h')} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cz-in">
        <header><h2>{t('cz.h')}</h2><button className="icon" aria-label={t('nav.close')} onClick={onClose}><X size={20} /></button></header>
        <Options name="theme" values={THEMES} swatch />
        <Options name="accent" values={ACCENTS} swatch />
        <Options name="motion" values={['full', 'calm', 'off']} />
        <Options name="density" values={['comfort', 'compact']} />
        <Options name="size" values={['normal', 'large', 'larger']} />
        <Options name="corners" values={['sharp', 'soft', 'round']} />
        <Options name="rail" values={['wide', 'narrow']} />
        <p className="small">{t('cz.note')}</p>
        <button className="btn line" onClick={reset}>{t('cz.reset')}</button>
      </div>
    </dialog>
  )
}
