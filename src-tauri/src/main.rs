#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::State;
mod runner;
mod storage;

const MAX_BYTES: u64 = 2 * 1024 * 1024;
const MAX_FILES: usize = 500;
#[derive(Default)]
struct Files(Mutex<Registry>);
#[derive(Default)]
struct Registry {
    next: u64,
    paths: HashMap<String, PathBuf>,
    workspace: Option<PathBuf>,
}
#[derive(Serialize)]
struct Selected {
    id: String,
    name: String,
    path: String,
}

fn register(state: &Files, path: PathBuf, display: Option<String>) -> Result<Selected, String> {
    let name = path
        .file_name()
        .ok_or("Missing file name")?
        .to_string_lossy()
        .into_owned();
    let shown = display.unwrap_or_else(|| name.clone());
    let mut reg = state.0.lock().map_err(|_| "File registry unavailable")?;
    if let Some((id, _)) = reg.paths.iter().find(|(_, p)| **p == path) {
        return Ok(Selected {
            id: id.clone(),
            name,
            path: shown,
        });
    }
    reg.next += 1;
    let id = reg.next.to_string();
    reg.paths.insert(id.clone(), path);
    Ok(Selected {
        id,
        name,
        path: shown,
    })
}

#[tauri::command]
fn choose_files(state: State<'_, Files>) -> Result<Vec<Selected>, String> {
    let mut out = Vec::new();
    if let Some(paths) = rfd::FileDialog::new().pick_files() {
        for p in paths.into_iter().take(MAX_FILES) {
            let path = p.canonicalize().map_err(|e| e.to_string())?;
            if !path.is_file() {
                continue;
            }
            out.push(register(&state, path, None)?);
        }
    }
    Ok(out)
}

fn scan(
    root: &Path,
    dir: &Path,
    depth: usize,
    state: &Files,
    out: &mut Vec<Selected>,
) -> Result<(), String> {
    if depth > 16 || out.len() >= MAX_FILES {
        return Ok(());
    }
    let Ok(items) = fs::read_dir(dir) else {
        return Ok(());
    };
    let mut items: Vec<_> = items.filter_map(Result::ok).collect();
    items.sort_by_key(|e| e.file_name());
    for e in items {
        if out.len() >= MAX_FILES {
            break;
        }
        let name = e.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') || matches!(name.as_str(), "node_modules" | "target" | "dist") {
            continue;
        }
        let Ok(kind) = e.file_type() else {
            continue;
        };
        let path = e.path();
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            scan(root, &path, depth + 1, state, out)?;
        } else if kind.is_file() && e.metadata().map(|m| m.len() <= MAX_BYTES).unwrap_or(false) {
            let display = path
                .strip_prefix(root)
                .unwrap_or(&path)
                .to_string_lossy()
                .into_owned();
            out.push(register(state, path, Some(display))?);
        }
    }
    Ok(())
}
#[derive(Serialize)]
struct Project {
    name: String,
    files: Vec<Selected>,
}
#[tauri::command]
fn choose_folder(state: State<'_, Files>) -> Result<Option<Project>, String> {
    let Some(root) = rfd::FileDialog::new().pick_folder() else {
        return Ok(None);
    };
    let root = root.canonicalize().map_err(|e| e.to_string())?;
    let mut files = Vec::new();
    scan(&root, &root, 0, &state, &mut files)?;
    let name = root
        .file_name()
        .unwrap_or(root.as_os_str())
        .to_string_lossy()
        .into_owned();
    state
        .0
        .lock()
        .map_err(|_| "File registry unavailable")?
        .workspace = Some(root);
    Ok(Some(Project { name, files }))
}
#[derive(Serialize)]
struct Output {
    stdout: String,
    stderr: String,
    code: Option<i32>,
    timed_out: bool,
    truncated: bool,
}
impl From<runner::RunResult> for Output {
    fn from(r: runner::RunResult) -> Self {
        Self {
            stdout: r.stdout,
            stderr: r.stderr,
            code: r.code,
            timed_out: r.timed_out,
            truncated: r.truncated,
        }
    }
}
fn workspace(state: &Files) -> Result<PathBuf, String> {
    state
        .0
        .lock()
        .map_err(|_| "File registry unavailable")?
        .workspace
        .clone()
        .ok_or_else(|| "Open a project folder first.".to_string())
}
#[tauri::command]
async fn run_command(state: State<'_, Files>, command: String) -> Result<Output, String> {
    let root = workspace(&state)?;
    tauri::async_runtime::spawn_blocking(move || runner::shell(&root, &command).map(Output::from))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn git_view(state: State<'_, Files>, view: String) -> Result<Output, String> {
    let root = workspace(&state)?;
    tauri::async_runtime::spawn_blocking(move || runner::git(&root, &view).map(Output::from))
        .await
        .map_err(|e| e.to_string())?
}

fn approved(state: &Files, id: &str) -> Result<PathBuf, String> {
    state
        .0
        .lock()
        .map_err(|_| "File registry unavailable")?
        .paths
        .get(id)
        .cloned()
        .ok_or_else(|| "File was not selected".to_string())
}
#[tauri::command]
fn read_selected(state: State<'_, Files>, id: String) -> Result<String, String> {
    let path = approved(&state, &id)?;
    let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() > MAX_BYTES {
        return Err("Not a supported text file (2 MB maximum)".into());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}
#[tauri::command]
fn save_selected(
    state: State<'_, Files>,
    id: Option<String>,
    name: String,
    text: String,
) -> Result<Option<Selected>, String> {
    if text.len() as u64 > MAX_BYTES {
        return Err("File exceeds 2 MB".into());
    }
    let path = match id {
        Some(id) => approved(&state, &id)?,
        None => {
            let safe_name = Path::new(&name)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("untitled.txt");
            let Some(path) = rfd::FileDialog::new().set_file_name(safe_name).save_file() else {
                return Ok(None);
            };
            path
        }
    };
    if let Ok(meta) = fs::symlink_metadata(&path) {
        if !meta.is_file() {
            return Err("Destination is not a regular file".into());
        }
    }
    storage::replace(&path, &text).map_err(|e| e.to_string())?;
    Ok(Some(register(&state, path, None)?))
}
#[tauri::command]
fn release_files(state: State<'_, Files>, ids: Vec<String>) -> Result<(), String> {
    let mut reg = state.0.lock().map_err(|_| "File registry unavailable")?;
    for id in ids {
        reg.paths.remove(&id);
    }
    Ok(())
}
fn main() {
    tauri::Builder::default()
        .manage(Files::default())
        .invoke_handler(tauri::generate_handler![
            choose_files,
            choose_folder,
            read_selected,
            save_selected,
            release_files,
            run_command,
            run_file,
            git_view
        ])
        .run(tauri::generate_context!())
        .expect("Rash could not start");
}

#[tauri::command]
async fn run_file(state:State<'_,Files>,id:String)->Result<Output,String>{
    let path=approved(&state,&id)?;
    tauri::async_runtime::spawn_blocking(move||runner::run_file(&path).map(Output::from)).await.map_err(|e|e.to_string())?
}
