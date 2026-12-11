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
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AnimateInView } from '../animate-in-view'

let enterViewport = () => undefined as void

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        enterViewport = () =>
          callback(
            [{ isIntersecting: true } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver
          )
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('progressive section entrance', () => {
  it('shows content immediately with reduced motion enabled', () => {
    const { container } = render(<AnimateInView>Section content</AnimateInView>)

    expect(container.firstElementChild).not.toHaveClass('opacity-0')
    expect(container.firstElementChild).not.toHaveClass(
      'landing-animate-fade-up'
    )
  })

  it('shows content without animation when intersection observation is unavailable', () => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...media, matches: false })
    vi.stubGlobal('IntersectionObserver', undefined)
    const { container } = render(<AnimateInView>Section content</AnimateInView>)

    expect(container.firstElementChild).not.toHaveClass('opacity-0')
  })

  it('reveals an article when it approaches the viewport while preserving its semantic role', () => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...media, matches: false })
    render(
      <AnimateInView as='article' rootMargin='0px 0px 100px 0px'>
        Model access
      </AnimateInView>
    )
    const article = screen.getByRole('article')
    expect(article).toHaveClass('opacity-0')

    act(() => enterViewport())
    expect(article).not.toHaveClass('opacity-0')
    expect(article).toHaveClass('landing-animate-fade-up')
  })

  it('reveals a keyboard-focused action before an intersection event', async () => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...media, matches: false })
    const user = userEvent.setup()
    const { container } = render(
      <AnimateInView>
        <button type='button'>Get started</button>
      </AnimateInView>
    )
    expect(container.firstElementChild).toHaveClass('opacity-0')

    await user.tab()
    expect(screen.getByRole('button', { name: 'Get started' })).toHaveFocus()
    expect(container.firstElementChild).not.toHaveClass('opacity-0')
    expect(container.firstElementChild).not.toHaveClass(
      'landing-animate-fade-up'
    )
  })
})
