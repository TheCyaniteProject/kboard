import type { Workspace } from './types'

export const id = () => crypto.randomUUID()

export function createWorkspace(): Workspace {
  const now = new Date().toISOString()
  const boardId = id()
  return {
    schemaVersion: 1,
    activeBoardId: boardId,
    updatedAt: now,
    labels: [
      { id: 'label-feature', name: 'Feature', color: '#6c8cff' },
      { id: 'label-bug', name: 'Bug', color: '#ff6b6b' },
      { id: 'label-design', name: 'Design', color: '#b983ff' },
    ],
    boards: [{
      id: boardId,
      title: 'My first board',
      color: '#3157a4',
      lists: [
        { id: id(), title: 'To do', cards: [{ id: id(), title: 'Welcome to KBoard', description: 'Open this card to edit its details.', labels: ['label-feature'], dueDate: null, completed: false, checklist: [], createdAt: now }] },
        { id: id(), title: 'Doing', cards: [] },
        { id: id(), title: 'Done', cards: [] },
      ],
    }],
  }
}
