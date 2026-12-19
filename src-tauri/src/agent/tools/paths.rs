use std::fs;
use std::path::{Component, Path, PathBuf};

pub fn check_relative(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();

    if trimmed.is_empty() {
        return Err("路径不能为空".to_string());
    }

    let path = Path::new(trimmed);

    if path.is_absolute() {
        return Err("仅支持会话目录内的相对路径".to_string());
    }

    let mut clean = PathBuf::new();

    for component in path.components() {
        match component {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err("路径不能跳出会话目录".to_string());
            }
        }
    }

    if clean.as_os_str().is_empty() {
        return Err("路径无效".to_string());
    }

    Ok(clean)
}

pub fn root_of(workspace: &str) -> Result<PathBuf, String> {
    let root = fs::canonicalize(workspace).map_err(|error| format!("会话目录不可用：{error}"))?;

    if !root.is_dir() {
        return Err("会话目录不存在".to_string());
    }

    Ok(root)
}

fn ensure_inside(root: &Path, path: &Path) -> Result<(), String> {
    let real = fs::canonicalize(path).map_err(|error| format!("路径不可用：{error}"))?;

    if !real.starts_with(root) {
        return Err("路径不能跳出会话目录".to_string());
    }

    Ok(())
}

pub fn existing(root: &Path, raw: &str) -> Result<PathBuf, String> {
    let clean = check_relative(raw)?;
    let path = root.join(&clean);

    if !path.exists() {
        return Err(format!("路径不存在：{}", clean.to_string_lossy()));
    }

    ensure_inside(root, &path)?;
    fs::canonicalize(path).map_err(|error| format!("路径不可用：{error}"))
}

pub fn target(root: &Path, raw: &str) -> Result<PathBuf, String> {
    let clean = check_relative(raw)?;
    let path = root.join(&clean);

    if path.exists() {
        ensure_inside(root, &path)?;
        return fs::canonicalize(path).map_err(|error| format!("路径不可用：{error}"));
    }

    let mut parent = path.parent();

    while let Some(current) = parent {
        if current.exists() {
            ensure_inside(root, current)?;
            break;
        }

        parent = current.parent();
    }

    Ok(path)
}

pub fn is_session_file(root: &Path, path: &Path, _raw: &str) -> bool {
    path.parent().map(|parent| parent == root).unwrap_or(false)
        && path
            .file_name()
            .and_then(|name| name.to_str())
            .map(|name| name.eq_ignore_ascii_case("session.json"))
            .unwrap_or(false)
}

pub fn display_relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}
