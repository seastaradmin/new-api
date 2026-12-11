/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useEffect, useRef } from 'react'

/** Decorative data currents. Drawing stays outside React's render cycle. */
export default function HeroParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const section = canvas?.closest('section')
    if (!canvas || !section) return

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let context: CanvasRenderingContext2D | null = null
    let width = 1
    let height = 1
    let frame = 0
    let lastPaint = 0
    let elapsed = 0
    let lastTime = 0
    let visible = true
    let color = getComputedStyle(canvas).color
    const pointer = { x: 0, y: 0, active: false }

    function paint(time: number) {
      if (!context) return
      context.clearRect(0, 0, width, height)
      context.fillStyle = color
      context.strokeStyle = color
      const columns = width < 640 ? 28 : 48
      const rows = width < 640 ? 10 : 16

      // A perspective wave field reads as an ocean of data beneath the logo.
      for (let row = 0; row < rows; row++) {
        const depth = row / (rows - 1)
        for (let column = 0; column < columns; column++) {
          let x =
            ((column / (columns - 1) - 0.5) * (0.55 + depth) + 0.54) * width
          let y = height * (0.53 + depth * 0.43)
          y +=
            Math.sin(column * 0.25 + depth * 3 + time * 0.6) * (10 + depth * 26)
          y += Math.cos(column * 0.13 - time * 0.4) * 8 * depth
          if (pointer.active) {
            const dx = x - pointer.x
            const dy = y - pointer.y
            const influence = Math.max(0, 1 - Math.hypot(dx, dy) / 160)
            x += dx * influence * 0.18
            y += dy * influence * 0.18
          }
          context.globalAlpha =
            (0.14 + depth * 0.48) * Math.max(0.18, x / width)
          context.beginPath()
          context.arc(x, y, 0.7 + depth * 0.7, 0, Math.PI * 2)
          context.fill()
        }
      }

      const count = width < 640 ? 20 : 42
      for (let index = 0; index < count; index++) {
        const x =
          ((index * 0.618034 + 0.07) % 1) * width +
          Math.sin(time * 0.2 + index) * 14
        const y =
          ((index * 0.381966 + 0.13) % 1) * height * 0.84 +
          Math.cos(time * 0.3 + index) * 12
        context.globalAlpha = 0.2 + (index % 4) * 0.12
        context.beginPath()
        context.arc(x, y, index % 7 === 0 ? 2.4 : 1.2, 0, Math.PI * 2)
        context.fill()
        if (index % 7 === 0) {
          context.globalAlpha = 0.12
          context.beginPath()
          context.arc(x, y, 6, 0, Math.PI * 2)
          context.stroke()
        }
        if (pointer.active) {
          const distance = Math.hypot(x - pointer.x, y - pointer.y)
          if (distance < 170) {
            context.globalAlpha = (1 - distance / 170) * 0.35
            context.beginPath()
            context.moveTo(x, y)
            context.lineTo(pointer.x, pointer.y)
            context.stroke()
          }
        }
      }
      context.globalAlpha = 1
    }

    function animate(time: number) {
      frame = 0
      if (motion.matches || document.hidden || !visible) return
      // Cap at 30 fps and keep time continuous after a background-tab pause.
      if (lastTime) elapsed += Math.min(time - lastTime, 64) / 1000
      lastTime = time
      if (time - lastPaint >= 1000 / 30) {
        paint(elapsed)
        lastPaint = time
      }
      frame = requestAnimationFrame(animate)
    }

    function resize() {
      if (!canvas) return
      width = Math.max(1, canvas.clientWidth)
      height = Math.max(1, canvas.clientHeight)
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context?.setTransform(ratio, 0, 0, ratio, 0, 0)
      paint(elapsed)
    }

    function syncAnimation() {
      cancelAnimationFrame(frame)
      frame = 0
      lastTime = 0
      if (motion.matches) {
        context?.clearRect(0, 0, width, height)
        return
      }
      if (document.hidden || !visible) return
      if (!context) {
        context = canvas?.getContext('2d') ?? null
        if (!context) return
        resize()
      }
      frame = requestAnimationFrame(animate)
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(section)
    const visibilityObserver =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
            syncAnimation()
          })
    visibilityObserver?.observe(section)
    const themeObserver = new MutationObserver(() => {
      color = getComputedStyle(canvas).color
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    })
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const bounds = section.getBoundingClientRect()
      pointer.x = event.clientX - bounds.left
      pointer.y = event.clientY - bounds.top
      pointer.active = true
    }
    const onPointerLeave = () => {
      pointer.active = false
    }
    section.addEventListener('pointermove', onPointerMove, { passive: true })
    section.addEventListener('pointerleave', onPointerLeave)
    document.addEventListener('visibilitychange', syncAnimation)
    motion.addEventListener('change', syncAnimation)
    syncAnimation()

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      visibilityObserver?.disconnect()
      themeObserver.disconnect()
      section.removeEventListener('pointermove', onPointerMove)
      section.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', syncAnimation)
      motion.removeEventListener('change', syncAnimation)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden='true'
      className='shenlan-particles pointer-events-none absolute inset-0 -z-10 size-full text-blue-500 dark:text-sky-300'
    />
  )
}
