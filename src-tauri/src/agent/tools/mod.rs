pub mod files;
pub mod paths;
pub mod shell;

use crate::agent::models::ToolCall;
use serde_json::{Value, json};
use tokio::sync::watch;

pub struct ToolDef {
    pub name: &'static str,
    pub label: &'static str,
    pub description: &'static str,
    pub parameters: Value,
}

fn empty_object() -> Value {
    json!({ "type": "object", "properties": {}, "additionalProperties": false })
}

pub fn definitions() -> Vec<ToolDef> {
    vec![
        ToolDef {
            name: "run_pwsh",
            label: "执行 PowerShell",
            description: "在会话目录中用本地 PowerShell 执行命令并返回输出。可用于查看时间、处理文件和运行脚本。",
            parameters: json!({
                "type": "object",
                "properties": {
                    "command": { "type": "string", "description": "要执行的 PowerShell 命令" },
                    "timeout_ms": { "type": "integer", "description": "超时毫秒数，默认 60000，最大 300000" }
                },
                "required": ["command"],
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "list_files",
            label: "查看目录",
            description: "列出会话目录内的文件与子目录，路径为相对会话目录的路径。",
            parameters: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "相对目录路径，默认当前目录" },
                    "recursive": { "type": "boolean", "description": "是否递归列出子目录" }
                },
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "read_file",
            label: "读取文件",
            description: "读取会话目录内的文本文件，可指定行范围。",
            parameters: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "相对文件路径" },
                    "start_line": { "type": "integer", "description": "起始行，从 1 开始" },
                    "end_line": { "type": "integer", "description": "结束行（含）" }
                },
                "required": ["path"],
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "write_file",
            label: "写入文件",
            description: "在会话目录内创建或覆盖文件，自动创建父目录。",
            parameters: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "相对文件路径" },
                    "content": { "type": "string", "description": "完整文件内容" }
                },
                "required": ["path", "content"],
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "edit_file",
            label: "编辑文件",
            description: "在会话目录内的文本文件中替换指定文本。",
            parameters: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "相对文件路径" },
                    "old_text": { "type": "string", "description": "要查找并替换的原文本" },
                    "new_text": { "type": "string", "description": "替换后的文本" },
                    "replace_all": { "type": "boolean", "description": "是否替换全部匹配项，默认仅第一处" }
                },
                "required": ["path", "old_text", "new_text"],
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "mkdir",
            label: "创建目录",
            description: "在会话目录内创建目录。",
            parameters: json!({
                "type": "object",
                "properties": { "path": { "type": "string", "description": "相对目录路径" } },
                "required": ["path"],
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "move_path",
            label: "移动路径",
            description: "在会话目录内移动或重命名文件/目录。",
            parameters: json!({
                "type": "object",
                "properties": {
                    "from": { "type": "string", "description": "源相对路径" },
                    "to": { "type": "string", "description": "目标相对路径" }
                },
                "required": ["from", "to"],
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "copy_path",
            label: "复制路径",
            description: "在会话目录内复制文件/目录。",
            parameters: json!({
                "type": "object",
                "properties": {
                    "from": { "type": "string", "description": "源相对路径" },
                    "to": { "type": "string", "description": "目标相对路径" }
                },
                "required": ["from", "to"],
                "additionalProperties": false
            }),
        },
        ToolDef {
            name: "delete_path",
            label: "删除路径",
            description: "删除会话目录内的文件或目录。",
            parameters: json!({
                "type": "object",
                "properties": { "path": { "type": "string", "description": "相对路径" } },
                "required": ["path"],
                "additionalProperties": false
            }),
        },
    ]
}

pub fn label_of(name: &str) -> String {
    definitions()
        .into_iter()
        .find(|item| item.name == name)
        .map(|item| item.label.to_string())
        .unwrap_or_else(|| name.to_string())
}

pub fn call_arguments(call: &ToolCall) -> Value {
    serde_json::from_str::<Value>(&call.arguments).unwrap_or_else(|_| empty_object())
}

pub async fn execute(
    call: &ToolCall,
    workspace: &str,
    stop: &watch::Receiver<bool>,
) -> (bool, String) {
    let root = match paths::root_of(workspace) {
        Ok(root) => root,
        Err(error) => return (false, error),
    };
    let args = call_arguments(call);

    if call.name == "run_pwsh" {
        return shell::run_pwsh_with_stop(&root, &args, stop)
            .unwrap_or_else(|error| (false, error));
    }

    let result = match call.name.as_str() {
        "list_files" => files::list_files(&root, &args),
        "read_file" => files::read_file(&root, &args),
        "write_file" => files::write_file(&root, &args),
        "edit_file" => files::edit_file(&root, &args),
        "mkdir" => files::mkdir(&root, &args),
        "move_path" => files::move_path(&root, &args),
        "copy_path" => files::copy_path(&root, &args),
        "delete_path" => files::delete_path(&root, &args),
        other => Err(format!("未知工具：{other}")),
    };

    match result {
        Ok(output) => (true, output),
        Err(error) => (false, error),
    }
}
