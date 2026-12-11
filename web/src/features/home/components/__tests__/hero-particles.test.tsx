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
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import HeroParticles from '../hero-particles'

class MotionPreference extends EventTarget implements MediaQueryList {
  matches = false
  media = '(prefers-reduced-motion: reduce)'
  onchange = null
  addListener(): void {}
  removeListener(): void {}
}

const motion = new MotionPreference()
const frames = new Map<number, FrameRequestCallback>()
const context = {
  clearRect: vi.fn(),
  setTransform: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  stroke: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  fillStyle: '',
  strokeStyle: '',
  globalAlpha: 1,
}
let nextFrame = 0
let showSection = (_visible: boolean) => undefined as void
let pageHidden = false

beforeEach(() => {
  frames.clear()
  nextFrame = 0
  pageHidden = false
  motion.matches = false
  vi.spyOn(window, 'matchMedia').mockReturnValue(motion)
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => pageHidden)
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.set(++nextFrame, callback)
    return nextFrame
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    frames.delete(id)
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        showSection = (visible: boolean) =>
          callback(
            [{ isIntersecting: visible } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver
          )
      }
      observe(): void {}
      disconnect(): void {}
    }
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderParticles() {
  return render(
    <section>
      <HeroParticles />
      <button type='button'>Get started</button>
    </section>
  )
}

describe('hero particle lifecycle', () => {
  it('keeps decoration out of the accessibility tree and leaves the primary action available', () => {
    const { container } = renderParticles()

    expect(container.querySelector('canvas')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    expect(screen.getByRole('button', { name: 'Get started' })).toBeEnabled()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('skips canvas work when the system requests reduced motion', () => {
    motion.matches = true
    renderParticles()

    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled()
    expect(frames.size).toBe(0)
  })

  it('pauses offscreen drawing and resumes when the hero returns', () => {
    renderParticles()
    expect(frames.size).toBe(1)

    act(() => showSection(false))
    expect(frames.size).toBe(0)
    act(() => showSection(true))
    expect(frames.size).toBe(1)
  })

  it('pauses in a background tab and resumes on return', () => {
    renderParticles()

    pageHidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    expect(frames.size).toBe(0)
    pageHidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    expect(frames.size).toBe(1)
  })

  it('reacts to a motion preference change and releases its loop on unmount', () => {
    const { unmount } = renderParticles()

    motion.matches = true
    motion.dispatchEvent(new Event('change'))
    expect(frames.size).toBe(0)
    expect(context.clearRect).toHaveBeenCalled()
    motion.matches = false
    motion.dispatchEvent(new Event('change'))
    expect(frames.size).toBe(1)

    unmount()
    expect(frames.size).toBe(0)
    motion.dispatchEvent(new Event('change'))
    expect(frames.size).toBe(0)
  })

  it('leaves the page usable when a canvas context is unavailable', () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    renderParticles()

    expect(frames.size).toBe(0)
    expect(screen.getByRole('button', { name: 'Get started' })).toBeEnabled()
  })
})
