import { useEffect, useRef, useState, type ReactNode, type KeyboardEventHandler } from 'react'
import { ChevronLeft, ChevronRight, ImageOff, Minus, Plus, X } from 'lucide-react'
import { assetUrl } from './assets'


export function Picture({ src, alt = '' }: { src: string, alt?: string }) {
  const [failed, setFailed] = useState('')
  return failed === src
    ? <span className="broken" role="img" aria-label="图片加载失败"><ImageOff size={20} /><span>图片加载失败</span></span>
    : <img src={assetUrl(src)} alt={alt} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} />
}

type ModalProps = {
  label: string
  children: ReactNode
  close: () => void
  className?: string
  onKeyDown?: KeyboardEventHandler
}

export function Modal({ label, children, close, className = '', onKeyDown }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector('input')?.focus()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={label} className={className} onKeyDown={onKeyDown}
    onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="modal-content">
      <button className="icon-button close" aria-label="关闭" onClick={close}><X /></button>
      {children}
    </div>
  </dialog>
}

export type Preview = { report: {title: string, images: string[], captions: string[]}, start: number }

export function Lightbox({ preview, close }: { preview: Preview, close: () => void }) {
  const { report: { title, images }, start } = preview
  const [index, setIndex] = useState(start)
  const [zoom, setZoom] = useState(false)
  const touch = useRef(0)
  function move(delta: number) {
    setZoom(false)
    setIndex(i => (i + images.length + delta) % images.length)
  }
  return <Modal label="图片预览" className="lightbox" close={close} onKeyDown={event => {
    if (event.key === 'ArrowLeft') move(-1)
    if (event.key === 'ArrowRight') move(1)
  }}>
    <div className="lightbox-stage" key={index} onTouchStart={e => { touch.current = e.touches[0].clientX }}
      onTouchEnd={e => {
        const dx = e.changedTouches[0].clientX - touch.current
        if (!zoom && Math.abs(dx) > 55) move(dx > 0 ? -1 : 1)
      }} onClick={event => { if (event.target === event.currentTarget) close() }}>
      <button className={zoom ? 'zoomed' : ''} aria-label={zoom ? '缩小图片' : '放大图片'} onClick={() => setZoom(!zoom)}>
        <Picture src={images[index]} alt={title + ' · 配图 ' + (index + 1)} />
      </button>
    </div>
    <div className="lightbox-footer">
      <span>{preview.report.captions[index] || title}</span>
      {images.length > 1 && <button className="icon-button" aria-label="上一张" onClick={() => move(-1)}><ChevronLeft /></button>}
      <span aria-live="polite">{index + 1} / {images.length}</span>
      {images.length > 1 && <button className="icon-button" aria-label="下一张" onClick={() => move(1)}><ChevronRight /></button>}
      <button className="icon-button" aria-label={zoom ? '缩小' : '放大'} onClick={() => setZoom(!zoom)}>{zoom ? <Minus /> : <Plus />}</button>
    </div>
  </Modal>
}
