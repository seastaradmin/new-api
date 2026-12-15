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
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'

export function HowItWorks() {
  const { t } = useTranslation()
  const steps = [
    {
      number: '01',
      title: t('Select the Bailian group'),
      description: t(
        'Open Model Square to check HappyWan and Alibaba Bailian official key rates.'
      ),
    },
    {
      number: '02',
      title: t('Create your API key'),
      description: t(
        'Generate an API key bound to the Bailian group with clear quota control.'
      ),
    },
    {
      number: '03',
      title: t('Generate 45s SOTA video'),
      description: t(
        'Call via standard API or connect your favorite tools and start saving 35% immediately.'
      ),
    },
  ]

  return (
    <section className='shenlan-deferred-section border-y border-blue-100/70 bg-blue-50/40 px-5 py-16 sm:px-8 md:py-20 dark:border-blue-400/10 dark:bg-blue-400/5'>
      <div className='mx-auto max-w-6xl'>
        <AnimateInView rootMargin='0px 0px 100px 0px' className='max-w-2xl'>
          <p className='text-xs font-semibold tracking-wide text-blue-600 dark:text-blue-400'>
            {t('Start in under a minute')}
          </p>
          <h2 className='mt-4 text-3xl leading-[1.3] font-semibold tracking-tight text-balance sm:text-4xl'>
            {t('Three steps to 35% off HappyWan.')}
          </h2>
        </AnimateInView>
        <ol className='mt-10 grid gap-8 md:grid-cols-3 md:gap-12'>
          {steps.map((step, index) => (
            <AnimateInView
              as='li'
              key={step.number}
              delay={index * 90}
              rootMargin='0px 0px 100px 0px'
              className='relative'
            >
              <span className='bg-background inline-flex size-10 items-center justify-center rounded-full border border-blue-200 font-mono text-xs font-medium text-blue-600 dark:border-blue-400/30 dark:text-blue-300'>
                {step.number}
              </span>
              <h3 className='mt-5 text-lg font-semibold'>{step.title}</h3>
              <p className='text-muted-foreground mt-2 max-w-xs text-sm leading-7'>
                {step.description}
              </p>
            </AnimateInView>
          ))}
        </ol>
      </div>
    </section>
  )
}
