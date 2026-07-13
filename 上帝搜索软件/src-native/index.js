let nativeModule = null
try {
  nativeModule = require('./godsearch-native.win32-x64-msvc.node')
} catch {
  console.warn('Native search module not compiled. Content search will be unavailable.')
}

module.exports = {
  initIndexer(path, memoryMb, threads) {
    nativeModule?.initIndexer(path, memoryMb, threads)
  },
  addDirectory(path) {
    return nativeModule?.addDirectory(path) || 0
  },
  search(query, maxResults) {
    return nativeModule ? JSON.parse(nativeModule.search(query, maxResults)) : []
  },
  getIndexStats() {
    return nativeModule
      ? JSON.parse(nativeModule.getIndexStats())
      : { num_docs: 0, num_segments: 0, index_size_bytes: 0 }
  },
  removeDirectory(path) {
    nativeModule?.removeDirectory(path)
  },
  commitIndex() {
    nativeModule?.commitIndex()
  },
  closeIndexer() {
    nativeModule?.closeIndexer()
  },
}
