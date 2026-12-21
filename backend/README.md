# LittleU 后端学习指南

这是适合逐步学习 FastAPI 的轻量工程，保留原有示例接口。暂未接入数据库、登录或真实 Agent；类图修改不会保存到服务端。

## 目录与职责

```text
backend/
├── app/
│   ├── main.py               # 创建应用、加载配置、注册路由
│   ├── api/
│   │   ├── router.py         # 汇总路由，统一使用 /api 前缀
│   │   └── routes/
│   │       ├── health.py     # 健康检查
│   │       └── diagrams.py   # 类图接口
│   ├── core/config.py        # 环境变量与 .env 配置
│   ├── schemas/              # Pydantic 响应数据模型
│   ├── agent/                # 独立的 Agent 模块
│   │   ├── __init__.py       # 对外导出 run_agent
│   │   └── runner.py         # Agent 执行入口（待实现）
│   └── services/diagrams.py  # 示例类图业务逻辑
├── tests/test_api.py         # 接口、配置与示例隔离性测试
├── .env.example             # 配置示例
├── main.py                  # 兼容旧启动命令的入口
├── pytest.ini
├── requirements.txt         # 运行依赖
└── requirements-dev.txt     # 运行依赖 + 测试依赖
```

原先已有的 `app/requirements.txt` 保留；统一使用 **backend 根目录**的依赖文件。配置也统一读取 `backend/.env`，不会读取 `app/.env`。

## 安装与启动

以下命令在 `project/LittleU/backend` 执行，使用 Python 3.10+：

```powershell
# 已有 .venv 时跳过创建
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements-dev.txt

# 可选：需要自定义配置时，复制并编辑；已有 .env 时直接编辑它
Copy-Item .env.example .env

.venv/Scripts/python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

仅运行服务可改为安装 `requirements.txt`。显式使用虚拟环境解释器，无需激活环境。旧命令 `python -m uvicorn main:app --reload` 仍能使用。

启动后访问：

- http://127.0.0.1:8000/docs：Swagger 交互文档，可以直接执行请求。
- http://127.0.0.1:8000/redoc：另一种接口文档。
- http://127.0.0.1:8000/api/health：返回 `{"status":"ok","name":"LittleU"}`。
- http://127.0.0.1:8000/api/diagram：返回 Reader、Loan、Book 示例，格式兼容现有前端。

前端 Vite 已将 `/api` 代理到 `127.0.0.1:8000`。本地 Mock 助手仍在前端运行。

## 配置

`app/core/config.py` 使用 pydantic-settings。优先级：显式传入的设置 > 系统环境变量 > `backend/.env` > 代码默认值。`.env` 使用 UTF-8，路径以代码文件位置为基准。

目前提供 `LITTLEU_APP_NAME`，用于 API 文档标题，默认 `LittleU API`。健康检查中的产品名称仍为 `LittleU`。监听地址和端口由 Uvicorn 命令参数指定。

`.env` 已被 Git 忽略，示例文件可以提交。修改配置后建议重启服务。

## 一次请求如何经过这些文件

以 `GET /api/diagram` 为例：

1. Uvicorn 导入 `app/main.py`，通过 `create_app()` 创建 FastAPI 应用。
2. 应用挂载 `api/router.py`，路由前缀 `/api` 和接口路径 `/diagram` 组成完整地址。
3. `api/routes/diagrams.py` 接收请求，调用 `services/diagrams.py`。
4. Service 创建一份新的示例数据，通过 `schemas/diagram.py` 的模型校验并返回。
5. FastAPI 根据 `response_model` 校验、序列化响应，同时生成 OpenAPI 文档。

路由负责 HTTP 层，Service 负责业务，Schema 负责数据结构。这里保留的是旧版 API 的 nodes/edges 结构，并非前端 YAML 文件模型。

当前只有 GET 接口，所以尚未增加请求体模型。以后新增 POST 时，可以在 schemas 中定义请求模型，让 FastAPI 自动处理请求校验与 422 响应。添加数据库时再引入数据库连接与持久化层。

## 测试

在 backend 目录执行：

```powershell
.venv/Scripts/python.exe -m pytest -q
```

测试使用 TestClient 在进程内发送请求，无需先启动 Uvicorn。覆盖接口返回格式、示例数据的独立性、OpenAPI 响应模型、环境变量配置、404/405，以及旧入口兼容性。不会访问数据库或外部模型服务。

## Agent 模块

`app/agent/` 与 `services/` 同级，负责后续的提示词组织、模型调用、工具执行与方案生成。`services/` 负责产品业务，例如检查权限、加载图稿、协调保存。

当前只建立模块骨架，没有新增 HTTP 接口，也没有接入真实模型。前端 Agent Mock 继续独立运行。调用占位入口会明确抛出 `NotImplementedError`，不会返回伪造的成功结果。

后续实现 `runner.py` 后，可以在异步路由或 Service 中调用：

```python
from app.agent import run_agent

# 在 async def 函数中使用：
# reply = await run_agent("给 Book 类增加 author 属性")
```

`run_agent` 暂时约定文本输入和文本输出；实际接入类图方案时再设计结构化数据模型。与 HTTP 接口有关的请求、响应模型仍放在 `schemas/`。Agent 内部不依赖 FastAPI 的 Request 或 HTTPException，便于独立调用和测试。

代码增长后再按需增加 `prompts.py`、`client.py`、`tools/`，目前无需创建空文件。后续如果需要权限或数据库协调，再通过 Service 调用 Agent。

## 建议学习顺序

先从 `/docs` 发起请求，再沿着上面的调用过程阅读代码。接着可以尝试增加一个 POST 接口，学习 Pydantic 请求模型与 422 校验；随后学习 `Depends` 依赖注入、`HTTPException` 错误处理、数据库和真实 Agent 接入。每增加一项能力，都给它补上对应接口测试。
