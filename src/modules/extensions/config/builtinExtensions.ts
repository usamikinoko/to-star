import type { ExtensionItem } from "../types/extension.types";

const tool = (id: string, name: string, description: string, content: string): ExtensionItem => ({
  id,
  name,
  description,
  content,
  createdAt: 0,
  updatedAt: 0,
});

export const BUILTIN_TOOLS: ExtensionItem[] = [
  tool(
    "run_pwsh",
    "执行 PowerShell",
    "在会话目录中用本地 PowerShell 执行命令并返回输出。可用于查看时间、处理文件和运行脚本。",
    "参数\ncommand: string，要执行的 PowerShell 命令（必填）\ntimeout_ms: integer，超时毫秒数，默认 60000，最大 300000",
  ),
  tool(
    "web_search",
    "网页搜索",
    "使用 Tavily 搜索互联网网页，返回标题、链接和摘要。适合查询最新信息、资料和事实。",
    "参数\nquery: string，搜索关键词或问题（必填）\nmax_results: integer，返回结果数量 1-10，默认 5\nsearch_depth: basic | advanced，搜索深度，默认 basic\n环境变量\nTAVILY_API_KEY",
  ),
  tool(
    "spawn_subagent",
    "委派子 Agent",
    "将复杂任务中可独立完成的子任务委派给子 Agent，由主 Agent 负责规划与整合。",
    "参数\nname: string，子 Agent 名称或职责，例如 调研员、代码审查员\ntask: string，清晰的子任务说明（必填）\n需在设置中启用 Multi-Agent 编排。",
  ),
  tool(
    "list_files",
    "查看目录",
    "列出会话目录内的文件与子目录，路径为相对会话目录的路径。",
    "参数\npath: string，相对目录路径，默认当前目录\nrecursive: boolean，是否递归列出子目录",
  ),
  tool(
    "read_file",
    "读取文件",
    "读取会话目录内的文本文件，可指定行范围。",
    "参数\npath: string，相对文件路径（必填）\nstart_line: integer，起始行，从 1 开始\nend_line: integer，结束行（含）",
  ),
  tool(
    "write_file",
    "写入文件",
    "在会话目录内创建或覆盖文件，自动创建父目录。",
    "参数\npath: string，相对文件路径（必填）\ncontent: string，完整文件内容（必填）",
  ),
  tool(
    "edit_file",
    "编辑文件",
    "在会话目录内的文本文件中替换指定文本。",
    "参数\npath: string，相对文件路径（必填）\nold_text: string，要查找并替换的原文本（必填）\nnew_text: string，替换后的文本（必填）\nreplace_all: boolean，是否替换全部匹配项，默认仅第一处",
  ),
  tool(
    "mkdir",
    "创建目录",
    "在会话目录内创建目录。",
    "参数\npath: string，相对目录路径（必填）",
  ),
  tool(
    "move_path",
    "移动路径",
    "在会话目录内移动或重命名文件或目录。",
    "参数\nfrom: string，源相对路径（必填）\nto: string，目标相对路径（必填）",
  ),
  tool(
    "copy_path",
    "复制路径",
    "在会话目录内复制文件或目录。",
    "参数\nfrom: string，源相对路径（必填）\nto: string，目标相对路径（必填）",
  ),
  tool(
    "delete_path",
    "删除路径",
    "删除会话目录内的文件或目录。",
    "参数\npath: string，相对路径（必填）",
  ),
];
