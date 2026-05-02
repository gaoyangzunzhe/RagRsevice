# RagRsevice

<p align="center">
	<img src="img/%E6%9E%B6%E6%9E%84.png" alt="RagRsevice 项目架构图" width="100%" />
</p>

**RagRsevice** 是一个把 **Django 用户服务**、**FastAPI 网关** 和 **Vue 前端** 组合起来的 RAG 聊天项目。它把登录注册、个人资料、会话持久化、向量检索、重排、流式对话和 Redis 缓存都串在了一起，适合做一个完整的 AI 应用样板。

## 项目亮点

- Django 负责用户注册、登录、刷新 token 和资料管理。
- FastAPI 负责用户代理、会话管理、RAG 检索、流式回复和消息存储。
- Vue 前端负责登录、用户中心、会话列表和聊天对话。
- MySQL 保存用户、会话和消息。
- Redis 用于限流和检索缓存。
- Chroma 用于向量检索，支持文档切片、召回和重排。
- 模型调用使用 OpenAI-compatible API 封装，便于切换不同厂商。

## 架构说明

项目的请求链路大致如下：

1. 用户先在前端登录。
2. 前端把登录请求发给 FastAPI 的用户代理接口。
3. FastAPI 再转发给 Django 用户服务。
4. 登录成功后，前端进入聊天页并恢复会话。
5. 用户发送问题后，FastAPI 先做会话归属校验，再做检索、重排和模型生成。
6. 回答以流式方式返回前端，同时保存到 MySQL。

更详细的架构图可以直接看上面的封面图。

## 项目结构

- `backend/`：FastAPI 网关，负责对话、RAG 检索、会话存储、Redis 限流和缓存
- `DjangoUserService/`：Django 用户服务，负责注册、登录、刷新令牌和个人资料
- `frontend/`：Vue 3 前端，负责登录、会话列表、聊天对话和检索结果展示
- `img/`：项目架构图和效果图

## 技术栈

- 前端：Vue 3、Vite、TypeScript
- 网关：FastAPI、Uvicorn
- 用户服务：Django、Django REST Framework、SimpleJWT
- 数据库：MySQL、SQLAlchemy、PyMySQL
- 缓存：Redis
- 向量库：Chroma
- 检索增强：LangChain、Reranker
- 模型调用：OpenAI-compatible API

## 功能列表

- 登录、注册、刷新 token
- 用户中心资料修改
- 会话列表、会话切换、删除会话
- 流式聊天回复
- 文档检索、重排和答案生成
- 会话消息持久化
- Redis 限流和检索缓存

## 效果展示

### 聊天界面

<p align="center">
	<img src="img/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE%202026-05-03%20035543.png" alt="聊天界面效果图" width="100%" />
</p>

### 用户中心

<p align="center">
	<img src="img/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE%202026-05-03%20040212.png" alt="用户中心效果图" width="100%" />
</p>

## 运行前准备

1. 安装 Python、Node.js、npm 和 MySQL。
2. 启动 Redis，默认地址为 `127.0.0.1:6379`。
3. 配置好 Django 用户服务、FastAPI 网关和前端所需的环境变量。

## 环境变量

仓库里提供了三份示例文件，分别对应：

- `backend/.env.example`
- `DjangoUserService/UserService/.env.example`
- `frontend/.env.example`

你可以先复制它们，再按自己的本地环境改成真实的 `.env` 文件。

### `backend/.env`

后端会自动读取 `backend/.env`，常用配置包括：

- `DJANGO_USER_SERVICE_BASE_URL`
- `AI_API_KEY`
- `AI_BASE_URL`
- `AI_MODEL`
- `SESSION_DB_HOST`
- `SESSION_DB_PORT`
- `SESSION_DB_NAME`
- `SESSION_DB_USER`
- `SESSION_DB_PASSWORD`
- `REDIS_URL`
- `FRONTEND_ORIGINS`
- `EMBEDDING_API_KEY`
- `EMBEDDING_BASE_URL`
- `EMBEDDING_MODEL`

说明：

- `AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL` 是通用配置名，当前默认兼容 DeepSeek。
- 如果你还在用旧变量名，也可以继续用 `DEEPSEEK_API_KEY`、`DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL`。

### `frontend/.env`

前端可选配置：

- `VITE_API_BASE_URL`
- `VITE_API_PROXY_TARGET`

默认情况下，Vite 会把 `/api` 代理到 `http://127.0.0.1:8001`。

## 启动顺序

推荐按下面顺序启动：

### 1. 启动 Django 用户服务

进入 `DjangoUserService/UserService` 目录后执行：

```bash
python manage.py runserver 127.0.0.1:8000
```

说明：

- 用户注册、登录、刷新和个人资料接口都由这个服务提供。
- FastAPI 网关会通过 `/api/auth` 路径代理到这里。

### 2. 启动 FastAPI 网关

在项目根目录执行：

```bash
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8001 --reload
```

说明：

- 网关默认使用 8001 端口，避免和 Django 的 8000 冲突。
- 启动时会初始化会话数据库表。
- `/users` 负责用户代理，`/chat` 负责会话与对话，`/knowledge` 负责 RAG 检索。

### 3. 启动 Vue 前端

进入 `frontend` 目录后执行：

```bash
npm install
npm run dev
```

说明：

- 前端默认运行在 `http://localhost:5173`
- 页面会通过 Vite 代理把 `/api` 请求转发到 FastAPI 网关。

## 常用接口

- Django 用户服务：注册、登录、刷新、我的资料
- FastAPI 用户代理：`/users/register`、`/users/login`、`/users/refresh`、`/users/me`
- FastAPI 会话：`/chat/sessions`、`/chat/sessions/{id}`、`/chat/sessions/{id}/turns`
- FastAPI 检索：`/knowledge/retrieve`

## 其他说明

- 检索结果会先经过向量检索和重排，再交给模型生成答案。
- 聊天消息会保存到 MySQL 的 `chat_sessions` 和 `chat_messages` 表中。
- Redis 用于限流和检索缓存。
- 如果要重新索引 `raw_docs`，可以运行后端脚本目录里的索引脚本。

## 建议的调试顺序

1. 先确认 Django 用户服务能正常登录。
2. 再确认 FastAPI 网关能访问 `/users` 和 `/chat` 接口。
3. 最后打开前端验证登录、会话保存和检索回答。
