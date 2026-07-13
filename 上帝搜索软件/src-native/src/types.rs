use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[napi(object)]
pub struct SearchResult {
    pub file_path: String,
    pub file_name: String,
    pub score: f64,
    pub snippet: String,
    pub size_bytes: i64,
    pub modified_ts: i64,
}

#[derive(Debug, Serialize, Deserialize)]
#[napi(object)]
pub struct IndexStats {
    pub num_docs: u64,
    pub num_segments: u64,
    pub index_size_bytes: u64,
}
