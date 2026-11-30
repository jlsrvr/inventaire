import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { db, getMeta, setMeta, saveItem, adjustQuantity, type LocalItem } from './db'
import { normalise } from './lib/normalise'
import { formatRelativeMoment } from './lib/formatDate'
import { LAST_SYNCED_AT } from './lib/sync'
import { syncStatusOf } from './lib/syncStatus'
import { strings, categoryLabels } from './strings'
import { CATEGORIES, DEFAULT_CATEGORY, type CategorySlug } from './lib/categories'
import { Enrol } from './components/Enrol'
import { SyncButton } from './components/SyncButton'
import { SyncSheet } from './components/SyncSheet'
import { HelpSheet } from './components/HelpSheet'
import { InstallSheet } from './components/InstallSheet'
import { ItemForm, type ItemFormValues } from './components/ItemForm'
import { Card } from './components/ui/Card'
import { Chip } from './components/ui/Chip'
import { ItemRow } from './components/ui/ItemRow'
import { OfflineBanner } from './components/ui/OfflineBanner'
import { HeaderTitle, PinkHeader } from './components/ui/PinkHeader'
import { PrimaryButton } from './components/ui/PrimaryButton'
import { PlusIcon, SearchIcon } from './components/ui/icons'
import { useOnline } from './hooks/useOnline'
import { useSync } from './hooks/useSync'
import { useInstall } from './hooks/useInstall'
import { INSTALL_PROMPT_SHOWN, promptInstall } from './lib/install'

type Filter = 'all' | 'empty' | CategorySlug

const EMPTY_ITEMS: LocalItem[] = []

/** Items whose category isn't a known slug are shown with « Autres ». */
function groupOf(item: LocalItem): CategorySlug {
  return (CATEGORIES as readonly string[]).includes(item.category)
    ? (item.category as CategorySlug)
    : DEFAULT_CATEGORY
}

function App() {
  // `undefined` while IndexedDB is still loading — distinct from "not enrolled",
  // so an enrolled user never sees the enrolment form flash on launch.
  const me = useLiveQuery(async () => ({
    firstName: (await getMeta<string>('firstName')) ?? null,
  }))
  const firstName = me?.firstName ?? null
  const enrolled = firstName !== null

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<LocalItem | 'new' | null>(null)
  const [reenrolling, setReenrolling] = useState(false)
  const [sheet, setSheet] = useState<'sync' | 'help' | 'install' | null>(null)

  const online = useOnline()
  const { syncing, error: syncError, requestSync, syncNow } = useSync(enrolled)

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  const install = useInstall()
  // Wrapped so "still loading" (undefined) differs from "never shown" (false).
  const installPrompt = useLiveQuery(async () => ({
    shown: (await getMeta<boolean>(INSTALL_PROMPT_SHOWN)) === true,
  }))
  // Pop the install sheet once, the first time an enrolled user opens the app in
  // a browser. Flagged on opening, so it never pops twice, even if killed.
  const shouldPopInstall =
    enrolled && !install.installed && installPrompt !== undefined && !installPrompt.shown
  useEffect(() => {
    if (!shouldPopInstall) return
    void setMeta(INSTALL_PROMPT_SHOWN, true).then(() => setSheet((current) => current ?? 'install'))
  }, [shouldPopInstall])

  const items = useLiveQuery(() => db.items.toArray(), [], EMPTY_ITEMS) ?? EMPTY_ITEMS
  // Unsent rows, newest change first: the badge, the banner and the Sync list.
  const pending =
    useLiveQuery(
      async () =>
        (await db.items.where('dirty').equals(1).toArray()).sort((a, b) =>
          b.updated_at.localeCompare(a.updated_at),
        ),
      [],
      EMPTY_ITEMS,
    ) ?? EMPTY_ITEMS
  const pendingCount = pending.length
  const lastSyncedAt = useLiveQuery(() => getMeta<string>(LAST_SYNCED_AT))

  const emptyCount = useMemo(() => items.filter((item) => item.quantity === 0).length, [items])

  const searchText = search.trim()
  const groups = useMemo(() => {
    const term = normalise(search.trim())
    const visible = items
      .filter((item) => item.search_name.includes(term))
      .filter((item) =>
        filter === 'all' ? true : filter === 'empty' ? item.quantity === 0 : groupOf(item) === filter,
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    return CATEGORIES.map((slug) => ({
      slug,
      items: visible.filter((item) => groupOf(item) === slug),
    })).filter((group) => group.items.length > 0)
  }, [items, search, filter])

  // Search first, add second: the add button only appears once a search finds no
  // item with exactly that name (ignoring the category filter), or when the
  // inventory is still empty. Keeps duplicates down without blocking them.
  const exactMatch = useMemo(() => {
    const term = normalise(searchText)
    return term !== '' && items.some((item) => item.search_name === term)
  }, [items, searchText])
  const showAdd = searchText ? !exactMatch : items.length === 0

  if (me === undefined) return null
  if (!enrolled) {
    return <Enrol onEnrolled={() => {}} />
  }

  async function handleAdjust(id: string, delta: number) {
    await adjustQuantity(id, delta, firstName!)
    requestSync()
  }

  async function handleSave(values: ItemFormValues) {
    await saveItem(
      {
        id: editing !== 'new' ? editing?.id : undefined,
        name: values.name,
        category: values.category,
        quantity: values.quantity,
        unit: values.unit,
      },
      firstName!,
      editing !== 'new' && editing ? editing : undefined,
    )
    setEditing(null)
    requestSync()
  }

  const chips: { key: Filter; label: string }[] = [
    { key: 'all', label: strings.showAll },
    { key: 'empty', label: strings.showEmpty(emptyCount) },
    ...CATEGORIES.map((slug) => ({ key: slug, label: categoryLabels[slug] })),
  ]

  const emptyMessage = search.trim()
    ? strings.noResults
    : filter === 'empty'
      ? strings.shoppingListEmpty
      : filter === 'all'
        ? strings.emptyList
        : strings.categoryEmpty

  const status = syncStatusOf({ online, syncing, error: syncError, pendingCount })

  const showNotices = !online || syncError === 'unauthorized' || needRefresh

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col">
      <PinkHeader>
        <HeaderTitle
          title={strings.appName}
          subtitle={
            <>
              <span className="text-sm font-medium text-on-primary-muted">
                {lastSyncedAt
                  ? strings.lastSynced(formatRelativeMoment(lastSyncedAt))
                  : strings.neverSynced}
              </span>
              <span role="status" className="text-sm font-medium text-on-primary-muted empty:hidden">
                {online && syncing ? strings.syncing : online && syncError === 'failed' ? strings.syncError : ''}
              </span>
            </>
          }
        />
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            aria-label={strings.helpTitle}
            className="flex size-12 items-center justify-center rounded-control bg-primary-dark text-[22px] font-extrabold text-on-primary"
            onClick={() => setSheet('help')}
          >
            ?
          </button>
          <SyncButton status={status} pendingCount={pendingCount} onClick={() => setSheet('sync')} />
        </div>
      </PinkHeader>

      {showNotices && (
        <div className="relative mx-5 -mt-[22px] flex flex-col gap-2">
          {!online && <OfflineBanner pendingCount={pendingCount} />}
          {syncError === 'unauthorized' && (
            <Card className="flex-row items-center justify-between gap-3 px-3.5 py-3">
              <span className="text-[15px] font-semibold text-primary-dark">{strings.syncUnauthorized}</span>
              <button
                className="h-11 shrink-0 rounded-control bg-primary px-4 font-bold text-on-primary"
                onClick={() => setReenrolling(true)}
              >
                {strings.reenrolAction}
              </button>
            </Card>
          )}
          {needRefresh && (
            <Card className="flex-row items-center justify-between gap-3 px-3.5 py-3">
              <span className="text-[15px] font-semibold">{strings.updateAvailable}</span>
              <button
                className="h-11 shrink-0 rounded-control bg-primary px-4 font-bold text-on-primary"
                onClick={() => updateServiceWorker(true)}
              >
                {strings.reload}
              </button>
            </Card>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 pt-4 pb-2">
        <label className="mx-5 flex h-[52px] items-center gap-2.5 rounded-control bg-surface px-3.5 inset-ring inset-ring-outline focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary">
          <SearchIcon size={20} className="shrink-0" />
          <span className="sr-only">{strings.searchLabel}</span>
          <input
            type="search"
            className="min-w-0 flex-1 bg-transparent text-base font-medium text-text outline-none"
            placeholder={strings.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div role="group" aria-label={strings.filterLabel} className="flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {chips.map((chip) => (
            <Chip key={chip.key} pressed={filter === chip.key} onClick={() => setFilter(chip.key)}>
              {chip.label}
            </Chip>
          ))}
        </div>
      </div>

      <main className="flex flex-1 flex-col gap-4 px-5 pt-1 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {groups.length === 0 ? (
          <p className="mt-8 text-center text-text-muted">{emptyMessage}</p>
        ) : (
          groups.map((group) => (
            <section key={group.slug} className="flex flex-col gap-2" aria-labelledby={`group-${group.slug}`}>
              <h2 id={`group-${group.slug}`} className="m-0 text-[17px] font-extrabold">
                {categoryLabels[group.slug]}{' '}
                <span className="font-medium text-text-muted">· {group.items.length}</span>
              </h2>
              <Card>
                <ul className="m-0 list-none p-0">
                  {group.items.map((item) => (
                    <ItemRow key={item.id} item={item} onAdjust={handleAdjust} onEdit={setEditing} />
                  ))}
                </ul>
              </Card>
            </section>
          ))
        )}
        {showAdd && (
          <PrimaryButton onClick={() => setEditing('new')}>
            <PlusIcon size={22} />
            {searchText ? strings.addNamed(searchText) : strings.addItem}
          </PrimaryButton>
        )}
      </main>

      {editing && (
        <ItemForm
          initial={editing === 'new' ? undefined : editing}
          initialName={editing === 'new' ? searchText : undefined}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}

      {sheet === 'sync' && (
        <SyncSheet
          status={status}
          pending={pending}
          lastSyncedAt={lastSyncedAt}
          onRetry={syncNow}
          onReenrol={() => {
            setSheet(null)
            setReenrolling(true)
          }}
          onHelp={() => setSheet('help')}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'help' && (
        <HelpSheet
          onClose={() => setSheet(null)}
          onInstall={install.installed ? undefined : () => setSheet('install')}
        />
      )}

      {sheet === 'install' && (
        <InstallSheet
          mode={install.mode}
          onClose={() => setSheet(null)}
          onInstall={async () => {
            if ((await promptInstall()) === 'accepted') setSheet(null)
          }}
        />
      )}

      {reenrolling && (
        <Enrol
          reenrol
          initialFirstName={firstName!}
          onClose={() => setReenrolling(false)}
          onEnrolled={() => {
            setReenrolling(false)
            syncNow()
          }}
        />
      )}
    </div>
  )
}

export default App
