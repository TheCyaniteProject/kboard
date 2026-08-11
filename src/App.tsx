import { useEffect, useMemo, useRef, useState } from 'react'
import { createWorkspace, id } from './data'
import type { Board, Card, List, Workspace } from './types'

const palette = ['#3157a4', '#176b61', '#7a416e', '#8a542e', '#455b73']

async function loadData() {
  if (window.kboard) return window.kboard.loadWorkspace()
  const stored = localStorage.getItem('kboard-workspace')
  return stored ? JSON.parse(stored) as Workspace : null
}

async function saveData(workspace: Workspace) {
  if (window.kboard) return window.kboard.saveWorkspace(workspace)
  localStorage.setItem('kboard-workspace', JSON.stringify(workspace))
  return { savedAt: new Date().toISOString() }
}

function isWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<Workspace>
  if (candidate.schemaVersion !== 1 || typeof candidate.activeBoardId !== 'string' || !Array.isArray(candidate.boards) || !Array.isArray(candidate.labels)) return false
  return candidate.boards.every(board => board && typeof board.id === 'string' && typeof board.title === 'string' && typeof board.color === 'string' && Array.isArray(board.lists)
    && board.lists.every(list => list && typeof list.id === 'string' && typeof list.title === 'string' && Array.isArray(list.cards)
      && list.cards.every(card => card && typeof card.id === 'string' && typeof card.title === 'string' && typeof card.description === 'string' && Array.isArray(card.labels) && Array.isArray(card.checklist))))
    && candidate.labels.every(label => label && typeof label.id === 'string' && typeof label.name === 'string' && typeof label.color === 'string')
}

export default function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [selectedCard, setSelectedCard] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [addingList, setAddingList] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [saveState, setSaveState] = useState('Saved locally')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const loaded = useRef(false)

  useEffect(() => {
    void loadData().then(data => {
      setWorkspace(data ?? createWorkspace())
      loaded.current = true
    }).catch(() => {
      setWorkspace(createWorkspace())
      loaded.current = true
      setSaveState('Could not load data')
    })
  }, [])

  useEffect(() => {
    if (!workspace || !loaded.current) return
    setSaveState('Saving…')
    const timer = window.setTimeout(() => {
      void saveData(workspace)
        .then(() => setSaveState('Saved locally'))
        .catch(() => setSaveState('Save failed'))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [workspace])

  useEffect(() => {
    if (!window.kboard) return
    const removeImportListener = window.kboard.onImportRequested(() => {
      void window.kboard!.importWorkspace().then(value => {
        if (value === null) return
        if (!isWorkspace(value)) throw new Error('This is not a valid KBoard workspace file.')
        if (!confirm('Import this workspace? Your current workspace will be replaced.')) return
        const imported = structuredClone(value)
        if (imported.boards.length > 0 && !imported.boards.some(board => board.id === imported.activeBoardId)) imported.activeBoardId = imported.boards[0].id
        imported.updatedAt = new Date().toISOString()
        setSelectedCard(null)
        setSettingsOpen(false)
        setWorkspace(imported)
      }).catch(error => alert(`Could not import workspace.\n\n${error instanceof Error ? error.message : 'The file could not be read.'}`))
    })
    const removeExportListener = window.kboard.onExportRequested(() => {
      if (!workspace) return
      void window.kboard!.exportWorkspace(workspace)
        .catch(error => alert(`Could not export workspace.\n\n${error instanceof Error ? error.message : 'The file could not be saved.'}`))
    })
    return () => { removeImportListener(); removeExportListener() }
  }, [workspace])

  const board = workspace?.boards.find(item => item.id === workspace.activeBoardId) ?? workspace?.boards[0]
  const card = board?.lists.flatMap(list => list.cards).find(item => item.id === selectedCard)

  function update(mutator: (draft: Workspace) => void) {
    setWorkspace(current => {
      if (!current) return current
      const next = structuredClone(current)
      mutator(next)
      next.updatedAt = new Date().toISOString()
      return next
    })
  }

  function updateBoard(boardId: string, mutator: (board: Board) => void) {
    update(draft => {
      const target = draft.boards.find(item => item.id === boardId)
      if (target) mutator(target)
    })
  }

  function addBoard() {
    const boardId = id()
    update(draft => {
      draft.boards.push({ id: boardId, title: 'Untitled board', color: palette[draft.boards.length % palette.length], lists: [] })
      draft.activeBoardId = boardId
    })
  }

  function chooseBackgroundImage(file: File | undefined) {
    if (!file || !board) return
    if (!file.type.startsWith('image/')) {
      alert('Please choose an image file.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      alert('Please choose an image smaller than 10 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => updateBoard(board.id, item => { item.backgroundImage = String(reader.result) })
    reader.onerror = () => alert('KBoard could not read that image.')
    reader.readAsDataURL(file)
  }

  function removeBoard(boardId: string) {
    if (!workspace || !confirm('Delete this board permanently?')) return
    update(draft => {
      draft.boards = draft.boards.filter(item => item.id !== boardId)
      if (draft.activeBoardId === boardId) draft.activeBoardId = draft.boards[0]?.id ?? ''
    })
    setSelectedCard(null)
  }

  function addList(title: string) {
    if (!board || !title.trim()) return
    updateBoard(board.id, item => item.lists.push({ id: id(), title: title.trim(), cards: [] }))
    setAddingList(false)
  }

  function addCard(listId: string, title: string) {
    if (!board || !title.trim()) return
    updateBoard(board.id, item => {
      item.lists.find(list => list.id === listId)?.cards.push({
        id: id(), title: title.trim(), description: '', labels: [], dueDate: null,
        completed: false, checklist: [], createdAt: new Date().toISOString(),
      })
    })
  }

  function moveCard(cardId: string, destinationListId: string, destinationIndex?: number) {
    if (!board) return
    updateBoard(board.id, item => {
      let moving: Card | undefined
      for (const list of item.lists) {
        const index = list.cards.findIndex(card => card.id === cardId)
        if (index >= 0) moving = list.cards.splice(index, 1)[0]
      }
      const destination = item.lists.find(list => list.id === destinationListId)
      if (moving && destination) destination.cards.splice(destinationIndex ?? destination.cards.length, 0, moving)
    })
  }

  function deleteCard(cardId: string) {
    if (!board || !confirm('Delete this card?')) return
    updateBoard(board.id, item => item.lists.forEach(list => { list.cards = list.cards.filter(card => card.id !== cardId) }))
    setSelectedCard(null)
  }

  if (!workspace) return <main className="loading">Opening your local workspace…</main>

  if (!board) return <div className="app empty-app">
    <header className="topbar">
      <button className="icon-button" aria-label="Toggle boards" onClick={() => setSidebarOpen(value => !value)}>☰</button>
      <div className="brand"><span className="brand-mark">K</span><strong>KBoard</strong></div>
      <span className="empty-topbar-spacer" />
      <span className={`save-state ${saveState.includes('failed') ? 'error' : ''}`}>{saveState}</span>
    </header>
    <div className="workspace">
      {sidebarOpen && <aside className="sidebar">
        <div className="sidebar-heading"><span>Boards</span><button onClick={addBoard} aria-label="Add board">＋</button></div>
      </aside>}
      <main className="empty-board-area">
        <div className="empty-board-card"><h1>No boards yet</h1><p>Create a board to start organizing your cards and lists.</p><button className="primary new-board-button" onClick={addBoard}>＋ New Board</button></div>
      </main>
    </div>
  </div>

  return (
    <div className={`app ${board.backgroundImage ? 'has-background-image' : ''}`} style={{ '--board-color': board.color, backgroundImage: board.backgroundImage ? `linear-gradient(rgba(8, 10, 15, .28), rgba(8, 10, 15, .45)), url(${JSON.stringify(board.backgroundImage)})` : undefined } as React.CSSProperties}>
      <header className="topbar">
        <button className="icon-button" aria-label="Toggle boards" onClick={() => setSidebarOpen(value => !value)}>☰</button>
        <div className="brand"><span className="brand-mark">K</span><strong>KBoard</strong></div>
        <label className="search"><span>⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search cards" aria-label="Search cards" /></label>
        <span className={`save-state ${saveState.includes('failed') ? 'error' : ''}`}>{saveState}</span>
        <button className="settings-button" onClick={() => setSettingsOpen(true)} aria-label="Open settings">⚙</button>
      </header>

      <div className="workspace">
        {sidebarOpen && <aside className="sidebar">
          <div className="sidebar-heading"><span>Boards</span><button onClick={addBoard} aria-label="Add board">＋</button></div>
          <nav aria-label="Boards">
            {workspace.boards.map(item => <div className="board-row" key={item.id}>
              <button className={`board-link ${item.id === board.id ? 'active' : ''}`} onClick={() => update(draft => { draft.activeBoardId = item.id })}>
                <span className="board-swatch" style={{ background: item.color }} />
                <span>{item.title}</span>
              </button>
              <button className="delete-board-button" onClick={() => removeBoard(item.id)} aria-label={`Delete ${item.title}`} title={`Delete ${item.title}`}>×</button>
            </div>)}
          </nav>
        </aside>}

        <main className="board-area">
          <div className="board-header">
            <input className="board-title" value={board.title} aria-label="Board title" onChange={event => updateBoard(board.id, item => { item.title = event.target.value })} />
          </div>

          <div className="lists" aria-label={`${board.title} lists`}>
            {board.lists.map(list => <ListColumn key={list.id} list={list} search={search} labels={workspace.labels} onAddCard={addCard} onOpenCard={setSelectedCard} onMoveCard={moveCard}
              onRename={title => updateBoard(board.id, item => { const target = item.lists.find(entry => entry.id === list.id); if (target) target.title = title })}
              onDelete={() => { if (confirm(`Delete “${list.title}” and its cards?`)) updateBoard(board.id, item => { item.lists = item.lists.filter(entry => entry.id !== list.id) }) }} />)}
            {addingList ? <InlineForm placeholder="List title" submitLabel="Add list" onSubmit={addList} onCancel={() => setAddingList(false)} /> : <button className="add-list" onClick={() => setAddingList(true)}>＋ Add another list</button>}
          </div>
        </main>
      </div>

      {card && <CardDialog card={card} lists={board.lists} labels={workspace.labels} onClose={() => setSelectedCard(null)} onDelete={() => deleteCard(card.id)} onMove={listId => moveCard(card.id, listId)} onChange={changes => updateBoard(board.id, item => {
        const target = item.lists.flatMap(list => list.cards).find(entry => entry.id === card.id)
        if (target) Object.assign(target, changes)
      })} />}
      {settingsOpen && <SettingsDialog board={board} canDeleteBoard onClose={() => setSettingsOpen(false)} onChooseImage={chooseBackgroundImage}
        onColor={color => updateBoard(board.id, item => { item.color = color; item.backgroundImage = undefined })}
        onRemoveImage={() => updateBoard(board.id, item => { item.backgroundImage = undefined })}
        onDeleteBoard={() => { removeBoard(board.id); setSettingsOpen(false) }} />}
    </div>
  )
}

function SettingsDialog({ board, canDeleteBoard, onClose, onChooseImage, onColor, onRemoveImage, onDeleteBoard }: {
  board: Board; canDeleteBoard: boolean; onClose: () => void; onChooseImage: (file: File | undefined) => void; onColor: (color: string) => void; onRemoveImage: () => void; onDeleteBoard: () => void
}) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  return <div className="modal-backdrop settings-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <header><div><span className="eyebrow">KBoard</span><h2 id="settings-title">Settings</h2></div><button className="modal-close" onClick={onClose} aria-label="Close settings">×</button></header>
      <div className="settings-content">
        <section className="settings-section">
          <h3>Board background</h3>
          <p>Choose a solid color or a local image for <strong>{board.title}</strong>.</p>
          <div className="background-settings">
            <label className="settings-color"><span>Color</span><input type="color" value={board.color} onChange={event => onColor(event.target.value)} /></label>
            <label className="image-picker secondary">Choose image<input type="file" accept="image/*" onChange={event => { onChooseImage(event.target.files?.[0]); event.target.value = '' }} /></label>
            {board.backgroundImage && <button className="secondary" onClick={onRemoveImage}>Remove image</button>}
          </div>
          <span className="settings-hint">Images are stored locally and must be smaller than 10 MB.</span>
        </section>
        {canDeleteBoard && <section className="settings-section danger-zone"><h3>Danger zone</h3><p>Permanently delete this board and all of its cards.</p><button className="danger" onClick={onDeleteBoard}>Delete board</button></section>}
      </div>
      <footer className="settings-footer">
        <a className="coffee-button" href="https://ko-fi.com/kieeeshadow" target="_blank" rel="noreferrer">☕ Buy me a Coffee</a>
        <p>This program is part of my <a href="https://github.com/TheCyaniteProject/osp-request-board" target="_blank" rel="noreferrer">Open Software Project</a></p>
      </footer>
    </section>
  </div>
}

function ListColumn({ list, search, labels, onAddCard, onOpenCard, onMoveCard, onRename, onDelete }: {
  list: List; search: string; labels: Workspace['labels']; onAddCard: (listId: string, title: string) => void; onOpenCard: (id: string) => void
  onMoveCard: (cardId: string, listId: string) => void; onRename: (title: string) => void; onDelete: () => void
}) {
  const [adding, setAdding] = useState(false)
  const cards = useMemo(() => list.cards.filter(card => `${card.title} ${card.description}`.toLowerCase().includes(search.toLowerCase())), [list.cards, search])
  return <section className="list" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const cardId = event.dataTransfer.getData('text/card-id'); if (cardId) onMoveCard(cardId, list.id) }}>
    <header className="list-header"><input value={list.title} onChange={event => onRename(event.target.value)} aria-label="List title" /><span>{cards.length}</span><button onClick={onDelete} aria-label={`Delete ${list.title}`}>⋯</button></header>
    <div className="cards">
      {cards.map(card => <button key={card.id} className={`card ${card.completed ? 'completed' : ''}`} draggable onDragStart={event => { event.dataTransfer.setData('text/card-id', card.id); event.dataTransfer.effectAllowed = 'move' }} onClick={() => onOpenCard(card.id)}>
        {card.labels.length > 0 && <span className="card-labels">{card.labels.map(labelId => { const label = labels.find(item => item.id === labelId); return label ? <i key={label.id} title={label.name} style={{ background: label.color }} /> : null })}</span>}
        <span className="card-title">{card.completed && '✓ '}{card.title}</span>
        {(card.dueDate || card.checklist.length > 0 || card.description) && <span className="badges">{card.description && <span title="Has description">≡</span>}{card.dueDate && <span className={new Date(`${card.dueDate}T23:59`) < new Date() && !card.completed ? 'overdue' : ''}>◷ {card.dueDate}</span>}{card.checklist.length > 0 && <span>☑ {card.checklist.filter(item => item.done).length}/{card.checklist.length}</span>}</span>}
      </button>)}
    </div>
    {adding ? <InlineForm placeholder="Enter a title for this card" submitLabel="Add card" onSubmit={title => { onAddCard(list.id, title); setAdding(false) }} onCancel={() => setAdding(false)} textarea /> : <button className="add-card" onClick={() => setAdding(true)}>＋ Add a card</button>}
  </section>
}

function InlineForm({ placeholder, submitLabel, onSubmit, onCancel, textarea = false }: { placeholder: string; submitLabel: string; onSubmit: (value: string) => void; onCancel: () => void; textarea?: boolean }) {
  const [value, setValue] = useState('')
  const submit = (event: React.FormEvent) => { event.preventDefault(); if (value.trim()) onSubmit(value) }
  return <form className="inline-form" onSubmit={submit}>{textarea ? <textarea autoFocus value={value} onChange={event => setValue(event.target.value)} placeholder={placeholder} /> : <input autoFocus value={value} onChange={event => setValue(event.target.value)} placeholder={placeholder} />}<div><button className="primary" type="submit">{submitLabel}</button><button type="button" className="cancel" onClick={onCancel}>×</button></div></form>
}

function CardDialog({ card, lists, labels, onClose, onDelete, onMove, onChange }: { card: Card; lists: List[]; labels: Workspace['labels']; onClose: () => void; onDelete: () => void; onMove: (listId: string) => void; onChange: (changes: Partial<Card>) => void }) {
  const [newItem, setNewItem] = useState('')
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal" role="dialog" aria-modal="true" aria-label={`Edit ${card.title}`}>
      <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
      <div className="modal-main">
        <input className="modal-title" value={card.title} onChange={event => onChange({ title: event.target.value })} aria-label="Card title" />
        <label className="field"><span>Description</span><textarea rows={6} value={card.description} placeholder="Add more details…" onChange={event => onChange({ description: event.target.value })} /></label>
        <div className="field"><span>Labels</span><div className="label-options">{labels.map(label => <label key={label.id} style={{ '--label-color': label.color } as React.CSSProperties}><input type="checkbox" checked={card.labels.includes(label.id)} onChange={() => onChange({ labels: card.labels.includes(label.id) ? card.labels.filter(id => id !== label.id) : [...card.labels, label.id] })} />{label.name}</label>)}</div></div>
        <div className="field"><span>Checklist</span><div className="checklist">{card.checklist.map(item => <label key={item.id}><input type="checkbox" checked={item.done} onChange={() => onChange({ checklist: card.checklist.map(entry => entry.id === item.id ? { ...entry, done: !entry.done } : entry) })} /><input value={item.text} aria-label="Checklist item" onChange={event => onChange({ checklist: card.checklist.map(entry => entry.id === item.id ? { ...entry, text: event.target.value } : entry) })} /><button aria-label="Delete checklist item" onClick={() => onChange({ checklist: card.checklist.filter(entry => entry.id !== item.id) })}>×</button></label>)}</div>
          <form className="checklist-add" onSubmit={event => { event.preventDefault(); if (newItem.trim()) { onChange({ checklist: [...card.checklist, { id: id(), text: newItem.trim(), done: false }] }); setNewItem('') } }}><input value={newItem} onChange={event => setNewItem(event.target.value)} placeholder="Add an item" /><button className="secondary">Add</button></form>
        </div>
      </div>
      <aside className="modal-sidebar">
        <label>Due date<input type="date" value={card.dueDate ?? ''} onChange={event => onChange({ dueDate: event.target.value || null })} /></label>
        <label className="done-toggle"><input type="checkbox" checked={card.completed} onChange={() => onChange({ completed: !card.completed })} /> Mark complete</label>
        <label>Move to<select value={lists.find(list => list.cards.some(item => item.id === card.id))?.id} onChange={event => onMove(event.target.value)}>{lists.map(list => <option key={list.id} value={list.id}>{list.title}</option>)}</select></label>
        <button className="danger" onClick={onDelete}>Delete card</button>
      </aside>
    </section>
  </div>
}
