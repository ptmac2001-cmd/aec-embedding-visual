import { useEffect, useRef } from 'react'

/**
 * An embedding drawn as a barcode: one thin bar per dimension, orange for
 * positive values and blue for negative, brighter for bigger magnitudes.
 */
export default function Barcode({ values, height }: { values: Float32Array; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(height * dpr)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.scale(dpr, dpr)
      ctx.fillStyle = 'rgba(255,255,255,0.03)'
      ctx.fillRect(0, 0, w, height)
      const n = values.length
      const bw = w / n
      for (let i = 0; i < n; i++) {
        const a = Math.max(-1, Math.min(1, values[i] / 0.12))
        ctx.fillStyle = a > 0 ? `rgba(255,159,67,${Math.abs(a)})` : `rgba(77,195,255,${Math.abs(a)})`
        ctx.fillRect(i * bw, 0, Math.max(bw - 0.3, 0.6), height)
      }
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [values, height])

  return <canvas ref={ref} className="w-full block rounded-sm" style={{ height }} aria-hidden />
}
