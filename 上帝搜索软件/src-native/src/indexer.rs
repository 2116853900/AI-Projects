use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock};

use rayon::prelude::*;
use tantivy::collector::TopDocs;
use tantivy::directory::MmapDirectory;
use tantivy::query::QueryParser;
use tantivy::schema::*;
use tantivy::tokenizer::*;
use tantivy::{doc, Index, IndexReader, IndexWriter, ReloadPolicy, TantivyDocument};
use walkdir::WalkDir;

use crate::parser::extract_text;
use crate::types::{IndexStats, SearchResult};

static SUPPORTED_EXTENSIONS: LazyLock<HashSet<&str>> = LazyLock::new(|| {
    [
        "txt", "md", "html", "htm", "csv", "json", "xml", "log",
        "docx", "xlsx", "pptx", "pdf",
        "py", "js", "ts", "tsx", "jsx", "rs", "go", "java", "c", "cpp", "h", "hpp",
        "css", "scss", "less", "yaml", "yml", "toml", "ini", "cfg",
    ]
    .iter()
    .cloned()
    .collect()
});

pub struct ContentIndexer {
    index: Index,
    schema: Schema,
    reader: IndexReader,
    writer: Option<IndexWriter>,
    indexed_dirs: HashSet<PathBuf>,
    field_path: Field,
    field_name: Field,
    field_content: Field,
    field_size: Field,
    field_modified: Field,
}

impl ContentIndexer {
    pub fn new(index_path: &str, memory_budget_mb: usize, num_threads: usize) -> Self {
        let _ = fs::create_dir_all(index_path);

        let mut schema_builder = Schema::builder();
        let text_options = TextOptions::default()
            .set_indexing_options(
                TextFieldIndexing::default()
                    .set_tokenizer("zh_en")
                    .set_index_option(IndexRecordOption::WithFreqsAndPositions),
            )
            .set_stored();

        let field_path = schema_builder.add_text_field("path", STRING | STORED);
        let field_name = schema_builder.add_text_field("name", STRING | STORED);
        let field_content = schema_builder.add_text_field("content", text_options);
        let field_size = schema_builder.add_i64_field("size", INDEXED | STORED);
        let field_modified = schema_builder.add_i64_field("modified", INDEXED | STORED);

        let schema = schema_builder.build();

        let dir = MmapDirectory::open(Path::new(index_path)).unwrap();
        let index = Index::open_or_create(dir, schema.clone()).unwrap();

        let tokenizer = TextAnalyzer::builder(SimpleTokenizer::default())
            .filter(LowerCaser)
            .build();
        index.tokenizers().register("zh_en", tokenizer);

        let reader = index
            .reader_builder()
            .reload_policy(ReloadPolicy::OnCommitWithDelay)
            .num_searchers(num_threads)
            .try_into()
            .unwrap();

        let writer = index
            .writer_with_num_threads(num_threads, memory_budget_mb * 1024 * 1024)
            .unwrap();

        ContentIndexer {
            index,
            schema,
            reader,
            writer: Some(writer),
            indexed_dirs: HashSet::new(),
            field_path,
            field_name,
            field_content,
            field_size,
            field_modified,
        }
    }

    pub fn add_directory(&mut self, dir_path: &str) -> usize {
        let dir = PathBuf::from(dir_path);
        if !dir.exists() || !dir.is_dir() {
            return 0;
        }
        self.indexed_dirs.insert(dir.clone());

        let entries: Vec<_> = WalkDir::new(&dir)
            .follow_links(false)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| {
                e.file_type().is_file()
                    && e.path()
                        .extension()
                        .and_then(|ext| ext.to_str())
                        .map(|ext| SUPPORTED_EXTENSIONS.contains(&ext.to_lowercase().as_str()))
                        .unwrap_or(false)
            })
            .collect();

        if let Some(writer) = &self.writer {
            let count = entries.len();
            entries.par_iter().for_each(|entry| {
                let path = entry.path();
                let metadata = match fs::metadata(path) {
                    Ok(m) => m,
                    Err(_) => return,
                };
                let modified = metadata
                    .modified()
                    .map(|t| {
                        t.duration_since(std::time::UNIX_EPOCH)
                            .unwrap()
                            .as_secs() as i64
                    })
                    .unwrap_or(0);

                let content = extract_text(path);
                let name = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("")
                    .to_string();
                let path_str = path.to_string_lossy().to_string();

                let mut w = writer.clone();
                let _ = w.add_document(doc!(
                    self.field_path => path_str,
                    self.field_name => name,
                    self.field_content => content,
                    self.field_size => metadata.len() as i64,
                    self.field_modified => modified,
                ));
            });
            count
        } else {
            0
        }
    }

    pub fn search(&self, query_str: &str, max_results: usize) -> Vec<SearchResult> {
        let searcher = self.reader.searcher();
        let query_parser =
            QueryParser::for_index(&self.index, vec![self.field_name, self.field_content]);

        let query = match query_parser.parse_query(query_str) {
            Ok(q) => q,
            Err(_) => return vec![],
        };

        let top_docs = match searcher.search(&query, &TopDocs::with_limit(max_results)) {
            Ok(docs) => docs,
            Err(_) => return vec![],
        };

        top_docs
            .into_iter()
            .filter_map(|(score, doc_addr)| {
                let doc: TantivyDocument = searcher.doc(doc_addr).ok()?;
                let file_path = doc.get_first(self.field_path)?.as_str()?.to_string();
                let file_name = doc.get_first(self.field_name)?.as_str()?.to_string();
                let snippet = doc
                    .get_first(self.field_content)
                    .and_then(|v| v.as_str())
                    .map(|s| {
                        let start = s
                            .to_lowercase()
                            .find(&query_str.to_lowercase())
                            .unwrap_or(0);
                        let begin = start.saturating_sub(40);
                        let end = (start + query_str.len() + 40).min(s.len());
                        if begin > 0 {
                            format!("...{}", &s[begin..end])
                        } else {
                            s[begin..end].to_string()
                        }
                    })
                    .unwrap_or_default();
                let size_bytes = doc.get_first(self.field_size)?.as_i64()?;
                let modified_ts = doc.get_first(self.field_modified)?.as_i64()?;

                Some(SearchResult {
                    file_path,
                    file_name,
                    score: score as f64,
                    snippet,
                    size_bytes,
                    modified_ts,
                })
            })
            .collect()
    }

    pub fn remove_directory(&mut self, dir_path: &str) {
        let dir = PathBuf::from(dir_path);
        self.indexed_dirs.remove(&dir);
    }

    pub fn commit(&mut self) {
        if let Some(writer) = &mut self.writer {
            let _ = writer.commit();
        }
    }

    pub fn get_stats(&self) -> IndexStats {
        let searcher = self.reader.searcher();
        IndexStats {
            num_docs: searcher.num_docs(),
            num_segments: searcher.segment_readers().len() as u64,
            index_size_bytes: 0,
        }
    }
}
