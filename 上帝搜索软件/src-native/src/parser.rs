use std::fs;
use std::io::Read;
use std::path::Path;
use std::sync::LazyLock;
use regex::Regex;

static PDF_TJ_REGEX: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\(([^)]+)\)\s*Tj").unwrap()
});

pub fn extract_text(path: &Path) -> String {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .unwrap_or_default();

    match ext.as_str() {
        "txt" | "md" | "csv" | "json" | "xml" | "log" | "yaml" | "yml" | "toml" | "ini"
        | "cfg" | "py" | "js" | "ts" | "tsx" | "jsx" | "rs" | "go" | "java" | "c" | "cpp"
        | "h" | "hpp" | "css" | "scss" | "less" | "html" | "htm" => read_text_file(path),
        "docx" => parse_docx(path),
        "xlsx" => parse_xlsx(path),
        "pptx" => parse_pptx(path),
        "pdf" => parse_pdf(path),
        _ => String::new(),
    }
}

fn read_text_file(path: &Path) -> String {
    fs::read_to_string(path).unwrap_or_default()
}

fn parse_docx(path: &Path) -> String {
    let file = match fs::File::open(path) {
        Ok(f) => f,
        Err(_) => return String::new(),
    };

    let mut archive = match zip::ZipArchive::new(file) {
        Ok(a) => a,
        Err(_) => return String::new(),
    };

    match archive.by_name("word/document.xml") {
        Ok(mut doc_xml) => {
            let mut xml_content = String::new();
            let _ = doc_xml.read_to_string(&mut xml_content);
            extract_xml_text(&xml_content)
        }
        Err(_) => String::new(),
    }
}

fn parse_xlsx(path: &Path) -> String {
    let file = match fs::File::open(path) {
        Ok(f) => f,
        Err(_) => return String::new(),
    };

    let mut archive = match zip::ZipArchive::new(file) {
        Ok(a) => a,
        Err(_) => return String::new(),
    };

    let shared_strings = match archive.by_name("xl/sharedStrings.xml") {
        Ok(mut ss_xml) => {
            let mut content = String::new();
            let _ = ss_xml.read_to_string(&mut content);
            extract_xml_text(&content)
        }
        Err(_) => String::new(),
    };

    let mut all_text = shared_strings;
    for i in 0..archive.len() {
        let entry = match archive.by_index(i) {
            Ok(e) => e,
            Err(_) => continue,
        };
        let name = entry.name().to_string();
        if name.starts_with("xl/worksheets/sheet") {
            let mut sheet = entry;
            let mut content = String::new();
            let _ = sheet.read_to_string(&mut content);
            all_text.push_str(&extract_xml_text(&content));
            all_text.push(' ');
        }
    }

    all_text
}

fn parse_pptx(path: &Path) -> String {
    let file = match fs::File::open(path) {
        Ok(f) => f,
        Err(_) => return String::new(),
    };

    let mut archive = match zip::ZipArchive::new(file) {
        Ok(a) => a,
        Err(_) => return String::new(),
    };

    let mut all_text = String::new();
    for i in 0..archive.len() {
        let entry = match archive.by_index(i) {
            Ok(e) => e,
            Err(_) => continue,
        };
        let name = entry.name().to_string();
        if name.starts_with("ppt/slides/slide") && name.ends_with(".xml") {
            let mut slide = entry;
            let mut content = String::new();
            let _ = slide.read_to_string(&mut content);
            all_text.push_str(&extract_xml_text(&content));
            all_text.push(' ');
        }
    }

    all_text
}

fn parse_pdf(path: &Path) -> String {
    let data = match fs::read(path) {
        Ok(d) => d,
        Err(_) => return String::new(),
    };

    let mut text = String::new();
    let data_str = String::from_utf8_lossy(&data);

    let mut in_stream = false;
    for line in data_str.lines() {
        let trimmed = line.trim();
        if trimmed == "stream" {
            in_stream = true;
            continue;
        }
        if trimmed == "endstream" {
            in_stream = false;
            continue;
        }
        if in_stream && !trimmed.is_empty() && !trimmed.starts_with('/') {
            let readable: String = trimmed
                .chars()
                .filter(|c| {
                    c.is_alphanumeric() || c.is_whitespace() || *c == '.' || *c == ',' || *c == ';'
                })
                .collect();
            if readable.chars().filter(|c| c.is_alphabetic()).count() > 5 {
                text.push_str(&readable);
                text.push(' ');
            }
        }
    }

    for cap in PDF_TJ_REGEX.captures_iter(&data_str)
    {
        if let Some(m) = cap.get(1) {
            text.push_str(m.as_str());
            text.push(' ');
        }
    }

    text
}

fn extract_xml_text(xml: &str) -> String {
    let mut text = String::new();
    let mut in_tag = false;
    let mut in_entity = false;
    let mut entity = String::new();

    for ch in xml.chars() {
        if in_entity {
            if ch == ';' {
                in_entity = false;
                match entity.as_str() {
                    "amp" => text.push('&'),
                    "lt" => text.push('<'),
                    "gt" => text.push('>'),
                    "quot" => text.push('"'),
                    "apos" => text.push('\''),
                    _ => {}
                }
                entity.clear();
            } else {
                entity.push(ch);
            }
            continue;
        }

        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            '&' => in_entity = true,
            c if !in_tag => text.push(c),
            _ => {}
        }
    }

    text.split_whitespace().collect::<Vec<_>>().join(" ")
}
