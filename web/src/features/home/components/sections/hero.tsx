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
  Bailian,
  CherryStudio,
  Claude,
  DeepSeek,
  Gemini,
  OpenAI,
} from '@lobehub/icons'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Film,
  Layers3,
  Flame,
  Terminal,
} from 'lucide-react'
import { lazy, Suspense, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { cn } from '@/lib/utils'

import '@/styles/home.css'

const HeroParticles = lazy<ComponentType>(() =>
  import('../hero-particles').catch(() => ({ default: () => null }))
)

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

const PRIMARY_ACTION_CLASSES =
  'h-12 gap-2.5 rounded-full bg-blue-600 px-4 sm:px-6 text-sm font-semibold text-white shadow-[0_6px_20px_-8px_#2563eb99] [a]:hover:bg-blue-700 focus-visible:ring-blue-500/30 dark:bg-blue-500 dark:[a]:hover:bg-blue-600'

const SECONDARY_ACTION_CLASSES =
  'h-12 rounded-full border-blue-200 bg-white/80 px-4 sm:px-6 text-sm text-blue-950 hover:bg-blue-50 dark:border-blue-400/25 dark:bg-blue-400/10 dark:text-blue-100 dark:hover:bg-blue-400/20'

const DOCS_LINK_CLASSES =
  'inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-blue-600 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 dark:hover:text-blue-300'

const ECOSYSTEM_MODELS = [
  { name: 'OpenAI', icon: <OpenAI size={17} aria-hidden /> },
  { name: 'Claude', icon: <Claude.Color size={18} aria-hidden /> },
  { name: 'Gemini', icon: <Gemini.Color size={18} aria-hidden /> },
  { name: 'DeepSeek', icon: <DeepSeek.Color size={19} aria-hidden /> },
]

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const { systemName, logo } = useSystemConfig()
  const docsUrl =
    (status?.docs_link as string | undefined) || 'https://docs.newapi.pro'
  const docsIsExternal = docsUrl.startsWith('http')
  const docsContent = (
    <>
      {t('Docs')}
      <ArrowUpRight className='size-3.5' aria-hidden />
    </>
  )

  const highlights = [
    { title: t('45s Single-Pass'), icon: Film },
    { title: t('70 Multimodal References'), icon: Layers3 },
    { title: t('Native Audio Sync'), icon: AudioLines },
  ]

  return (
    <section
      className={cn(
        'shenlan-hero relative isolate overflow-hidden bg-linear-to-b from-blue-50/85 via-sky-50/35 to-background px-5 pt-28 pb-12 sm:px-8 sm:pt-36 sm:pb-16 dark:from-blue-950/45 dark:via-blue-950/15',
        props.className
      )}
    >
      <div
        aria-hidden
        className='shenlan-hero-glow pointer-events-none absolute -top-48 right-[-15rem] -z-10 size-[48rem] rounded-full bg-sky-200/35 blur-3xl dark:bg-blue-600/20'
      />
      <div
        aria-hidden
        className='shenlan-hero-grid pointer-events-none absolute inset-0 -z-10'
      />
      <Suspense fallback={null}>
        <HeroParticles />
      </Suspense>
      <div className='mx-auto max-w-6xl'>
        <div className='grid items-center gap-10 lg:grid-cols-[1.08fr_1fr] lg:gap-14'>
          <div className='shenlan-hero-copy min-w-0'>
            <div className='flex flex-wrap items-center gap-3'>
              <Badge className='h-6 bg-red-600 px-2.5 font-semibold text-white'>
                <Flame aria-hidden />
                {t('Hot')}
              </Badge>
              <span className='inline-flex items-center gap-2 text-base font-semibold text-blue-700 sm:text-lg dark:text-blue-200'>
                <Bailian.Color size={18} aria-hidden />
                {t('35% Off Bailian Official Key')}
              </span>
            </div>

            <h1 className='mt-5 text-[clamp(2rem,4.8vw,4.25rem)] leading-[1.1] font-bold tracking-[-0.045em]'>
              HappyWan Prime
              <span className='shenlan-gradient-text mt-1.5 block w-fit text-blue-600 dark:text-blue-400'>
                4K HDR
              </span>
            </h1>
            <p className='text-muted-foreground mt-5 max-w-lg text-base leading-8 text-pretty sm:text-lg'>
              {t(
                'Generate up to 45 seconds of video in one pass. Edit and extend scenes with synchronized dialogue and sound effects.'
              )}
            </p>

            <div className='mt-7 flex flex-wrap items-center gap-3 sm:gap-4'>
              <Button
                className={PRIMARY_ACTION_CLASSES}
                render={
                  <Link
                    to={props.isAuthenticated ? '/dashboard' : '/sign-up'}
                  />
                }
              >
                {props.isAuthenticated
                  ? t('Go to Dashboard')
                  : t('Use HappyWan Now')}
                <ArrowRight className='size-4' aria-hidden />
              </Button>
              <Button
                variant='outline'
                className={SECONDARY_ACTION_CLASSES}
                render={<Link to='/pricing' hash='happywan' />}
              >
                {t('View 35% Off Pricing')}
              </Button>
              {docsIsExternal ? (
                <a
                  href={docsUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  className={DOCS_LINK_CLASSES}
                >
                  {docsContent}
                </a>
              ) : (
                <Link to={docsUrl} className={DOCS_LINK_CLASSES}>
                  {docsContent}
                </Link>
              )}
            </div>
          </div>

          <figure
            aria-label={t('HappyWan Flagship Showcase')}
            className='shenlan-hero-visual relative mx-auto w-full max-w-[32rem] min-w-0'
          >
            <div className='relative isolate aspect-[8/5] overflow-hidden rounded-3xl bg-blue-950 text-white shadow-[0_22px_48px_-24px_#12397888] ring-1 ring-black/10 dark:ring-white/15'>
              <img
                src='/happywan-dusk.webp'
                alt={t('A sailboat crossing a fjord at sunset')}
                fetchPriority='high'
                className='absolute inset-0 -z-10 size-full object-cover'
              />
              <div className='flex items-center gap-2 bg-linear-to-b from-slate-950/60 to-transparent p-5 pb-10 text-sm font-semibold'>
                <img
                  src={logo}
                  alt={systemName}
                  className='size-6 rounded-md bg-white p-0.5'
                />
                <span aria-hidden className='truncate'>
                  {systemName}
                </span>
              </div>
              <div className='absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-linear-to-t from-slate-950/80 to-transparent p-5 pt-12 font-mono text-xs font-medium sm:text-sm'>
                <span>3840 × 2160</span>
                <span>10-bit · H.265</span>
              </div>
            </div>
            <figcaption>
              <ul className='mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-medium text-blue-950 dark:text-blue-100'>
                {highlights.map(({ title, icon: Icon }) => (
                  <li key={title} className='inline-flex items-center gap-1.5'>
                    <Icon
                      className='size-4 text-blue-600 dark:text-blue-300'
                      aria-hidden
                    />
                    {title}
                  </li>
                ))}
              </ul>
            </figcaption>
          </figure>
        </div>

        <div className='mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-blue-100/80 pt-7 text-sm sm:mt-16 dark:border-blue-400/15'>
          <p className='text-muted-foreground text-xs'>
            {t('Flagship HappyWan + full AI ecosystem')}
          </p>
          <span className='inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50/80 px-3 py-1 text-xs font-semibold text-blue-800 dark:border-blue-400/25 dark:bg-blue-500/15 dark:text-blue-200'>
            <Bailian.Color size={16} aria-hidden />
            {t('Alibaba Bailian · HappyWan')}
          </span>
          {ECOSYSTEM_MODELS.map((model) => (
            <span
              key={model.name}
              className='text-muted-foreground inline-flex items-center gap-2 text-xs font-medium'
            >
              {model.icon}
              {model.name}
            </span>
          ))}
          <span className='bg-border/60 hidden h-3.5 w-px sm:inline-block' />
          <a
            href='https://cherry-ai.com'
            target='_blank'
            rel='noopener noreferrer'
            className='inline-flex min-h-8 items-center gap-2 text-xs font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-300'
          >
            <CherryStudio.Color size={18} aria-hidden />
            Cherry Studio
          </a>
          <a
            href='https://ccswitch.io'
            target='_blank'
            rel='noopener noreferrer'
            className='inline-flex min-h-8 items-center gap-2 text-xs font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-300'
          >
            <Terminal
              className='size-4 text-blue-600 dark:text-blue-400'
              aria-hidden
            />
            CC Switch
          </a>
        </div>
      </div>
    </section>
  )
}
