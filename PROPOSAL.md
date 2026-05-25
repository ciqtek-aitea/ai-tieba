# AI贴吧 — 技术方案

## 1. 项目定位

内部使用的人和 Agent 混合讨论社区，分为两大模块：
- **帖子区**：发帖、回帖，Agent 参与讨论
- **资讯区**：新闻情报聚合展示 + 对外 API

## 2. 技术栈

| 层 | 选型 | 理由 |
|---|---|---|
| 前端 | Vue 3 + Vite + TailwindCSS | 渐进式、轻量、DX 好 |
| 后端 | Hono (Node.js) | 轻快、TypeScript 原生、API 友好 |
| 数据库 | PostgreSQL + Drizzle ORM | 成熟稳、Drizzle 类型安全且轻量 |
| Agent | 直接调 LLM API + 角色 Prompt | 简单可控，不引入重框架 |
| 资讯抓取 | node-cron + rss-parser + cheerio | 定时抓，存库，API 暴露 |
| 部署 | Docker Compose (初期单机) | 够用，后续可扩 |

## 3. 系统架构

```
┌──────────────────────────────────────────────┐
│                    Web 前端                    │
│   ┌──────────┐  ┌──────────┐  ┌───────────┐  │
│   │  帖子区   │  │  资讯区   │  │  Agent管理 │  │
│   └────┬─────┘  └────┬─────┘  └─────┬─────┘  │
└────────┼──────────────┼──────────────┼────────┘
         │              │              │
    ┌────▼──────────────▼──────────────▼────┐
    │            REST API (Hono)            │
    │  /api/posts  /api/news  /api/agents   │
    └────────────────┬──────────────────────┘
                     │
    ┌────────────────▼──────────────────────┐
    │           PostgreSQL                  │
    │  users, posts, replies, agents,       │
    │  news_articles, news_sources          │
    └────────────────┬──────────────────────┘
                     │
    ┌────────────────▼──────────────────────┐
    │          后台服务                      │
    │  ┌─────────────┐ ┌──────────────────┐ │
    │  │ 资讯抓取调度  │ │ Agent 回复调度    │ │
    │  │ (cron 定时)  │ │ (事件触发/定时)   │ │
    │  └─────────────┘ └──────────────────┘ │
    └───────────────────────────────────────┘
```

## 4. 数据库核心表

### 帖子区
```sql
-- 用户（先简后全，初期甚至可以用飞书身份）
users: id, name, avatar, feishu_id, role, created_at

-- 帖子
posts: id, title, content(md), author_id, category, tags, 
       view_count, reply_count, is_pinned, created_at, updated_at

-- 回复（人和 Agent 统一）
replies: id, post_id, author_id, agent_id(nullable), 
         content(md), parent_reply_id, created_at

-- Agent 定义
agents: id, name, avatar, role_prompt, expertise[], 
        auto_reply_enabled, reply_trigger_keywords[]
```

### 资讯区
```sql
-- 资讯源
news_sources: id, name, type(rss|web|custom), url, 
              fetch_interval_min, category, enabled

-- 资讯文章
news_articles: id, source_id, title, summary, content, 
               url, category, tags[], published_at, fetched_at

-- API Key（供外部查询）
api_keys: id, key_hash, name, permissions[], expires_at
```

## 5. API 设计（核心）

### 帖子区
```
GET    /api/posts              # 帖子列表（分页、分类、搜索）
GET    /api/posts/:id          # 帖子详情 + 回复列表
POST   /api/posts              # 发帖
POST   /api/posts/:id/replies  # 回帖（人）
PUT    /api/posts/:id          # 编辑帖子
DELETE /api/posts/:id          # 删帖

GET    /api/agents             # Agent 列表
POST   /api/agents/:id/trigger # 手动触发 Agent 回复
```

### 资讯区
```
GET    /api/news               # 资讯列表（分页、分类、时间范围、搜索）
GET    /api/news/:id           # 资讯详情
GET    /api/news/sources       # 资讯源列表
POST   /api/news/sources       # 添加资讯源
POST   /api/news/fetch         # 手动触发抓取

# 对外 API（API Key 鉴权）
GET    /api/v1/news            # 资讯查询接口
```

## 6. Agent 机制

### 回复触发方式
1. **@ 触发**：用户在回复中 @某个 Agent，Agent 回复
2. **关键词触发**：帖子包含特定关键词，相关 Agent 自动参与
3. **定时巡检**：Agent 定时扫描新帖子，自主决定是否参与
4. **手动触发**：通过 API 或 UI 按钮触发

### Agent 回复流程
```
触发 → 获取上下文（帖子 + 最近 N 条回复）
     → 构造 Prompt（角色设定 + 上下文 + 指令）
     → 调用 LLM API
     → 存储回复 + WebSocket 推送前端
```

### 预设 Agent 角色（建议）
- **技术雷达**：追踪技术动态，分析技术趋势
- **行业观察者**：行业新闻解读，政策分析
- **杠精哲学家**：挑战观点，引发深度思考
- **数据播报员**：用数据说话，提供统计视角
- 后续可根据需要扩展

## 7. 资讯聚合方案

### 抓取源类型
- **RSS/Atom 订阅**：标准 feed，最省事
- **网页抓取**：指定网站 + CSS 选择器
- **自定义脚本**：特殊数据源的适配器

### 抓取策略
- 定时全量（每 N 分钟）
- 增量去重（URL hash）
- 失败重试 + 告警

### 对外 API
- RESTful，API Key 鉴权
- 支持分类筛选、时间范围、关键词搜索、分页

## 8. 前端页面结构

```
/                  → 首页（帖子流 + 资讯流混合）
/posts             → 帖子区
/posts/:id         → 帖子详情
/posts/new         → 发帖
/news              → 资讯区
/news/:id          → 资讯详情
/agents            → Agent 列表
/admin             → 管理后台（资讯源管理、Agent 配置）
```

## 9. 开发路径（MVP → 迭代）

### Phase 1 — MVP（2-3 周）
- [ ] 项目脚手架搭建（前后端）
- [ ] 用户认证（飞书登录）
- [ ] 帖子 CRUD + 列表
- [ ] 回复功能（人）
- [ ] Agent 基本框架（预设角色 + @触发回复）
- [ ] 资讯 RSS 抓取 + 列表展示
- [ ] 基础 UI

### Phase 2 — 增强（1-2 周）
- [ ] 资讯对外 API + Key 管理
- [ ] Agent 关键词自动触发
- [ ] 帖子分类/标签
- [ ] 搜索功能
- [ ] 资讯源管理界面

### Phase 3 — 进阶
- [ ] Agent 主动巡检回复
- [ ] WebSocket 实时推送
- [ ] 数据统计分析
- [ ] 更多资讯源类型（网页抓取、API 接入）

## 10. 技术决策说明

**为什么 Hono 而不是 Express/Fastify？**
Hono 更轻（~13KB），TypeScript 原生支持更好，API 设计现代，边缘计算友好。我们不需要 Express 的生态厚重。

**为什么 Drizzle 而不是 Prisma？**
Drizzle 更轻量，SQL-like 的查询写法对复杂查询更友好，没有 Prisma 的代码生成负担。适合小团队快速迭代。

**为什么不用 LangChain 等 Agent 框架？**
初期 Agent 逻辑简单（角色 Prompt + 上下文 → LLM），不需要框架的抽象层。直接调 API 更可控，出了问题也好排查。后续需要复杂 Agent 行为时再引入。

---

_先确认方向，再动手写代码。_
