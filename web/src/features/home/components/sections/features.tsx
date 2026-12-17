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
import { MonitorPlay, Film, Layers3, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'
import { cn } from '@/lib/utils'

interface FeaturesProps {
  className?: string
}

export function Features(props: FeaturesProps) {
  const { t } = useTranslation()
  const features = [
    {
      title: '4K HDR',
      description: t(
        'HappyWan Prime outputs 10-bit 4K HDR video in H.265, preserving detail in bright skies and deep shadows.'
      ),
      icon: MonitorPlay,
    },
    {
      title: t('45s Single-Pass Generation'),
      description: t(
        'Break past 5–10 second clips with smooth multi-shot cinematic sequences generated in a single pass.'
      ),
      icon: Film,
    },
    {
      title: t('70 Multimodal References'),
      description: t(
        'Combine text, first/last frames, images, video clips, and audio for consistent characters and scenes.'
      ),
      icon: Layers3,
    },
    {
      title: t('All-in-One & Full Model Hub'),
      description: t(
        'Generate, edit, and extend videos with native audio sync—and share one API key across OpenAI, Claude, Gemini, and DeepSeek.'
      ),
      icon: Sparkles,
    },
  ]

  return (
    <section
      className={cn(
        'shenlan-deferred-section px-5 py-16 sm:px-8 md:py-24',
        props.className
      )}
    >
      <div className='mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.4fr] lg:gap-20'>
        <AnimateInView
          rootMargin='0px 0px 100px 0px'
          className='min-w-0 lg:pt-5'
        >
          <p className='text-xs font-semibold tracking-wide text-blue-600 dark:text-blue-400'>
            {t('Why HappyWan here')}
          </p>
          <h2 className='mt-4 text-3xl leading-[1.3] font-semibold tracking-tight text-balance sm:text-4xl'>
            {t('SOTA video quality. Unbeatable 35% off.')}
          </h2>
          <p className='text-muted-foreground mt-5 text-sm leading-7 sm:text-base'>
            {t(
              'With an official Bailian key, you pay 65% of the list price for HappyWan and save 35%.'
            )}
          </p>
          <img
            src='/happywan-whale.webp'
            alt={t('A whale breaching in front of a traveler on the shore')}
            loading='lazy'
            width={1024}
            height={576}
            className='mt-6 aspect-video w-full rounded-2xl object-cover shadow-lg ring-1 ring-black/5 dark:ring-white/10'
          />
        </AnimateInView>
        <div className='grid gap-4 sm:grid-cols-2'>
          {features.map((feature, index) => (
            <AnimateInView
              as='article'
              key={feature.title}
              delay={index * 70}
              rootMargin='0px 0px 100px 0px'
              className='shenlan-feature-card rounded-[1.25rem] border border-blue-100/80 bg-blue-50/25 p-6 transition-colors hover:border-blue-200 hover:bg-blue-50/60 dark:border-blue-400/15 dark:bg-blue-400/5 dark:hover:border-blue-400/30 dark:hover:bg-blue-400/10'
            >
              <div className='flex size-10 items-center justify-center rounded-[0.75rem] bg-blue-100/70 text-blue-600 dark:bg-blue-400/15 dark:text-blue-400'>
                <feature.icon
                  className='size-5'
                  strokeWidth={1.7}
                  aria-hidden
                />
              </div>
              <h3 className='mt-5 text-base font-semibold'>{feature.title}</h3>
              <p className='text-muted-foreground mt-2 text-sm leading-7'>
                {feature.description}
              </p>
            </AnimateInView>
          ))}
        </div>
      </div>
    </section>
  )
}
