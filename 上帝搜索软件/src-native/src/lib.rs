#[macro_use]
extern crate napi_derive;

mod indexer;
mod parser;
mod types;

use napi::Result;
use std::sync::Mutex;
use once_cell::sync::Lazy;

static INDEXER: Lazy<Mutex<Option<indexer::ContentIndexer>>> = Lazy::new(|| Mutex::new(None));

#[napi]
pub fn init_indexer(index_path: String, memory_budget_mb: u32, num_threads: u32) -> Result<()> {
    let mut idx = INDEXER.lock().unwrap_or_else(|e| e.into_inner());
    *idx = Some(indexer::ContentIndexer::new(
        &index_path,
        memory_budget_mb as usize,
        num_threads as usize,
    ));
    Ok(())
}

#[napi]
pub fn add_directory(dir_path: String) -> Result<u32> {
    let mut idx = INDEXER.lock().unwrap_or_else(|e| e.into_inner());
    match idx.as_mut() {
        Some(indexer) => {
            let count = indexer.add_directory(&dir_path);
            Ok(count as u32)
        }
        None => Ok(0),
    }
}

#[napi]
pub fn search(query: String, max_results: u32) -> Result<String> {
    let idx = INDEXER.lock().unwrap_or_else(|e| e.into_inner());
    match idx.as_ref() {
        Some(indexer) => {
            let results = indexer.search(&query, max_results as usize);
            serde_json::to_string(&results).map_err(|e| napi::Error::from_reason(e.to_string()))
        }
        None => Ok("[]".to_string()),
    }
}

#[napi]
pub fn get_index_stats() -> Result<String> {
    let idx = INDEXER.lock().unwrap_or_else(|e| e.into_inner());
    match idx.as_ref() {
        Some(indexer) => {
            let stats = indexer.get_stats();
            serde_json::to_string(&stats).map_err(|e| napi::Error::from_reason(e.to_string()))
        }
        None => Ok(r#"{"num_docs":0,"num_segments":0,"index_size_bytes":0}"#.to_string()),
    }
}

#[napi]
pub fn remove_directory(dir_path: String) -> Result<()> {
    let mut idx = INDEXER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(indexer) = idx.as_mut() {
        indexer.remove_directory(&dir_path);
    }
    Ok(())
}

#[napi]
pub fn commit_index() -> Result<()> {
    let mut idx = INDEXER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(indexer) = idx.as_mut() {
        indexer.commit();
    }
    Ok(())
}

#[napi]
pub fn close_indexer() -> Result<()> {
    let mut idx = INDEXER.lock().unwrap_or_else(|e| e.into_inner());
    *idx = None;
    Ok(())
}
