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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import type { UsageLog } from '../../data/schema'
import type { TaskLog } from '../../types'
import { DetailsDialog } from '../dialogs/details-dialog'
import { TaskDetailsDialog } from '../dialogs/task-details-dialog'

const queryClients: QueryClient[] = []

function makeQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {}, { updatedAt: Date.now() + 60_000 })
  queryClients.push(client)
  return client
}

afterEach(() => {
  for (const client of queryClients) {
    client.clear()
  }
  queryClients.length = 0
})

describe('upstream request IDs in detail dialogs', () => {
  test('shows submit and poll upstream request IDs in usage log details for admins only', () => {
    const log: UsageLog = {
      id: 1,
      user_id: 1,
      created_at: 1,
      type: 6,
      content: 'refund',
      username: 'admin',
      token_name: 'img',
      model_name: 'gpt-image-2.6-flare',
      quota: 100,
      prompt_tokens: 0,
      completion_tokens: 0,
      use_time: 0,
      is_stream: false,
      channel: 10,
      channel_name: '图像生成',
      token_id: 1,
      group: 's-image',
      ip: '',
      other: JSON.stringify({
        is_task: true,
        admin_info: {
          upstream_request_id: 'up-submit-1',
          poll_upstream_request_id: 'up-poll-2',
        },
      }),
      request_id: 'req-1',
      upstream_request_id: 'up-poll-2',
    }

    const client = makeQueryClient()
    const view = render(
      <QueryClientProvider client={client}>
        <DetailsDialog
          log={log}
          isAdmin
          isRoot={false}
          open
          onOpenChange={() => undefined}
        />
      </QueryClientProvider>
    )
    expect(screen.getByText('up-poll-2')).toBeVisible()
    expect(screen.getByText('up-submit-1')).toBeVisible()

    view.rerender(
      <QueryClientProvider client={client}>
        <DetailsDialog
          log={log}
          isAdmin={false}
          isRoot={false}
          open
          onOpenChange={() => undefined}
        />
      </QueryClientProvider>
    )
    expect(screen.getByText('up-poll-2')).toBeVisible()
    expect(screen.queryByText('up-submit-1')).toBeNull()
  })

  test('shows submit and poll upstream request IDs in task details for admins only', () => {
    const task: TaskLog = {
      id: 1,
      user_id: 1,
      platform: 'shuaiapi-image',
      task_id: 'task_public',
      action: 'GENERATE',
      channel_id: 10,
      group: 's-image',
      quota: 100,
      submit_time: 1,
      status: 'FAILURE',
      fail_reason: 'Image task failed',
      admin_info: {
        request_id: 'req-1',
        upstream_request_id: 'up-submit-1',
        poll_upstream_request_id: 'up-poll-2',
      },
    }

    const view = render(
      <TaskDetailsDialog
        log={task}
        isAdmin
        isRoot={false}
        open
        onOpenChange={() => undefined}
      />
    )
    expect(screen.getByText('up-submit-1')).toBeVisible()
    expect(screen.getByText('up-poll-2')).toBeVisible()

    view.rerender(
      <TaskDetailsDialog
        log={task}
        isAdmin={false}
        isRoot={false}
        open
        onOpenChange={() => undefined}
      />
    )
    expect(screen.queryByText('up-submit-1')).toBeNull()
    expect(screen.queryByText('up-poll-2')).toBeNull()
  })
})
