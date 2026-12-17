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
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  HappyWanSpotlight,
  type HappyWanSpotlightProps,
} from '../components/happywan-spotlight'
import type { PricingModel } from '../types'

function renderSpotlight(overrides: Partial<HappyWanSpotlightProps> = {}) {
  const props: HappyWanSpotlightProps = {
    happyWanModels: [],
    bailianGroup: undefined,
    isHappyWanFiltered: false,
    isBailianFiltered: false,
    isAuthenticated: false,
    onSelectHappyWan: vi.fn(),
    onSelectBailianGroup: vi.fn(),
    onClearHighlightFilter: vi.fn(),
    ...overrides,
  }

  const root = createRootRoute({ component: Outlet })
  const pricing = createRoute({
    getParentRoute: () => root,
    path: '/pricing',
    component: () => <HappyWanSpotlight {...props} />,
  })
  const signUp = createRoute({
    getParentRoute: () => root,
    path: '/sign-up',
    component: () => null,
  })
  const dashboard = createRoute({
    getParentRoute: () => root,
    path: '/dashboard',
    component: () => null,
  })
  const router = createRouter({
    routeTree: root.addChildren([pricing, signUp, dashboard]),
    history: createMemoryHistory({ initialEntries: ['/pricing'] }),
  })

  return {
    props,
    ...render(<RouterProvider router={router} />),
  }
}

const sampleHappyWanModel: PricingModel = {
  id: 101,
  model_name: 'happywan-1.0',
  quota_type: 1,
  model_ratio: 1,
  completion_ratio: 1,
  enable_groups: ['bailian'],
}

describe('HappyWanSpotlight', () => {
  it('identifies Prime as the 4K HDR model in the featured offer', async () => {
    renderSpotlight({
      bailianGroup: 'bailian',
      happyWanModels: [
        { ...sampleHappyWanModel, model_name: 'happywan-prime' },
      ],
    })
    expect(
      await screen.findByRole('heading', { name: 'HappyWan Prime' })
    ).toBeVisible()
    expect(screen.getByText('4K HDR')).toBeVisible()
    expect(screen.getByText('Hot')).toHaveClass('bg-red-600')
    expect(screen.getByText('35% Off')).toBeVisible()
  })

  it('explains the 1080p limit when only standard HappyWan is listed', async () => {
    renderSpotlight({
      bailianGroup: 'bailian',
      happyWanModels: [{ ...sampleHappyWanModel, model_name: 'happywan' }],
    })
    expect(
      await screen.findByRole('heading', { name: 'HappyWan' })
    ).toBeVisible()
    expect(screen.getByText(/HappyWan Prime is not listed/)).toBeVisible()
    expect(screen.queryByText(/select happywan-prime/)).not.toBeInTheDocument()
  })

  it('filters HappyWan models when present and resets when already filtered', async () => {
    const user = userEvent.setup()
    const { props, unmount } = renderSpotlight({
      happyWanModels: [sampleHappyWanModel],
    })

    const filterBtn = await screen.findByRole('button', {
      name: /View HappyWan Models/,
    })
    await user.click(filterBtn)
    expect(props.onSelectHappyWan).toHaveBeenCalledTimes(1)
    unmount()

    const filtered = renderSpotlight({
      happyWanModels: [sampleHappyWanModel],
      isHappyWanFiltered: true,
    })
    const clearBtn = await screen.findByRole('button', {
      name: 'Show All Models',
    })
    await user.click(clearBtn)
    expect(filtered.props.onClearHighlightFilter).toHaveBeenCalledTimes(1)
  })

  it('falls back to filtering the Bailian group before HappyWan models are added', async () => {
    const user = userEvent.setup()
    const { props } = renderSpotlight({
      bailianGroup: 'bailian',
      isAuthenticated: true,
    })

    const bailianBtn = await screen.findByRole('button', {
      name: 'Filter Bailian Group',
    })
    await user.click(bailianBtn)
    expect(props.onSelectBailianGroup).toHaveBeenCalledTimes(1)

    expect(
      screen.getByRole('button', { name: 'Get Official Key' })
    ).toHaveAttribute('href', '/dashboard')
  })
})
