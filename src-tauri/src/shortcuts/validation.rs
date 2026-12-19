use crate::storage::models::ShortcutBindingRecord;
use std::collections::{HashMap, HashSet};

pub fn normalize_combo(raw: &str) -> Result<String, String> {
    let tokens: Vec<String> = raw
        .split('+')
        .map(|token| token.trim().to_lowercase())
        .filter(|token| !token.is_empty())
        .collect();

    if tokens.len() < 2 {
        return Err("快捷键至少需要包含一个修饰键".to_string());
    }

    let key = tokens.last().cloned().unwrap_or_default();
    let modifiers = &tokens[..tokens.len() - 1];
    let mut seen = HashSet::new();

    if key.len() > 32 || key.chars().any(char::is_whitespace) {
        return Err("快捷键格式无效".to_string());
    }

    for modifier in modifiers {
        if !matches!(modifier.as_str(), "ctrl" | "alt" | "shift" | "meta") {
            return Err(format!("不支持的修饰键：{modifier}"));
        }

        if !seen.insert(modifier.clone()) {
            return Err("快捷键修饰键重复".to_string());
        }
    }

    if seen.contains(&key) {
        return Err("快捷键格式无效".to_string());
    }

    Ok(tokens.join("+"))
}

pub fn validate_bindings(
    bindings: &[ShortcutBindingRecord],
) -> Result<Vec<(String, String)>, String> {
    let mut ids = HashSet::new();
    let mut combo_owners: HashMap<String, String> = HashMap::new();
    let mut normalized = Vec::with_capacity(bindings.len());

    for binding in bindings {
        let id = binding.id.trim().to_string();

        if id.is_empty() {
            return Err("快捷键标识不能为空".to_string());
        }

        if !ids.insert(id.clone()) {
            return Err("快捷键标识重复".to_string());
        }

        let combo = normalize_combo(&binding.combo)?;

        if let Some(owner) = combo_owners.get(&combo) {
            return Err(format!("快捷键冲突：{owner} 与 {id} 使用相同组合"));
        }

        combo_owners.insert(combo.clone(), id.clone());
        normalized.push((id, combo));
    }

    Ok(normalized)
}
