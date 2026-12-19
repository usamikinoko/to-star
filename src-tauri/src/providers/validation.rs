use super::capabilities::thinking_levels_for_model;
use crate::storage::models::{ModelConfig, ProviderInput};
use std::collections::HashSet;

pub fn validate_provider_id(id: &str) -> Result<(), String> {
    let valid = !id.is_empty()
        && id.len() <= 64
        && id.chars().all(|ch| ch.is_ascii_lowercase() || ch == '-')
        && !id.starts_with('-')
        && !id.ends_with('-')
        && !id.contains("--");

    if valid {
        Ok(())
    } else {
        Err("Provider ID 仅支持小写字母，并使用单个短横杠连接".to_string())
    }
}

pub fn validate_base_url(base_url: &str) -> Result<String, String> {
    let trimmed = base_url.trim().trim_end_matches('/');

    if trimmed.is_empty() {
        return Err("API 地址不能为空".to_string());
    }

    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        return Err("API 地址必须以 http:// 或 https:// 开头".to_string());
    }

    Ok(trimmed.to_string())
}

pub fn validate_models(models: &[ModelConfig]) -> Result<(), String> {
    let mut seen = HashSet::new();

    for model in models {
        let id = model.id.trim();

        if id.is_empty() {
            return Err("模型 ID 不能为空".to_string());
        }

        if !seen.insert(id.to_string()) {
            return Err(format!("模型 ID 重复：{id}"));
        }

        if model.display_name.trim().is_empty() {
            return Err("模型显示名称不能为空".to_string());
        }

        if model.context_window == 0 {
            return Err(format!("模型 {id} 的上下文窗口必须大于 0"));
        }

        if model.max_output_tokens == 0 {
            return Err(format!("模型 {id} 的最大输出 Token 必须大于 0"));
        }

        if model.max_output_tokens > model.context_window {
            return Err(format!("模型 {id} 的最大输出 Token 不能大于上下文窗口"));
        }
    }

    Ok(())
}

pub fn normalize_provider_input(input: ProviderInput) -> Result<ProviderInput, String> {
    let id = input.id.trim().to_string();
    let name = input.name.trim().to_string();
    let base_url = validate_base_url(&input.base_url)?;
    let api_key = input.api_key.trim().to_string();
    let models = input
        .models
        .into_iter()
        .map(|model| {
            let id = model.id.trim().to_string();

            ModelConfig {
                id: id.clone(),
                display_name: model.display_name.trim().to_string(),
                context_window: model.context_window,
                max_output_tokens: model.max_output_tokens,
                thinking_levels: thinking_levels_for_model(input.protocol, &id),
            }
        })
        .collect::<Vec<_>>();

    validate_provider_id(&id)?;

    if name.is_empty() {
        return Err("提供商名称不能为空".to_string());
    }

    validate_models(&models)?;

    Ok(ProviderInput {
        id,
        name,
        protocol: input.protocol,
        base_url,
        api_key,
        models,
    })
}
