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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as z from 'zod'

import { GroupSelector, ModelSelector } from '@/components/model-group-selector'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'

import { SettingsSwitchField } from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'

const catalogSchema = z
  .object({
    token_id: z.int().nonnegative(),
    models: z
      .array(
        z
          .object({
            id: z.string().min(1),
            group: z.string().min(1),
            enabled: z.boolean(),
            context: z.int().positive(),
            output: z.int().positive(),
            country: z.string().regex(/^(?:[A-Z]{2})?$/),
            created: z.int().positive(),
            hugging_face_id: z.string().optional(),
          })
          .refine((m) => m.output <= m.context)
      )
      .max(500),
  })
  .refine((c) => new Set(c.models.map((m) => m.id)).size === c.models.length)

type Catalog = z.infer<typeof catalogSchema>

function readCatalog(raw: string) {
  try {
    return catalogSchema.safeParse(JSON.parse(raw)).data
  } catch {
    return undefined
  }
}

export function OpenRouterSection({ initial }: { initial: string }) {
  const { t } = useTranslation()
  const update = useUpdateOption()
  const { models, groupRatio, isLoading, error, refetch } = usePricingData()
  const [saved] = useState(() => readCatalog(initial))
  const [catalog, setCatalog] = useState<Catalog>(
    saved ?? { token_id: 0, models: [] }
  )
  if (!saved) return <p role='alert'>{t('Invalid parameters')}</p>
  const changed = JSON.stringify(saved) !== JSON.stringify(catalog)
  const valid = catalogSchema.safeParse(catalog).success
  const available = models.filter((m) =>
    m.supported_endpoint_types?.includes('openai')
  )
  const addable = available.filter(
    (m) => !catalog.models.some((row) => row.id === m.model_name)
  )
  const patch = (i: number, fields: Partial<Catalog['models'][number]>) =>
    setCatalog((prev) => ({
      ...prev,
      models: prev.models.map((m, index) =>
        index === i ? { ...m, ...fields } : m
      ),
    }))
  return (
    <SettingsSection title={t('OpenRouter catalog')}>
      <SettingsPageFormActions
        onSave={() =>
          update.mutate({
            key: 'OpenRouterCatalog',
            value: JSON.stringify(catalog),
          })
        }
        isSaving={update.isPending}
        isSaveDisabled={!changed || !valid}
        onReset={() => setCatalog(saved)}
        isResetDisabled={!changed}
      />
      <p className='text-muted-foreground text-sm'>
        {t(
          'Only published models appear here. Prices follow the selected group. The website catalog is unchanged.'
        )}
      </p>
      <a
        href='/api/openrouter/models'
        target='_blank'
        rel='noreferrer'
        className='w-fit text-sm underline'
      >
        /api/openrouter/models
      </a>
      <div className='grid gap-2'>
        <Label htmlFor='or-token'>{t('Token ID')}</Label>
        <Input
          id='or-token'
          className='max-w-xs'
          type='number'
          min={1}
          value={catalog.token_id || ''}
          onChange={(e) =>
            setCatalog({ ...catalog, token_id: Number(e.target.value) })
          }
        />
        <p className='text-muted-foreground text-xs'>
          {t(
            'Optional dedicated token ID, never the key. Binding limits this token to chat completions for published models. Delete the token before unbinding.'
          )}
        </p>
      </div>
      {catalog.models.map((row, i) => {
        const model = available.find((m) => m.model_name === row.id)
        const groups = (model?.enable_groups ?? []).filter(
          (g) => g !== 'auto' && groupRatio[g] > 0
        )
        return (
          <fieldset
            className='grid min-w-0 gap-3 rounded-lg border p-4'
            key={row.id || 'new'}
          >
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='flex flex-wrap gap-2'>
                {row.id ? (
                  <strong className='text-sm break-all'>{row.id}</strong>
                ) : (
                  <ModelSelector
                    selectedModel=''
                    models={addable.map((m) => ({
                      label: m.model_name,
                      value: m.model_name,
                    }))}
                    onModelChange={(id) => {
                      const choices =
                        available
                          .find((m) => m.model_name === id)
                          ?.enable_groups.filter(
                            (g) => g !== 'auto' && groupRatio[g] > 0
                          ) ?? []
                      patch(i, {
                        id,
                        group: choices.length === 1 ? choices[0] : '',
                      })
                    }}
                  />
                )}
                {row.id && (
                  <GroupSelector
                    selectedGroup={row.group}
                    groups={groups.map((value) => ({
                      value,
                      label: value,
                      ratio: groupRatio[value],
                    }))}
                    onGroupChange={(group) => patch(i, { group })}
                  />
                )}
              </div>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                onClick={() =>
                  setCatalog({
                    ...catalog,
                    models: catalog.models.filter((_, index) => index !== i),
                  })
                }
              >
                {t('Remove')}
              </Button>
            </div>
            <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
              {(['context', 'output'] as const).map((k) => (
                <div key={k} className='grid gap-2'>
                  <Label htmlFor={k + i}>
                    {k === 'context'
                      ? t('Context length')
                      : t('Max output tokens')}
                  </Label>
                  <Input
                    id={k + i}
                    type='number'
                    min={1}
                    max={k === 'output' ? row.context : undefined}
                    value={row[k] || ''}
                    onChange={(e) => patch(i, { [k]: Number(e.target.value) })}
                  />
                </div>
              ))}
              <div className='grid gap-2'>
                <Label htmlFor={`country${i}`}>
                  {t('Inference country (ISO)')}
                </Label>
                <Input
                  id={`country${i}`}
                  placeholder={t('Optional')}
                  maxLength={2}
                  value={row.country}
                  onChange={(e) =>
                    patch(i, { country: e.target.value.toUpperCase() })
                  }
                />
              </div>
              <div className='grid gap-2'>
                <Label htmlFor={`hf${i}`}>Hugging Face ID</Label>
                <Input
                  id={`hf${i}`}
                  value={row.hugging_face_id ?? ''}
                  onChange={(e) =>
                    patch(i, { hugging_face_id: e.target.value.trim() })
                  }
                />
              </div>
            </div>
            <SettingsSwitchField
              controlId={`published${i}`}
              label={t('Published')}
              checked={row.enabled}
              disabled={
                !row.enabled && (!row.group || !groups.includes(row.group))
              }
              onCheckedChange={(enabled) => patch(i, { enabled })}
            />
          </fieldset>
        )
      })}
      {error && (
        <Button variant='outline' onClick={() => void refetch()}>
          {t('Retry')}
        </Button>
      )}
      {!valid && (
        <p role='alert' className='text-destructive text-sm'>
          {t(
            'Select a model and group. Output must not exceed context length. Leave the country blank or enter a two-letter code.'
          )}
        </p>
      )}
      <Button
        className='w-fit'
        variant='outline'
        disabled={isLoading || !addable.length || !valid}
        onClick={() =>
          setCatalog({
            ...catalog,
            models: [
              ...catalog.models,
              {
                id: '',
                group: '',
                context: 0,
                output: 0,
                enabled: false,
                country: '',
                created: Math.floor(Date.now() / 1000),
              },
            ],
          })
        }
      >
        {t('Add model')}
      </Button>
    </SettingsSection>
  )
}
