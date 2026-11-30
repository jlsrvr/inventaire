import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta, saveItem } from './db'
import { strings } from './strings'

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false], updateServiceWorker: vi.fn() }),
}))

const syncMock = vi.fn()
vi.mock('./lib/sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/sync')>()),
  sync: (...args: unknown[]) => syncMock(...args),
}))

import App from './App'
import { Unauthorized } from './lib/sync'
import { INSTALL_PROMPT_SHOWN } from './lib/install'

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
  window.dispatchEvent(new Event(value ? 'online' : 'offline'))
}

beforeEach(async () => {
  await db.items.clear()
  await db.meta.clear()
  syncMock.mockReset().mockResolvedValue(undefined)
  setOnline(true)
})

afterEach(() => {
  vi.useRealTimers()
  setStandalone(false)
})

/** By default the one-time install sheet counts as already shown, so it stays out of the way. */
async function enrolAs(name: string, { installPromptShown = true } = {}) {
  await setMeta('token', 't')
  await setMeta('firstName', name)
  if (installPromptShown) await setMeta(INSTALL_PROMPT_SHOWN, true)
}

function setStandalone(value: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: value && query === '(display-mode: standalone)',
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

describe('App', () => {
  it('never flashes the enrolment form for an enrolled user', async () => {
    await enrolAs('John')
    await saveItem({ name: 'Café', quantity: 3 }, 'John')

    render(<App />)
    expect(screen.queryByRole('button', { name: strings.enrolSubmit })).not.toBeInTheDocument()
    expect(await screen.findByText('Café')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: strings.enrolSubmit })).not.toBeInTheDocument()
  })

  it('shows enrolment when not enrolled', async () => {
    render(<App />)
    expect(await screen.findByRole('button', { name: strings.enrolSubmit })).toBeInTheDocument()
  })

  it('shows the offline banner with the unsent count only while offline', async () => {
    await enrolAs('John')
    await saveItem({ name: 'Café', quantity: 3 }, 'John')
    render(<App />)
    await screen.findByText('Café')
    expect(screen.queryByText(strings.offlineTitle)).not.toBeInTheDocument()

    act(() => setOnline(false))
    expect(await screen.findByText(strings.offlineTitle)).toBeInTheDocument()
    expect(screen.getByText(strings.offlinePending(1))).toBeInTheDocument()

    act(() => setOnline(true))
    await waitFor(() => expect(screen.queryByText(strings.offlineTitle)).not.toBeInTheDocument())
  })

  it('counts unsent changes on the sync button and lists them in the sheet', async () => {
    syncMock.mockReturnValue(new Promise(() => {})) // keep them unsent
    await enrolAs('John')
    await saveItem({ name: 'Café', quantity: 3 }, 'John')
    act(() => setOnline(false))
    render(<App />)

    const button = await screen.findByRole('button', {
      name: strings.syncButton(strings.syncState.offline, 1),
    })
    act(() => button.click())
    const sheet = await screen.findByRole('dialog', { name: strings.syncTitle })
    expect(sheet).toHaveTextContent(strings.syncOfflineTitle)
    expect(sheet).toHaveTextContent(strings.changeNew)
  })

  it('opens the help from the header and from the sync sheet', async () => {
    await enrolAs('John')
    render(<App />)
    const help = await screen.findByRole('button', { name: strings.helpTitle })
    act(() => help.click())
    expect(await screen.findByRole('dialog', { name: strings.helpTitle })).toHaveTextContent(
      strings.helpWarning,
    )
    act(() => screen.getByRole('button', { name: strings.close }).click())

    act(() => screen.getByRole('button', { name: /^Synchronisation/ }).click())
    act(() => screen.getByRole('button', { name: strings.helpLink }).click())
    expect(await screen.findByRole('dialog', { name: strings.helpTitle })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: strings.syncTitle })).not.toBeInTheDocument()
  })

  it('groups articles by category in fixed order and filters the empty ones', async () => {
    await enrolAs('John')
    await saveItem({ name: 'Eau', category: 'boissons', quantity: 0 }, 'John')
    await saveItem({ name: 'Riz', category: 'alimentation', quantity: 2 }, 'John')
    await saveItem({ name: 'Café', category: 'alimentation', quantity: 0 }, 'John')
    render(<App />)

    const headings = await screen.findAllByRole('heading', { level: 2 })
    expect(headings.map((h) => h.textContent)).toEqual(['Alimentation · 2', 'Boissons · 1'])

    act(() => screen.getByRole('button', { name: strings.showEmpty(2) }).click())
    await waitFor(() => expect(screen.queryByText('Riz')).not.toBeInTheDocument())
    expect(screen.getByText('Café')).toBeInTheDocument()
    expect(screen.getByText('Eau')).toBeInTheDocument()
  })

  it('shows sync failures', async () => {
    syncMock.mockRejectedValue(new Error('boom'))
    await enrolAs('John')
    render(<App />)
    expect(await screen.findByText(strings.syncError)).toBeInTheDocument()
  })

  it('offers to re-enter the passphrase when the token is refused, without locking the app', async () => {
    syncMock.mockRejectedValue(new Unauthorized())
    await enrolAs('John')
    await saveItem({ name: 'Café', quantity: 3 }, 'John')
    render(<App />)

    expect(await screen.findByText(strings.syncUnauthorized)).toBeInTheDocument()
    expect(screen.getByText('Café')).toBeInTheDocument()
    act(() => screen.getByRole('button', { name: strings.reenrolAction }).click())
    expect(await screen.findByRole('dialog', { name: strings.reenrolTitle })).toBeInTheDocument()
  })

  it('pushes a local edit shortly after it is made', async () => {
    await enrolAs('John')
    await saveItem({ name: 'Café', quantity: 3 }, 'John')
    render(<App />)
    await screen.findByText('Café')
    await waitFor(() => expect(syncMock).toHaveBeenCalledTimes(1))

    act(() => screen.getByRole('button', { name: strings.plusOne('Café') }).click())
    await waitFor(() => expect(syncMock).toHaveBeenCalledTimes(2), { timeout: 3000 })
  })

  it('pops the install sheet once, then keeps it in the help', async () => {
    await enrolAs('John', { installPromptShown: false })
    const { unmount } = render(<App />)
    expect(await screen.findByRole('dialog', { name: strings.installTitle })).toBeInTheDocument()
    act(() => screen.getByRole('button', { name: strings.installLater }).click())
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: strings.installTitle })).not.toBeInTheDocument(),
    )
    unmount()

    render(<App />)
    const help = await screen.findByRole('button', { name: strings.helpTitle })
    expect(screen.queryByRole('dialog', { name: strings.installTitle })).not.toBeInTheDocument()
    act(() => help.click())
    act(() => screen.getByRole('button', { name: strings.installTitle }).click())
    expect(await screen.findByRole('dialog', { name: strings.installTitle })).toBeInTheDocument()
  })

  it('never offers installing inside the installed app', async () => {
    setStandalone(true)
    await enrolAs('John', { installPromptShown: false })
    render(<App />)
    const help = await screen.findByRole('button', { name: strings.helpTitle })
    act(() => help.click())
    await screen.findByRole('dialog', { name: strings.helpTitle })
    expect(screen.queryByRole('button', { name: strings.installTitle })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: strings.installTitle })).not.toBeInTheDocument()
  })

  describe('add button', () => {
    function search(text: string) {
      fireEvent.change(screen.getByRole('searchbox', { name: strings.searchLabel }), {
        target: { value: text },
      })
    }

    it('is hidden while the search is empty', async () => {
      await enrolAs('John')
      await saveItem({ name: 'Café', quantity: 3 }, 'John')

      render(<App />)
      await screen.findByText('Café')
      expect(screen.queryByRole('button', { name: /Ajouter/ })).not.toBeInTheDocument()
    })

    it('shows when the inventory is empty, so the first item can be added', async () => {
      await enrolAs('John')

      render(<App />)
      expect(await screen.findByRole('button', { name: strings.addItem })).toBeInTheDocument()
    })

    it('offers to add the searched name when nothing matches, prefilled in the form', async () => {
      await enrolAs('John')
      await saveItem({ name: 'Café', quantity: 3 }, 'John')

      render(<App />)
      await screen.findByText('Café')
      search('  Lait de coco ')
      expect(screen.getByText(strings.noResults)).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: strings.addNamed('Lait de coco') }))
      await screen.findByRole('dialog', { name: strings.formAddTitle })
      expect(screen.getByRole('textbox', { name: strings.name })).toHaveValue('Lait de coco')
    })

    it('still offers to add when results only partly match the search', async () => {
      await enrolAs('John')
      await saveItem({ name: 'Café soluble', quantity: 1 }, 'John')

      render(<App />)
      await screen.findByText('Café soluble')
      search('Café')
      expect(screen.getByText('Café soluble')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: strings.addNamed('Café') })).toBeInTheDocument()
    })

    it('is hidden when an item already has that exact name, ignoring accents, case and the category filter', async () => {
      await enrolAs('John')
      await saveItem({ name: 'Café', category: 'alimentation', quantity: 3 }, 'John')

      render(<App />)
      await screen.findByText('Café')
      fireEvent.click(screen.getByRole('button', { name: 'Boissons' }))
      search('CAFE')
      expect(screen.queryByRole('button', { name: /Ajouter/ })).not.toBeInTheDocument()
    })
  })
})
