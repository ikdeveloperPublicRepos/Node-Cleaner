import { useMemo, useState } from 'react'

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString()
}

function formatSize(sizeMB) {
  const size = Number(sizeMB || 0)
  return size >= 1000 ? `${(size / 1000).toFixed(1)} GB` : `${size.toFixed(2)} MB`
}

function getSizeClass(sizeMB) {
  const size = Number(sizeMB || 0)
  if (size > 500) return 'size-large'
  if (size >= 100) return 'size-medium'
  return 'size-small'
}

function App() {
  const [selectedFolder, setSelectedFolder] = useState('')
  const [results, setResults] = useState([])
  const [isScanning, setIsScanning] = useState(false)
  const [error, setError] = useState('')
  const [sizeSortDirection, setSizeSortDirection] = useState('desc')
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [selectedPaths, setSelectedPaths] = useState(new Set())
  const [deleteHistory, setDeleteHistory] = useState([])
  const [activeView, setActiveView] = useState('scanner')
  const [scanProgress, setScanProgress] = useState({ count: 0, currentPath: '' })

  const totalSize = useMemo(
    () => results.reduce((total, item) => total + Number(item.sizeMB || 0), 0),
    [results]
  )

  const filteredResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return query ? results.filter((item) => item.path.toLowerCase().includes(query)) : results
  }, [results, searchQuery])

  const selectedSize = useMemo(
    () => results.reduce((total, item) => total + (selectedPaths.has(item.path) ? Number(item.sizeMB || 0) : 0), 0),
    [results, selectedPaths]
  )
  const allVisibleSelected = filteredResults.length > 0 && filteredResults.every((item) => selectedPaths.has(item.path))

  const togglePath = (path) => {
    setSelectedPaths((current) => {
      const next = new Set(current)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const toggleAllVisible = () => {
    setSelectedPaths((current) => {
      const next = new Set(current)
      if (allVisibleSelected) filteredResults.forEach((item) => next.delete(item.path))
      else filteredResults.forEach((item) => next.add(item.path))
      return next
    })
  }

  const selectFolder = async () => {
    setError('')

    try {
      const folderPath = await window.api.selectFolder()
      if (!folderPath) return

      setSelectedFolder(folderPath)
      setResults([])
      setSearchQuery('')
      setSizeSortDirection('desc')
      setScanProgress({ count: 0, currentPath: '' })
      window.api.onScanProgress((progress) => setScanProgress(progress))
      setIsScanning(true)
      const scanResults = await window.api.scanFolder(folderPath)
      setResults([...scanResults].sort((a, b) => Number(b.sizeMB) - Number(a.sizeMB)))
      window.api.removeScanProgress()
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'Unable to scan this folder.')
    } finally {
      setIsScanning(false)
    }
  }

  const toggleSizeSort = () => {
    const nextDirection = sizeSortDirection === 'desc' ? 'asc' : 'desc'
    setSizeSortDirection(nextDirection)
    setResults((currentResults) =>
      [...currentResults].sort((a, b) => {
        const difference = Number(a.sizeMB) - Number(b.sizeMB)
        return nextDirection === 'desc' ? -difference : difference
      })
    )
  }

  const deleteSelected = async () => {
    setError('')
    setIsDeleting(true)
    const paths = [...selectedPaths]

    try {
      for (const path of paths) await window.api.deleteFolder(path)
      const deletedAt = new Date().toISOString()
      setDeleteHistory((currentHistory) => [
        ...currentHistory,
        ...results.filter((item) => selectedPaths.has(item.path)).map((item) => ({
          path: item.path,
          sizeMB: item.sizeMB,
          deletedAt
        }))
      ])
      setResults((currentResults) => currentResults.filter((item) => !selectedPaths.has(item.path)))
      setSelectedPaths(new Set())
      setConfirmDelete(null)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete selected folders.')
    } finally {
      setIsDeleting(false)
    }
  }

  const deleteFolder = async () => {
    if (!confirmDelete) return

    setError('')
    setIsDeleting(true)

    try {
      await window.api.deleteFolder(confirmDelete)
      const deletedItem = results.find((item) => item.path === confirmDelete)
      if (deletedItem) {
        setDeleteHistory((currentHistory) => [
          ...currentHistory,
          { path: deletedItem.path, sizeMB: deletedItem.sizeMB, deletedAt: new Date().toISOString() }
        ])
      }
      setResults((currentResults) => currentResults.filter((item) => item.path !== confirmDelete))
      setSelectedPaths((current) => {
        const next = new Set(current)
        next.delete(confirmDelete)
        return next
      })
      setConfirmDelete(null)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this folder.')
    } finally {
      setIsDeleting(false)
    }
  }

  const openFolder = async (folderPath) => {
    try {
      await window.api.openFolder(folderPath)
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : 'Unable to open this folder.')
    }
  }

  return (
    <>
      <div className="titlebar">
        <div>
          <div className="titlebar-left">
            <span className="titlebar-icon" aria-hidden="true">🧹</span>
            <span className="titlebar-name">Node Cleaner</span>
            <span className="titlebar-version">v1.0.0</span>
          </div>
        </div>
      </div>
      <main className={`app-layout ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>
      <aside className={`sidebar ${sidebarOpen ? 'mobile-open' : 'collapsed'}`}>
        <button
          className="sidebar-toggle"
          type="button"
          aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          onClick={() => setSidebarOpen((isOpen) => !isOpen)}
        >
          {sidebarOpen ? '←' : '→'}
        </button>
        <div className="brand">
          <span className="brand-icon" aria-hidden="true">
            🧹
          </span>
          <span>Node Cleaner</span>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <button className={`nav-item ${activeView === 'scanner' ? 'active' : ''}`} type="button" title="Scanner" onClick={() => setActiveView('scanner')}>
            <span aria-hidden="true">⌕</span> <span className="nav-label">Scanner</span>
          </button>
          <button className={`nav-item ${activeView === 'history' ? 'active' : ''}`} type="button" title="History" onClick={() => setActiveView('history')}>
            <span aria-hidden="true">◷</span> <span className="nav-label">History</span>
          </button>
        </nav>

        <section className="sidebar-stats" aria-label="Scan statistics">
          <p className="sidebar-section-label">CURRENT SCAN</p>
          <div className="stat-item">
            <span>Folders found</span>
            <strong>{isScanning ? `${scanProgress.count} so far...` : results.length}</strong>
          </div>
          <div className="stat-item">
            <span>Space to free</span>
            <strong>{formatSize(totalSize)}</strong>
          </div>
          <div className="stat-item stat-path">
            <span>Scanned path</span>
            <strong title={selectedFolder}>{selectedFolder || 'No folder selected'}</strong>
          </div>
        </section>

        <p className="sidebar-footer">v1.0.0 · local only</p>
      </aside>

      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <section className="main-content">
        {activeView === 'history' ? (
          <>
            <header className="app-header">
              <div>
                <p className="eyebrow">ACTIVITY LOG</p>
                <h1>Delete history</h1>
                <p className="subtitle">Review folders removed from your workspace.</p>
              </div>
              {!sidebarOpen && (
                <button className="mobile-menu-button" type="button" aria-label="Open sidebar" onClick={() => setSidebarOpen(true)}>
                  ☰
                </button>
              )}
            </header>
            {error && <p className="message error-message">{error}</p>}
            <section className="results-panel history-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">DELETED FOLDERS</p>
                  <h2>History</h2>
                </div>
                <button className="clear-history-button" type="button" onClick={() => setDeleteHistory([])} disabled={deleteHistory.length === 0}>
                  Clear History
                </button>
              </div>
              {deleteHistory.length === 0 ? (
                <div className="message history-empty">No deleted folders yet.</div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead><tr><th>Path</th><th>Size</th><th>Deleted At</th></tr></thead>
                    <tbody>
                      {deleteHistory.map((item, index) => (
                        <tr key={`${item.path}-${item.deletedAt}-${index}`}>
                          <td className="path-cell" title={item.path}>{item.path}</td>
                          <td><span className={`size-badge ${getSizeClass(item.sizeMB)}`}>{formatSize(item.sizeMB)}</span></td>
                          <td className="deleted-at-cell">{formatDate(item.deletedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <header className="app-header">
              <div>
                <p className="eyebrow">SYSTEM UTILITY / SCANNER</p>
                <h1>Workspace scanner</h1>
                <p className="subtitle">Find and review node_modules folders taking up space.</p>
              </div>
              {!sidebarOpen && (
                <button
                  className="mobile-menu-button"
                  type="button"
                  aria-label="Open sidebar"
                  onClick={() => setSidebarOpen(true)}
                >
                  ☰
                </button>
              )}
              <button
                className="select-button"
                type="button"
                onClick={selectFolder}
                disabled={isScanning}
              >
                {isScanning ? 'Scanning...' : 'Select Folder'}
              </button>
            </header>

            {isScanning && (
              <div className="scan-live-status" role="status" aria-live="polite">
                ⟳ Scanning... {scanProgress.count} found
                <span className="scan-live-path" title={scanProgress.currentPath}>
                  {scanProgress.currentPath || 'Searching directories...'}
                </span>
              </div>
            )}

            {error && <p className="message error-message">{error}</p>}

            <section className="results-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">SCAN RESULTS</p>
                  <h2>Node modules directories</h2>
                </div>
                <span className="result-count">
                  {filteredResults.length} of {results.length} found
                </span>
              </div>

              <div className="results-toolbar">
                <label className="search-box">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    placeholder="Filter by path..."
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    disabled={isScanning || results.length === 0}
                  />
                </label>
                {selectedPaths.size > 0 && (
                  <button
                    className="bulk-delete-button"
                    type="button"
                    onClick={() => setConfirmDelete('__bulk__')}
                  >
                    Delete Selected ({selectedPaths.size}) · {formatSize(selectedSize)}
                  </button>
                )}
              </div>

              {isScanning ? (
                <div className="message">
                  Scanning directories<span className="loading-dots">...</span>
                </div>
              ) : results.length === 0 ? (
                <div className="message">Select a folder to begin scanning.</div>
              ) : filteredResults.length === 0 ? (
                <div className="message">No folders match “{searchQuery}”.</div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th className="checkbox-cell">
                          <input
                            type="checkbox"
                            aria-label="Select all visible folders"
                            checked={allVisibleSelected}
                            onChange={toggleAllVisible}
                          />
                        </th>
                        <th>Path</th>
                        <th>
                          <button className="sort-button" type="button" onClick={toggleSizeSort}>
                            Size {sizeSortDirection === 'desc' ? '↓' : '↑'}
                          </button>
                        </th>
                        <th>Last Modified</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredResults.map((item) => (
                        <tr key={item.path}>
                          <td className="checkbox-cell">
                            <input
                              type="checkbox"
                              aria-label={`Select ${item.path}`}
                              checked={selectedPaths.has(item.path)}
                              onChange={() => togglePath(item.path)}
                            />
                          </td>
                          <td className="path-cell" title={item.path}>
                            {item.path}
                          </td>
                          <td>
                            <span className={`size-badge ${getSizeClass(item.sizeMB)}`}>
                              {formatSize(item.sizeMB)}
                            </span>
                          </td>
                          <td>{formatDate(item.lastModified)}</td>
                          <td className="actions-cell">
                            <button
                              className="row-button open-button"
                              type="button"
                              onClick={() => openFolder(item.path)}
                            >
                              Open
                            </button>
                            <button
                              className="row-button delete-button"
                              type="button"
                              onClick={() => setConfirmDelete(item.path)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </section>

      {confirmDelete && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
          >
            <p className="eyebrow">CONFIRM ACTION</p>
            <h2 id="delete-title">
              {confirmDelete === '__bulk__' ? 'Delete selected node_modules?' : 'Delete node_modules?'}
            </h2>
            <p className="modal-warning">
              {confirmDelete === '__bulk__'
                ? `This permanently removes ${selectedPaths.size} folders (${formatSize(selectedSize)}). This action cannot be undone.`
                : 'This permanently removes the folder and its contents. This action cannot be undone.'}
            </p>
            <p className="modal-path" title={confirmDelete === '__bulk__' ? undefined : confirmDelete}>
              {confirmDelete === '__bulk__' ? `${selectedPaths.size} folders selected` : confirmDelete}
            </p>
            <div className="modal-actions">
              <button
                className="modal-button cancel-button"
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                className="modal-button confirm-button"
                type="button"
                onClick={confirmDelete === '__bulk__' ? deleteSelected : deleteFolder}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
      </main>
    </>
  )
}

export default App
