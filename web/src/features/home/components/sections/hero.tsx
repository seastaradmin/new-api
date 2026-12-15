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
  Clapperboard,
  Film,
  Layers3,
  ShieldCheck,
  Sparkles,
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
  'h-12 gap-2.5 rounded-full bg-blue-600 px-7 text-sm font-semibold text-white shadow-[0_6px_20px_-8px_#2563eb99] [a]:hover:bg-blue-700 focus-visible:ring-blue-500/30 dark:bg-blue-500 dark:[a]:hover:bg-blue-600'

const SECONDARY_ACTION_CLASSES =
  'h-12 rounded-full border-blue-200 bg-white/80 px-7 text-sm text-blue-950 hover:bg-blue-50 dark:border-blue-400/25 dark:bg-blue-400/10 dark:text-blue-100 dark:hover:bg-blue-400/20'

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
    {
      metric: '45s',
      title: t('Single-Pass Video'),
      description: t('Multi-shot continuity without stitching'),
      icon: Film,
    },
    {
      metric: '70',
      title: t('Multimodal References'),
      description: t('Images, keyframes, video & audio'),
      icon: Layers3,
    },
    {
      metric: 'All-in-One',
      title: t('Create, Edit & Extend'),
      description: t('Text, image, ref, edit in one model'),
      icon: Clapperboard,
    },
    {
      metric: 'HD + Audio',
      title: t('Native Audio Sync'),
      description: t('Synchronized dialogue, SFX & cinema quality'),
      icon: AudioLines,
    },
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
            <div className='flex flex-wrap items-center gap-2.5'>
              <p className='inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-300'>
                <span className='h-px w-6 bg-blue-500' aria-hidden />
                {systemName}
                <span className='text-blue-300 dark:text-blue-700' aria-hidden>
                  /
                </span>
                {t('Flagship · Bailian Official Key')}
              </p>
              <Badge className='h-6 gap-1 rounded-full bg-blue-600 px-2.5 text-xs font-semibold text-white dark:bg-blue-500'>
                <Sparkles className='size-3' aria-hidden />
                {t('35% Off')}
              </Badge>
            </div>

            <h1 className='mt-5 text-[clamp(2.35rem,4.5vw,4.15rem)] leading-[1.15] font-semibold tracking-[-0.04em] text-balance'>
              <span className='block'>HappyWan</span>
              <span className='shenlan-gradient-text mt-1 block text-blue-600 dark:text-blue-400'>
                {t('35% Off Bailian Official Key.')}
              </span>
            </h1>

            <p className='text-muted-foreground mt-5 max-w-xl text-base leading-8 sm:text-lg'>
              {t(
                "Alibaba's latest SOTA All-in-One video model. Generate up to 45s in one pass with 70 multimodal references—direct official key at 35% off while others charge 90% or list price."
              )}
            </p>

            <div
              aria-label={t('HappyWan price comparison')}
              className='mt-6 grid max-w-xl grid-cols-3 gap-2.5 sm:gap-3'
            >
              <div className='rounded-2xl border border-blue-100/80 bg-white/75 px-3.5 py-3 dark:border-blue-400/15 dark:bg-slate-900/50'>
                <p className='text-muted-foreground text-[11px] font-medium'>
                  {t('Official List')}
                </p>
                <p className='text-muted-foreground mt-1 font-mono text-base font-semibold line-through sm:text-lg'>
                  100%
                </p>
              </div>
              <div className='rounded-2xl border border-blue-100/80 bg-white/75 px-3.5 py-3 dark:border-blue-400/15 dark:bg-slate-900/50'>
                <p className='text-muted-foreground text-[11px] font-medium'>
                  {t('Market Resellers')}
                </p>
                <p className='text-muted-foreground mt-1 text-base font-semibold line-through sm:text-lg'>
                  {t('10% Off')}
                </p>
              </div>
              <div className='rounded-2xl border border-blue-500/40 bg-blue-600/10 px-3.5 py-3 shadow-[0_8px_24px_-16px_#2563eb99] ring-1 ring-blue-500/20 dark:border-blue-400/40 dark:bg-blue-500/20'>
                <p className='text-[11px] font-semibold text-blue-700 dark:text-blue-300'>
                  {t('Our Official Key')}
                </p>
                <p className='mt-1 text-base font-bold text-blue-600 sm:text-lg dark:text-blue-200'>
                  {t('35% Off')}
                </p>
              </div>
            </div>

            <div className='mt-7 flex flex-wrap items-center gap-3'>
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
            </div>

            <div className='mt-5'>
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
            <div className='relative overflow-hidden rounded-[1.75rem] border border-blue-200/80 bg-white/90 p-5 shadow-[0_24px_60px_-28px_#1e40af55] backdrop-blur-xl sm:p-6 dark:border-blue-400/25 dark:bg-slate-900/80 dark:shadow-[0_24px_60px_-28px_#020617cc]'>
              <div
                aria-hidden
                className='pointer-events-none absolute -top-24 -right-24 size-60 rounded-full bg-sky-300/25 blur-3xl dark:bg-blue-500/20'
              />

              <div className='relative flex items-start justify-between gap-3'>
                <div className='flex min-w-0 items-center gap-3'>
                  <div className='flex size-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/90 dark:border-blue-400/20 dark:bg-blue-500/15'>
                    <Bailian.Color size={26} aria-hidden />
                  </div>
                  <div className='min-w-0'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <span className='text-lg font-bold tracking-tight'>
                        HappyWan
                      </span>
                      <Badge
                        variant='secondary'
                        className='rounded-full bg-blue-100/80 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-200'
                      >
                        SOTA
                      </Badge>
                    </div>
                    <p className='text-muted-foreground text-xs'>
                      {t('Alibaba Bailian All-in-One Video Model')}
                    </p>
                  </div>
                </div>
                <div className='inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300'>
                  <ShieldCheck className='size-3.5' aria-hidden />
                  {t('Official Key')}
                </div>
              </div>

              <div className='relative mt-5 rounded-2xl bg-linear-to-r from-[#0e3f9e] via-[#1557c4] to-[#087ea4] p-4 text-white shadow-inner'>
                <div className='flex flex-wrap items-baseline justify-between gap-2'>
                  <div>
                    <p className='text-xs font-medium text-blue-100'>
                      {t('Bailian Group Direct Rate')}
                    </p>
                    <p className='mt-1 text-3xl font-bold tracking-tight'>
                      {t('35% Off')}
                    </p>
                  </div>
                  <div className='text-right'>
                    <span className='inline-flex rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white'>
                      {t('Save 35% vs. Official List')}
                    </span>
                    <p className='mt-1 text-[11px] text-blue-100/90'>
                      {t('Beats market 10% off channels')}
                    </p>
                  </div>
                </div>
              </div>

              <div className='relative mt-4 grid grid-cols-2 gap-2.5 sm:gap-3'>
                {highlights.map((item) => (
                  <div
                    key={item.metric}
                    className='rounded-2xl border border-blue-100/80 bg-blue-50/35 p-3.5 dark:border-blue-400/15 dark:bg-blue-400/5'
                  >
                    <div className='flex items-center justify-between gap-2'>
                      <span className='font-mono text-sm font-bold text-blue-700 dark:text-blue-300'>
                        {item.metric}
                      </span>
                      <item.icon
                        className='size-4 text-blue-600/80 dark:text-blue-400'
                        aria-hidden
                      />
                    </div>
                    <p className='mt-1.5 text-xs font-semibold sm:text-sm'>
                      {item.title}
                    </p>
                    <p className='text-muted-foreground mt-0.5 text-[11px] leading-5'>
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>

              <div className='relative mt-4 flex items-center justify-between gap-3 border-t border-blue-100/80 pt-3.5 dark:border-blue-400/15'>
                <div className='flex items-center gap-2'>
                  <img
                    src={logo}
                    alt={systemName}
                    className='size-6 rounded-md object-contain'
                  />
                  <span className='text-xs font-semibold text-blue-900 dark:text-blue-100'>
                    {systemName}
                  </span>
                </div>
                <span className='text-muted-foreground text-xs'>
                  {t('Bailian Group · Instant API Access')}
                </span>
              </div>
            </div>
            <figcaption className='mt-3 text-center text-xs tracking-wide text-blue-700/80 sm:text-sm dark:text-blue-300/80'>
              {t('Flagship video power, backed by one unified AI gateway.')}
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
