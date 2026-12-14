//! A virtual Cargo workspace. Only scene.rs changes between editor requests.
use base_db::{
    AbsPathBuf, CrateDisplayName, CrateName, CrateOrigin, CrateWorkspaceData, DependencyBuilder,
    Env, FileSet, TargetKind, Version, VfsPath,
    target::{Arch, TargetData},
};
use cfg::CfgOptions;
use ide::{AnalysisHost, CrateGraphBuilder, FileId, SourceRoot};
use ide_db::ChangeWithProcMacros;
use intern::Symbol;
use serde::Deserialize;
use std::collections::BTreeMap;
use triomphe::Arc;

pub const SCENE: FileId = FileId::from_raw(0);
const SYSROOT: [&str; 3] = ["core", "alloc", "std"];

#[derive(Deserialize)]
struct Crate {
    name: String,
    root: String,
    edition: String,
    files: Vec<(String, String)>,
    deps: Vec<(String, String)>,
    features: Vec<String>,
}

// The analyzer runs under WASI, but the code it analyzes targets the browser.
// These flags and the layout below come from rustc +1.98.1 --target wasm32-unknown-unknown.
fn browser_cfg() -> CfgOptions {
    let mut cfg = CfgOptions::default();
    for flag in [
        "debug_assertions",
        "target_has_atomic",
        "target_has_atomic_load_store",
        "target_thread_local",
    ] {
        cfg.insert_atom(Symbol::intern(flag));
    }
    for (key, value) in [
        ("panic", "abort"),
        ("target_abi", ""),
        ("target_arch", "wasm32"),
        ("target_endian", "little"),
        ("target_env", ""),
        ("target_family", "wasm"),
        ("target_os", "unknown"),
        ("target_pointer_width", "32"),
        ("target_vendor", "unknown"),
    ] {
        cfg.insert_key_value(Symbol::intern(key), Symbol::intern(value));
    }
    for feature in [
        "bulk-memory",
        "multivalue",
        "mutable-globals",
        "nontrapping-fptoint",
        "reference-types",
        "sign-ext",
    ] {
        cfg.insert_key_value(Symbol::intern("target_feature"), Symbol::intern(feature));
    }
    for key in [
        "target_has_atomic",
        "target_has_atomic_load_store",
        "target_has_atomic_primitive_alignment",
    ] {
        for width in ["8", "16", "32", "64", "ptr"] {
            cfg.insert_key_value(Symbol::intern(key), Symbol::intern(width));
        }
    }
    cfg
}

pub fn load(data: &[u8]) -> AnalysisHost {
    let libraries: Vec<Crate> =
        serde_json::from_slice(data).expect("invalid analyzer source bundle");
    let scene = Crate {
        name: "scene".into(),
        root: "scene.rs".into(),
        edition: "2024".into(),
        files: vec![("scene.rs".into(), String::new())],
        deps: ["vello_gpu", "glifo", "skrifa", "wasm_bindgen", "web_sys"]
            .into_iter()
            .map(|name| (name.into(), name.into()))
            .collect(),
        features: vec![],
    };
    let workspace = Arc::new(CrateWorkspaceData {
        target: Ok(TargetData {
            arch: Arch::Wasm32,
            data_layout: "e-m:e-p:32:32-p10:8:8-p20:8:8-i64:64-i128:128-n32:64-S128-ni:1:10:20"
                .into(),
        }),
        toolchain: Some(Version::new(1, 98, 1)),
    });
    let cwd = Arc::new(AbsPathBuf::try_from(if cfg!(windows) { "C:/" } else { "/" }).unwrap());
    let mut graph = CrateGraphBuilder::default();
    let mut ids = BTreeMap::new();
    let mut edges = Vec::new();
    let mut change = ChangeWithProcMacros::default();
    let mut roots = Vec::new();
    let mut next_file = SCENE.index();
    let target = browser_cfg();
    for krate in std::iter::once(scene).chain(libraries) {
        let mut files = FileSet::default();
        let mut root = None;
        for (path, source) in krate.files {
            let id = FileId::from_raw(next_file);
            next_file += 1;
            if path == krate.root {
                root = Some(id);
            }
            files.insert(
                id,
                VfsPath::new_virtual_path(format!("/{}/{path}", krate.name)),
            );
            change.change_file(id, Some(source));
        }
        let root = root.expect("missing crate root in analyzer source bundle");
        let name = krate.name.as_str();
        let origin = if root == SCENE {
            roots.push(SourceRoot::new_local(files));
            CrateOrigin::Local {
                repo: None,
                name: Some(Symbol::intern(name)),
            }
        } else {
            roots.push(SourceRoot::new_library(files));
            if SYSROOT.contains(&name) {
                CrateOrigin::Lang(name.into())
            } else {
                CrateOrigin::Library {
                    repo: None,
                    name: Symbol::intern(name),
                }
            }
        };
        let mut options = target.clone();
        for feature in krate.features {
            options.insert_key_value(Symbol::intern("feature"), Symbol::intern(&feature));
        }
        let mut env = Env::default();
        env.set("CARGO_CRATE_NAME", name);
        env.set("CARGO_MANIFEST_DIR", format!("/{name}"));
        let id = graph.add_crate_root(
            root,
            krate.edition.parse().expect("invalid crate edition"),
            Some(CrateDisplayName::from_canonical_name(name)),
            None,
            options,
            None,
            env,
            origin,
            vec![],
            TargetKind::Lib {
                is_proc_macro: false,
            },
            cwd.clone(),
            workspace.clone(),
        );
        let mut deps = krate.deps;
        if !SYSROOT.contains(&name) {
            deps.extend(SYSROOT.map(|lib| (lib.into(), lib.into())));
        }
        edges.push((id, deps));
        ids.insert(krate.name, id);
    }

    // Resolve aliases only after all crate IDs exist, independent of bundle order.
    for (from, deps) in edges {
        for (alias, name) in deps {
            let Some(&to) = ids.get(&name) else { continue };
            let dep = DependencyBuilder::with_prelude(
                CrateName::normalize_dashes(&alias),
                to,
                name != "alloc",
                SYSROOT.contains(&name.as_str()),
            );
            graph
                .add_dep(from, dep)
                .expect("cyclic analyzer dependency");
        }
    }
    change.set_roots(roots);
    change.set_crate_graph(graph);
    let mut host = AnalysisHost::default();
    host.apply_change(change);
    host
}
