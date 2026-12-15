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
import { Bailian } from '@lobehub/icons'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  AudioLines,
  Clapperboard,
  Film,
  Layers3,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import type { PricingModel } from '../types'

export interface HappyWanSpotlightProps {
  happyWanModels: PricingModel[]
  bailianGroup?: string
  isHappyWanFiltered: boolean
  isBailianFiltered: boolean
  isAuthenticated: boolean
  onSelectHappyWan: () => void
  onSelectBailianGroup?: () => void
  onClearHighlightFilter: () => void
}

export function HappyWanSpotlight({
  happyWanModels,
  bailianGroup,
  isHappyWanFiltered,
  isBailianFiltered,
  isAuthenticated,
  onSelectHappyWan,
  onSelectBailianGroup,
  onClearHighlightFilter,
}: HappyWanSpotlightProps) {
  const { t } = useTranslation()

  const specs = [
    { icon: Film, label: t('45s Single-Pass') },
    { icon: Layers3, label: t('70 Multimodal References') },
    { icon: Clapperboard, label: t('Create, Edit & Extend') },
    { icon: AudioLines, label: t('Native Audio Sync') },
  ]

  const hasHappyWanModels = happyWanModels.length > 0
  let filterButton = null
  if (hasHappyWanModels) {
    filterButton = (
      <Button
        type='button'
        variant={isHappyWanFiltered ? 'outline' : 'default'}
        size='sm'
        className='h-9 rounded-full px-4 text-xs font-semibold'
        onClick={isHappyWanFiltered ? onClearHighlightFilter : onSelectHappyWan}
      >
        {isHappyWanFiltered
          ? t('Show All Models')
          : t('View HappyWan Models ({{count}})', {
              count: happyWanModels.length,
            })}
      </Button>
    )
  } else if (bailianGroup && onSelectBailianGroup) {
    filterButton = (
      <Button
        type='button'
        variant={isBailianFiltered ? 'outline' : 'default'}
        size='sm'
        className='h-9 rounded-full px-4 text-xs font-semibold'
        onClick={
          isBailianFiltered ? onClearHighlightFilter : onSelectBailianGroup
        }
      >
        {isBailianFiltered ? t('Show All Models') : t('Filter Bailian Group')}
      </Button>
    )
  }

  return (
    <section
      id='happywan'
      aria-label={t('HappyWan Flagship Offer')}
      className='relative mb-6 scroll-mt-24 overflow-hidden rounded-3xl border border-blue-200/80 bg-linear-to-br from-blue-50/95 via-sky-50/60 to-white p-5 shadow-[0_18px_48px_-32px_#1d4ed888] sm:p-6 dark:border-blue-400/25 dark:from-blue-950/60 dark:via-slate-900/90 dark:to-slate-950'
    >
      <div
        aria-hidden
        className='pointer-events-none absolute -top-28 -right-24 size-72 rounded-full bg-blue-400/15 blur-3xl dark:bg-blue-500/20'
      />
      <div className='relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8'>
        <div className='min-w-0 flex-1 space-y-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <Badge className='h-6 gap-1 rounded-full bg-blue-600 px-2.5 text-xs font-semibold text-white dark:bg-blue-500'>
              <Sparkles className='size-3' aria-hidden />
              {t('Flagship Pick')}
            </Badge>
            <Badge
              variant='secondary'
              className='h-6 gap-1 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 text-xs font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300'
            >
              <ShieldCheck className='size-3' aria-hidden />
              {t('Bailian Official Key')}
            </Badge>
            <span className='text-muted-foreground text-xs'>
              <span className='line-through'>
                {t('Official list / market 10% off')}
              </span>
              <span className='mx-1.5' aria-hidden>
                →
              </span>
              <strong className='font-semibold text-blue-700 dark:text-blue-300'>
                {t('Our Official Key: 35% Off')}
              </strong>
            </span>
          </div>

          <div className='flex items-start gap-3'>
            <div className='flex size-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-white shadow-xs dark:border-blue-400/20 dark:bg-slate-900'>
              <Bailian.Color size={26} aria-hidden />
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-baseline gap-x-2.5 gap-y-1'>
                <h2 className='text-xl font-bold tracking-tight sm:text-2xl'>
                  HappyWan
                </h2>
                <span className='text-sm font-semibold text-blue-600 dark:text-blue-300'>
                  {t('35% Off Bailian Official Key')}
                </span>
              </div>
              <p className='text-muted-foreground mt-1 text-xs leading-6 sm:text-sm'>
                {t(
                  "Alibaba's latest SOTA All-in-One video model under the Bailian group—save 35% vs. official list price with direct official keys."
                )}
              </p>
            </div>
          </div>

          <div className='flex flex-wrap gap-2'>
            {specs.map((spec) => (
              <span
                key={spec.label}
                className='inline-flex items-center gap-1.5 rounded-full border border-blue-200/70 bg-white/85 px-3 py-1 text-xs font-medium text-blue-950 dark:border-blue-400/20 dark:bg-slate-900/70 dark:text-blue-100'
              >
                <spec.icon
                  className='size-3.5 text-blue-600 dark:text-blue-400'
                  aria-hidden
                />
                {spec.label}
              </span>
            ))}
          </div>
        </div>

        <div className='flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end'>
          <div className='rounded-2xl bg-linear-to-r from-[#0e3f9e] to-[#087ea4] px-4 py-2.5 text-white shadow-sm'>
            <div className='flex items-baseline gap-2'>
              <span className='text-2xl font-bold tracking-tight'>
                {t('35% Off')}
              </span>
              <span className='text-xs text-blue-100'>
                {t('Save 35% vs. Official List')}
              </span>
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            {filterButton}

            <Button
              variant={
                hasHappyWanModels || bailianGroup ? 'outline' : 'default'
              }
              size='sm'
              className='h-9 gap-1.5 rounded-full px-4 text-xs font-semibold'
              render={<Link to={isAuthenticated ? '/dashboard' : '/sign-up'} />}
            >
              {isAuthenticated ? t('Get Official Key') : t('Use HappyWan Now')}
              <ArrowRight className='size-3.5' aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
