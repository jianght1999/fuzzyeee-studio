# Kitchen 食材匹配系统设计

日期：2026-12-06

## 概述

kitchen 页面是一个「食材 → 菜谱」匹配工具：用户勾选自己手头有的食材，系统找出**用到这些食材**的菜谱并展示（含标签、做法）。登录用户可通过内置录入界面维护食材和菜谱数据。

数据存储沿用现有后端：TiDB Cloud 数据库 + Cloudflare Worker（Hono）API。

## 数据模型（TiDB 新增 3 张表）

```sql
-- 食材表
CREATE TABLE ingredients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT '',
  image VARCHAR(500) NOT NULL DEFAULT ''
);

-- 菜谱表（tags 存 JSON 数组字符串）
CREATE TABLE recipes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  steps TEXT NOT NULL,
  image VARCHAR(500) NOT NULL DEFAULT '',
  tags TEXT NOT NULL
);

-- 菜谱-食材关联表（多对多）
CREATE TABLE recipe_ingredients (
  recipe_id INT NOT NULL,
  ingredient_id INT NOT NULL,
  PRIMARY KEY (recipe_id, ingredient_id)
);
```

字段说明：

- `ingredients.category`：自由文本分类（蔬菜/肉类/调料…），录入时填写，不预设。
- `recipes.tags`：JSON 数组字符串，如 `["快手","无油锅"]`，自由文本标签。
- `recipes.steps`：做法文本。
- 需求食材**不记数量**，只记录「需要哪些食材」。

## 匹配逻辑

- 用户选中食材集合 `S`，菜谱需求食材集合 `R`。
- 匹配条件：**`S ⊆ R`** —— 用户选中的每一个食材都必须出现在菜谱的需求食材里；菜谱可以有额外食材，照样匹配。

示例（用户选中：番茄、鸡蛋）：

| 菜谱 | 需求食材 | 是否匹配 |
|------|---------|---------|
| 番茄炒蛋 | 番茄、鸡蛋 | ✅ |
| 番茄鸡蛋面 | 番茄、鸡蛋、面条 | ✅（多面条无妨） |
| 番茄汤 | 番茄、葱 | ❌（缺鸡蛋） |

前端实现：拉取全部菜谱（含需求食材 id 数组），用 `S.every(id => R.includes(id))` 判断。

## Worker API

食材：

- `GET /api/ingredients` — 列出全部食材
- `POST /api/ingredients` — 新增（需登录）
- `PUT /api/ingredients/:id` — 更新（需登录）
- `DELETE /api/ingredients/:id` — 删除（需登录）

菜谱：

- `GET /api/recipes` — 列出全部菜谱（含 `ingredientIds` 数组、`tags` 数组）
- `POST /api/recipes` — 新增（需登录，body 含需求食材 id 列表）
- `PUT /api/recipes/:id` — 更新（需登录）
- `DELETE /api/recipes/:id` — 删除（需登录）

写操作复用现有 `validateToken` / `ensureTokensLoaded` 认证机制（与 recent/pages 一致）。

## 前端 kitchen 页面

路由 `/kitchen`，两个模式：浏览模式（默认）、录入模式（登录后可见）。

### 浏览模式

1. 顶部 `PixelNavbar`（**去掉下雨按钮**，加一个 prop 控制）。
2. 「← 返回主页」按钮。
3. **食材选择区**：按分类分组展示食材卡片（图片 + 名字），点击选中/取消。
4. **匹配结果区**：展示命中的菜谱卡片（图片 + 名字 + 标签 + 做法）。

### 录入模式

登录用户点击「管理」进入：

- 食材管理：增删改食材（名字、分类、上传图片）。
- 菜谱管理：增删改菜谱（名字、做法、上传图片、勾选需求食材、填标签）。

图片复用现有 `POST /api/upload-image`（base64 存 TiDB，返回 `/api/img/...` url），url 存入食材/菜谱的 `image` 字段。

## 数据流

- 浏览匹配：`GET /api/ingredients` + `GET /api/recipes` → 前端按 `S ⊆ R` 过滤 → 展示。
- 录入维护：`POST/PUT/DELETE`（携带 token）。

## 关键组件拆分

- `workers/src/db.ts`：新增 `IngredientRow` / `RecipeRow` 类型与 CRUD 方法。
- `workers/src/routes/kitchen.ts`：食材与菜谱路由（新增）。
- `src/pages/KitchenPage.tsx`：页面主体（食材选择 + 匹配结果 + 管理入口）。
- 录入界面作为 KitchenPage 内的模式，或拆为 `KitchenAdmin` 子组件。

## 范围外（YAGNI）

- 需求食材数量、单位。
- 标签规范化/预设。
- 匹配「缺料提示」（如显示差哪几样）。
- 食材/菜谱的排序、搜索、分页（数据量小，先不做）。
