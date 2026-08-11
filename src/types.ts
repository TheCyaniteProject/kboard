export type Label = { id: string; name: string; color: string }
export type ChecklistItem = { id: string; text: string; done: boolean }
export type Card = {
  id: string
  title: string
  description: string
  labels: string[]
  dueDate: string | null
  completed: boolean
  checklist: ChecklistItem[]
  createdAt: string
}
export type List = { id: string; title: string; cards: Card[] }
export type Board = { id: string; title: string; color: string; backgroundImage?: string; lists: List[] }
export type Workspace = {
  schemaVersion: 1
  activeBoardId: string
  boards: Board[]
  labels: Label[]
  updatedAt: string
}

declare global {
  interface Window {
    kboard?: {
      loadWorkspace(): Promise<Workspace | null>
      saveWorkspace(workspace: Workspace): Promise<{ savedAt: string }>
      getDataPath(): Promise<string>
      importWorkspace(): Promise<unknown | null>
      exportWorkspace(workspace: Workspace): Promise<boolean>
      onImportRequested(callback: () => void): () => void
      onExportRequested(callback: () => void): () => void
    }
  }
}
