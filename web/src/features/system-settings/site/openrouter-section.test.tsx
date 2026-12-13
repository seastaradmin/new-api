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
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

import { SettingsPageProvider } from '../components/settings-page-context'
import { OpenRouterSection } from './openrouter-section'

const mutate = vi.hoisted(() => vi.fn())
vi.mock('../hooks/use-update-option', () => ({
  useUpdateOption: () => ({ mutate, isPending: false }),
}))
vi.mock('@/features/pricing/hooks/use-pricing-data', () => ({
  usePricingData: () => ({
    models: [
      {
        model_name: 'deepseek-v4-flash',
        enable_groups: ['local'],
        supported_endpoint_types: ['openai'],
      },
    ],
    groupRatio: { local: 0.5 },
  }),
}))

test('unpublishing only changes the dedicated catalog and rejects an invalid output limit', () => {
  const catalog = {
    token_id: 0,
    models: [
      {
        id: 'deepseek-v4-flash',
        enabled: true,
        group: 'local',
        context: 1024,
        output: 512,
        country: 'SG',
        created: 1700000000,
      },
    ],
  }
  const actions = document.createElement('div')
  document.body.appendChild(actions)
  try {
    render(
      <SettingsPageProvider actionsContainer={actions}>
        <OpenRouterSection initial={JSON.stringify(catalog)} />
      </SettingsPageProvider>
    )
    const save = screen.getByRole('button', { name: 'Save Changes' })
    const output = screen.getByLabelText('Max output tokens')
    expect(save).toBeDisabled()
    fireEvent.change(output, { target: { value: '2048' } })
    expect(save).toBeDisabled()
    fireEvent.change(output, { target: { value: '512' } })
    fireEvent.click(screen.getByRole('switch'))
    const country = screen.getByLabelText('Inference country (ISO)')
    fireEvent.change(country, { target: { value: 'S' } })
    expect(save).toBeDisabled()
    fireEvent.change(country, { target: { value: '' } })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    expect(mutate).toHaveBeenCalledOnce()
    const [request] = mutate.mock.calls[0]
    expect(request.key).toBe('OpenRouterCatalog')
    expect(JSON.parse(request.value)).toEqual({
      ...catalog,
      models: [{ ...catalog.models[0], enabled: false, country: '' }],
    })
  } finally {
    actions.remove()
    mutate.mockClear()
  }
})
