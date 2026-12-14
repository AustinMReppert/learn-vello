mod workspace;

use ide::{
    AnalysisHost, CallableSnippets, CompletionConfig, CompletionFieldsToResolve, CompletionItem,
    CompletionItemImport, FilePosition, FileRange, GotoDefinitionConfig, HoverConfig,
    HoverDocFormat, Indel, RaFixtureConfig, SubstTyLen, TextRange, TextSize,
};
use ide_db::{
    ChangeWithProcMacros, SnippetCap,
    imports::insert_use::{ImportGranularity, InsertUseConfig, PrefixKind},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::cell::RefCell;
use workspace::SCENE;

// One AnalysisHost per worker. The project graph and incremental query cache
// stay live when only the contents of scene.rs change.
struct Session {
    host: AnalysisHost,
    source: String,
}

thread_local! {
    static SESSION: RefCell<Option<Session>> = const { RefCell::new(None) };
    static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

// The worker copies requests into this allocation and reads the response
// before making another call. No host file handles or network access.
#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut u8 {
    BUFFER.with_borrow_mut(|bytes| {
        bytes.resize(len, 0);
        bytes.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn initialize_project() {
    BUFFER.with_borrow_mut(|bytes| {
        let host = workspace::load(bytes);
        SESSION.set(Some(Session {
            host,
            source: String::new(),
        }));
        *bytes = Vec::new();
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn analyze() -> *const u8 {
    BUFFER.with_borrow_mut(|bytes| {
        let req: Request = serde_json::from_slice(bytes).unwrap();
        let result = SESSION.with_borrow_mut(|s| s.as_mut().unwrap().request(req));
        bytes.clear();
        serde_json::to_writer(&mut *bytes, &result).unwrap();
        bytes.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn output_len() -> usize {
    BUFFER.with_borrow(Vec::len)
}

#[derive(Deserialize)]
struct Request {
    feature: String,
    code: String,
    line: usize,
    character: usize,
    completion: Option<Vec<(String, bool)>>,
}

// Monaco uses UTF-16 columns. rust-analyzer uses UTF-8 byte offsets.
fn offset(source: &str, line: usize, character: usize) -> TextSize {
    let start = source
        .split_inclusive('\n')
        .take(line)
        .map(str::len)
        .sum::<usize>();
    let mut end = start;
    let mut col = 0;
    for c in source[start..].chars() {
        if c == '\n' || col + c.len_utf16() > character {
            break;
        }
        col += c.len_utf16();
        end += c.len_utf8();
    }
    TextSize::from(end as u32)
}

fn range(source: &str, span: TextRange) -> Value {
    let point = |pos: TextSize| {
        let prefix = &source[..usize::from(pos)];
        json!({
            "line": prefix.matches('\n').count(),
            "character": prefix.rsplit('\n').next().unwrap().encode_utf16().count(),
        })
    };
    json!({"start":point(span.start()), "end":point(span.end())})
}

fn edit(source: &str, indel: &Indel) -> Value {
    json!({"range": range(source, indel.delete), "newText": indel.insert})
}

fn config(imports: bool) -> CompletionConfig<'static> {
    CompletionConfig {
        enable_postfix_completions: true,
        enable_imports_on_the_fly: imports,
        enable_self_on_the_fly: true,
        enable_private_editable: false,
        enable_term_search: false,
        enable_turbofish: true,
        term_search_fuel: 0,
        full_function_signatures: false,
        callable: Some(CallableSnippets::AddParentheses),
        add_colons_to_module: true,
        add_semicolon_to_unit: false,
        snippet_cap: SnippetCap::new(true),
        insert_use: InsertUseConfig {
            granularity: ImportGranularity::Crate,
            prefix_kind: PrefixKind::Plain,
            enforce_granularity: false,
            group: true,
            skip_glob_imports: true,
        },
        prefer_no_std: false,
        prefer_prelude: true,
        prefer_absolute: false,
        snippets: Vec::new(),
        limit: Some(100),
        fields_to_resolve: CompletionFieldsToResolve::empty(),
        exclude_flyimport: vec![],
        exclude_traits: &[],
        enable_auto_await: true,
        enable_auto_iter: true,
        enable_auto_dyn: true,
        ra_fixture: RaFixtureConfig::default(),
    }
}

fn completion(source: &str, item: CompletionItem, rank: usize) -> Option<Value> {
    let mut edits = item.text_edit.iter();
    let primary = edits.find(|change| change.delete.contains_range(item.source_range))?;
    let additional: Vec<_> = item
        .text_edit
        .iter()
        .filter(|change| *change != primary)
        .map(|change| edit(source, change))
        .collect();
    let imports: Vec<_> = item
        .import_to_add
        .iter()
        .map(|i| (&i.path, i.as_underscore))
        .collect();
    let kind = match item.kind.tag() {
        "me" => 2,
        "fn" => 3,
        "fd" => 5,
        "lc" | "bn" | "vp" => 6,
        "tt" => 8,
        "cr" | "md" => 9,
        "en" => 13,
        "kw" => 14,
        "sn" | "ma" => 15,
        "ev" => 20,
        "ct" | "sc" => 21,
        "st" => 22,
        "tp" => 25,
        _ => 1,
    };
    Some(json!({
        "label":item.label.primary.as_str(), "kind":kind, "filterText":item.lookup.as_str(),
        "labelDetails":{"detail":item.label.detail_left, "description":item.label.detail_right},
        "sortText":format!("{rank:04}"), "detail":item.detail,
        "documentation":item.documentation.as_ref().map(|doc|doc.as_str()),
        "insertTextFormat":if item.is_snippet {2} else {1},
        "textEdit":edit(source, primary), "additionalTextEdits":additional,
        "data":(!imports.is_empty()).then_some(imports),
    }))
}

impl Session {
    fn request(&mut self, req: Request) -> Option<Value> {
        if self.source != req.code {
            let mut change = ChangeWithProcMacros::default();
            self.source = req.code;
            change.change_file(SCENE, Some(self.source.clone()));
            self.host.apply_change(change);
        }
        let source = self.source.as_str();
        let analysis = self.host.analysis();
        let offset = offset(source, req.line, req.character);
        let pos = FilePosition {
            file_id: SCENE,
            offset,
        };
        match req.feature.as_str() {
            "hover" => {
                let config = HoverConfig {
                    links_in_hover: false,
                    memory_layout: None,
                    documentation: true,
                    keywords: true,
                    format: HoverDocFormat::Markdown,
                    max_trait_assoc_items_count: Some(6),
                    max_fields_count: Some(6),
                    max_enum_variants_count: Some(6),
                    max_subst_ty_len: SubstTyLen::LimitTo(100),
                    show_drop_glue: false,
                    ra_fixture: RaFixtureConfig::default(),
                };
                let focus = FileRange {
                    file_id: SCENE,
                    range: TextRange::empty(offset),
                };
                let h = analysis.hover(&config, focus).ok()??;
                Some(
                    json!({"contents":{"value":h.info.markup.as_str()}, "range":range(source,h.range)}),
                )
            }
            "completion" => {
                let before = &source[..usize::from(offset)];
                let imports = before
                    .chars()
                    .rev()
                    .take_while(|c| c.is_alphanumeric() || *c == '_')
                    .take(2)
                    .count()
                    >= 2;
                let items = analysis.completions(&config(imports), pos, None).ok()??;
                let items: Vec<_> = items
                    .into_iter()
                    .enumerate()
                    .filter_map(|(i, item)| completion(source, item, i))
                    .collect();
                Some(json!({"isIncomplete":items.len() >= 100, "items":items}))
            }
            "resolve" => {
                let imports =
                    req.completion?
                        .into_iter()
                        .map(|(path, as_underscore)| CompletionItemImport {
                            path,
                            as_underscore,
                        });
                let edits = analysis
                    .resolve_completion_edits(&config(true), pos, imports)
                    .ok()?;
                let extra: Vec<_> = edits
                    .iter()
                    .flat_map(|e| e.iter())
                    .map(|e| edit(source, e))
                    .collect();
                Some(json!({"additionalTextEdits":extra}))
            }
            "signatureHelp" => {
                let h = analysis.signature_help(pos).ok()??;
                let params: Vec<_> = h
                    .parameter_labels()
                    .map(|label| json!({"label":label}))
                    .collect();
                Some(
                    json!({"activeSignature":0, "activeParameter":h.active_parameter.unwrap_or(0),
                    "signatures":[{"label":h.signature,"parameters":params,"documentation":h.doc.as_ref().map(|d| d.as_str())}]}),
                )
            }
            "definition" => {
                let cfg = GotoDefinitionConfig {
                    ra_fixture: RaFixtureConfig::default(),
                };
                let target = analysis
                    .goto_definition(pos, &cfg)
                    .ok()??
                    .info
                    .into_iter()
                    .find(|t| t.file_id == SCENE)?;
                Some(range(
                    source,
                    target.focus_range.unwrap_or(target.full_range),
                ))
            }
            _ => None,
        }
    }
}
