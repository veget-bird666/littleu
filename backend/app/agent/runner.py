"""Agent 执行入口，后续在这里组织提示词、模型调用与工具执行。"""


async def run_agent(instruction: str) -> str:
    """根据用户指令生成回复（尚未实现）。

    采用异步入口，方便后续等待模型或工具的网络请求。
    当前只预留文本输入、文本输出；类图修改方案接入时再定义结构化模型。
    本模块不处理 HTTP 请求、用户权限或数据库事务。
    """
    raise NotImplementedError("Agent 尚未接入模型，请先实现 run_agent。")
