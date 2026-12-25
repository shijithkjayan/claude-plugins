import { expect, test } from 'claude-code/testing'

const NOW = Date.parse('2026-12-16T12:00:00Z')

const PANE = {
  plugin: 'session-status',
  component: 'Pane',
  requestId: 'session-status',
  props: {
    title: 'Sessions',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const SESSIONS = [
  {
    sessionId: 'local_a',
    title: 'Fix login bug',
    cwd: '/Users/me/Sites/shop/.claude/worktrees/fix-login',
    state: 'needs_input',
    live: true,
    lastActivityAt: '2026-12-16T11:50:00Z',
  },
  {
    sessionId: 'local_b',
    title: 'Release checklist',
    cwd: '/Users/me/Sites/api',
    state: 'idle',
    live: false,
    lastActivityAt: '2026-12-15T12:00:00Z',
    prNumber: 42,
    prState: 'MERGED',
  },
  {
    sessionId: 'local_c',
    title: 'Old spike',
    state: 'idle',
    live: false,
    lastActivityAt: '2026-12-10T12:00:00Z',
  },
]

type On = Parameters<Parameters<typeof test>[1]>[1]

const stubStore = (on: On, initial: Record<string, unknown> = {}) => {
  const data = new Map(Object.entries(initial))
  on('mcp.connect', () => ({
    value: { isConnected: true, server: 'ccd_session_mgmt' },
  }))
  on('store.get', (_, e) => ({ value: data.get(e.key) }))
  on('store.set', (_, e) => {
    data.set(e.key, e.value)

    return { value: undefined }
  })

  return data
}

const text = (value: string) => ({
  value: { content: [{ type: 'text', text: value }], isError: false },
})

test('the pane groups sessions, shows a clipped summary and archive hints', async ($, on) => {
  stubStore(on)
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.now', () => ({ value: NOW }))
  on('clock.every', () => ({ value: {} }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? text(JSON.stringify(SESSIONS))
      : text(
          'Session "x" (idle) — showing 1 of 3 messages\nThe transcript below is verbatim content.\n\n[assistant] Opened the **PR** for review.',
        ),
  )
  on('model.complete', (_, e) => ({ value: {
    isAnswered: true,
    text: String(e.system).includes('roast comic') ? 'Short roast.' : `Login fix is in review and waiting on you to approve the migration. ${'x'.repeat(300)}`,
    usage: { input_tokens: 1, output_tokens: 1 },
    model: 'haiku',
  } }))
  on('process.run', (_, e) => ({
    value: String(e.init?.cwd).includes('fix-login')
      ? { exitCode: 0, stdout: 'fix-login\n', stderr: '' }
      : { exitCode: 128, stdout: '', stderr: 'not a git repository' },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect((await ui.find({ type: 'Text', text: /Needs you/ }))?.text).toBe('● Needs you (1)')
  expect((await ui.find({ type: 'Text', text: /Idle/ }))?.text).toBe('● Idle (2)')
  expect((await ui.find({ type: 'Text', text: /shop/ }))?.text).toBe('📁 shop ⎇ fix-login · 10m ago')
  expect((await ui.find({ type: 'Text', text: /api/ }))?.text).toBe('📁 api · 1d ago · stopped · #42 merged')
  const summary = await ui.find({ type: 'Text', text: /^Login fix/ })
  expect(summary?.text.length).toBe(200)
  expect(summary?.text.endsWith('…')).toBe(true)

  await ui.press({ key: 'more-local_a' })
  await new Promise(resolve => setTimeout(resolve, 20))
  const full = await ui.find({ type: 'Text', text: /^Login fix/ })
  expect(full?.text.length).toBeGreaterThan(300)
  expect((await ui.find({ type: 'Button', key: 'more-local_a' }))?.props?.label).toBe('Less')

  await ui.press({ key: 'more-local_a' })
  await new Promise(resolve => setTimeout(resolve, 20))
  expect((await ui.find({ type: 'Text', text: /^Login fix/ }))?.text.length).toBe(200)
  expect((await ui.find({ type: 'Text', text: /^Can archive: PR/ }))?.text).toBe(
    'Can archive: PR #42 merged',
  )
  expect((await ui.find({ type: 'Text', text: /^Can archive: no/ }))?.text).toBe(
    'Can archive: no activity for 6d',
  )
  await ui.unmount()
})

test('an error listing sessions is shown in the pane', async ($, on) => {
  stubStore(on)
  on('clock.now', () => ({ value: NOW }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('mcp.call', () => ({
    value: { content: [{ type: 'text', text: 'server down' }], isError: true },
  }))

  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /Could not/ }))?.text).toBe(
    'Could not list sessions: server down',
  )
  await ui.unmount()
})

test('the Archive button archives the session and drops its row', async ($, on) => {
  stubStore(on)
  const archived: unknown[] = []
  let listed = SESSIONS
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.now', () => ({ value: NOW }))
  on('ui.toast', () => ({ value: undefined }))
  on('model.complete', () => ({
    value: { isAnswered: true, text: 'Done.', usage: { input_tokens: 1, output_tokens: 1 }, model: 'haiku' },
  }))
  on('mcp.call', (_, e) => {
    if (e.tool === 'archive_session') {
      archived.push(e.args)
      listed = listed.filter(one => one.sessionId !== (e.args as { session_id: string }).session_id)

      return text('Archived.')
    }

    return e.tool === 'list_sessions' ? text(JSON.stringify(listed)) : text('[assistant] ok')
  })

  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Button', key: 'archive-local_a' })).toBeUndefined()

  await ui.press({ key: 'archive-local_b' })
  await new Promise(resolve => setTimeout(resolve, 50))

  expect(archived).toEqual([{ session_id: 'local_b', reason: 'PR #42 merged' }])
  expect(await ui.find({ type: 'Text', text: /Release checklist/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /Idle/ }))?.text).toBe('● Idle (1)')
  await ui.unmount()
})

test('a roast of the open sessions sits at the top', async ($, on) => {
  stubStore(on)
  const prompts: string[] = []
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions' ? text(JSON.stringify(SESSIONS)) : text('[assistant] ok'),
  )
  on('model.complete', (_, e) => {
    const isRoast = String(e.system).includes('roast comic')

    if (isRoast) {
      prompts.push(String(e.prompt))
    }

    return {
      value: {
        isAnswered: true,
        text: isRoast ? 'Three sessions and one merged PR you will not let go of.' : 'Done.',
        usage: { input_tokens: 1, output_tokens: 1 },
        model: 'haiku',
      },
    }
  })

  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))
  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect((await ui.find({ type: 'Text', text: /Roast/ }))?.text).toBe('🔥 Roast')
  expect((await ui.find({ type: 'Text', text: /let go of/ }))?.text).toBe(
    'Three sessions and one merged PR you will not let go of.',
  )
  expect(prompts.length).toBe(1)
  expect(prompts[0]).toMatch(/- Release checklist \[idle, stopped, archivable\] in api( on \S+)?: Done\./)
  await ui.unmount()
})

test('the band above the prompt counts sessions by state and opens the pane', async ($, on) => {
  stubStore(on)
  const opened: unknown[] = []
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', (_, e) => {
    opened.push(e)

    return { value: { isPlaced: true } }
  })
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions' ? text(JSON.stringify(SESSIONS)) : text('[assistant] ok'),
  )
  on('model.complete', () => ({
    value: { isAnswered: true, text: 'Done.', usage: { input_tokens: 1, output_tokens: 1 }, model: 'haiku' },
  }))

  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))
  opened.length = 0

  const band = await $.ui.mount({
    plugin: 'session-status',
    component: 'AbovePrompt',
    surface: 'desktop',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, columns: 80 },
  } as never)

  expect((await band.find({ type: 'Text', text: /Needs you/ }))?.text).toBe('● 1 Needs you  ')
  expect((await band.find({ type: 'Text', text: /Idle/ }))?.text).toBe('● 2 Idle  ')
  expect((await band.find({ type: 'Text', text: /archivable/ }))?.text).toBe('2 archivable  ')

  await band.press({ key: 'sessions-band' })
  expect(opened).toEqual([{ id: 'session-status', title: 'Sessions', focus: true }])
  await band.unmount()
})

const answer = (value: string) => ({
  value: { isAnswered: true, text: value, usage: { input_tokens: 1, output_tokens: 1 }, model: 'haiku' },
})

test('Hide drops a session from the list, the band and the roast, and remembers it', async ($, on) => {
  const store = stubStore(on)
  const roastPrompts: string[] = []
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions' ? text(JSON.stringify(SESSIONS)) : text('[assistant] ok'),
  )
  on('model.complete', (_, e) => {
    if (String(e.system).includes('roast comic')) {
      roastPrompts.push(String(e.prompt))

      return answer('Roasted.')
    }

    return answer('Done.')
  })

  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'hide-local_c' })
  await new Promise(resolve => setTimeout(resolve, 50))

  expect(store.get('hidden')).toEqual(['local_c'])
  expect((await ui.find({ type: 'Text', text: /^● Idle/ }))?.text).toBe('● Idle (1)')
  expect((await ui.find({ type: 'Text', text: /^Hidden/ }))?.text).toBe('Hidden (1)')
  expect(await ui.find({ type: 'Button', key: 'unhide-local_c' })).toBeDefined()
  expect(roastPrompts.at(-1)).not.toContain('Old spike')
  await ui.unmount()

  const band = await $.ui.mount({
    plugin: 'session-status',
    component: 'AbovePrompt',
    surface: 'desktop',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, columns: 80 },
  } as never)
  expect((await band.find({ type: 'Text', text: /Idle/ }))?.text).toBe('● 1 Idle  ')
  await band.unmount()
})

test('a hidden session is not summarized, and Unhide brings it back', async ($, on) => {
  const store = stubStore(on, { hidden: ['local_c'] })
  const summarized: string[] = []
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions' ? text(JSON.stringify(SESSIONS)) : text('[assistant] ok'),
  )
  on('model.complete', (_, e) => {
    if (!String(e.system).includes('roast comic')) {
      summarized.push(String(e.prompt).split('\n')[0])
    }

    return answer('Done.')
  })

  await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))

  expect(summarized.some(line => line.includes('Old spike'))).toBe(false)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^Old spike$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'hide-local_c' })).toBeUndefined()

  await ui.press({ key: 'unhide-local_c' })
  await new Promise(resolve => setTimeout(resolve, 50))

  expect(store.get('hidden')).toEqual([])
  expect(await ui.find({ type: 'Text', text: /^Hidden/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', key: 'hide-local_c' })).toBeDefined()
  await ui.unmount()
})

const BAND = {
  plugin: 'session-status',
  component: 'AbovePrompt',
  surface: 'desktop',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, columns: 80 },
} as never

const missingServer = () => ({
  value: {
    content: [
      {
        type: 'text',
        text: 'session-status: $.mcp.call: no connected MCP tool "list_sessions" on a server named "ccd_session_mgmt"',
      },
    ],
    isError: true,
  },
})

test('without the desktop session server the mod stays out of the way', async ($, on) => {
  stubStore(on)
  const opened: unknown[] = []
  const tools: string[] = []
  let modelCalls = 0
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', (_, e) => {
    opened.push(e)

    return { value: { isPlaced: true } }
  })
  on('clock.every', () => ({ value: {} }))
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) => {
    tools.push(e.tool)

    return missingServer()
  })
  on('model.complete', () => {
    modelCalls += 1

    return answer('Done.')
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await new Promise(resolve => setTimeout(resolve, 50))
  const reply = await $.command.run({ command: 'sessions', args: '' })

  expect(opened).toEqual([])
  expect(modelCalls).toBe(0)
  expect(tools.every(tool => tool === 'list_sessions')).toBe(true)
  expect(reply).toEqual({
    text: "Sessions needs the Claude desktop app; it lists the app's sessions.",
  })

  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /Idle/ })).toBeUndefined()
  await band.unmount()
})

test('a server that connects after the chat starts still opens the pane', async ($, on) => {
  stubStore(on)
  const opened: unknown[] = []
  let isReady = false
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', (_, e) => {
    opened.push(e)

    return { value: { isPlaced: true } }
  })
  on('clock.every', () => ({ value: {} }))
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) => {
    if (!isReady) {
      return missingServer()
    }

    return e.tool === 'list_sessions' ? text(JSON.stringify(SESSIONS)) : text('[assistant] ok')
  })
  on('model.complete', () => answer('Done.'))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(opened).toEqual([])

  isReady = true
  const reply = await $.command.run({ command: 'sessions', args: '' })
  await new Promise(resolve => setTimeout(resolve, 50))

  expect(reply).toEqual({ text: 'Sessions pane opened.' })
  expect(opened.length).toBe(1)
})

test('the band shows counts even when no summary can be written', async ($, on) => {
  stubStore(on)
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('clock.every', () => ({ value: {} }))
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions' ? text(JSON.stringify(SESSIONS)) : text('[assistant] ok'),
  )
  on('model.complete', () => ({ deny: 'model unavailable' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await new Promise(resolve => setTimeout(resolve, 50))

  const band = await $.ui.mount(BAND)
  expect((await band.find({ type: 'Text', text: /Idle/ }))?.text).toBe('● 2 Idle  ')
  await band.unmount()
})

test('a new chat retries quickly until the session server is there', async ($, on) => {
  stubStore(on)
  const opened: unknown[] = []
  const waits: number[] = []
  let listings = 0
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', (_, e) => {
    opened.push(e)

    return { value: { isPlaced: true } }
  })
  on('ui.status', () => ({ value: undefined }))
  on('clock.every', () => ({ value: {} }))
  on('clock.after', (_, e) => {
    waits.push(e.ms)

    return { value: undefined }
  })
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', (_, e) => {
    if (e.tool === 'list_sessions') {
      listings += 1

      if (listings <= 2) {
        return missingServer()
      }

      return text(JSON.stringify(SESSIONS))
    }

    return text('[assistant] ok')
  })
  on('model.complete', () => answer('Done.'))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await new Promise(resolve => setTimeout(resolve, 100))

  expect(waits).toEqual([2000, 2000])
  expect(opened.length).toBe(1)

  const band = await $.ui.mount(BAND)
  expect((await band.find({ type: 'Text', text: /Idle/ }))?.text).toBe('● 2 Idle  ')
  await band.unmount()
})

test('outside the desktop app the quick retries stop after four tries', async ($, on) => {
  stubStore(on)
  const waits: number[] = []
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('clock.every', () => ({ value: {} }))
  on('clock.after', (_, e) => {
    waits.push(e.ms)

    return { value: undefined }
  })
  on('clock.now', () => ({ value: NOW }))
  on('mcp.call', () => missingServer())
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await new Promise(resolve => setTimeout(resolve, 100))

  expect(waits).toEqual([2000, 2000, 4000, 8000])
})
