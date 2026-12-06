# Kitchen 食材匹配系统实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 kitchen 页面：勾选食材 → 匹配包含这些食材的菜谱（含标签/做法）→ 展示；登录后可录入维护食材和菜谱。

**Architecture:** 数据存现有 TiDB Cloud 数据库（新增 3 张表），通过现有 Cloudflare Worker（Hono）暴露 `/api/ingredients`、`/api/recipes` 增删查接口；前端 KitchenPage 拉取数据，纯前端做 `S ⊆ R` 子集匹配。

**Tech Stack:** TiDB Cloud（`@tidbcloud/serverless` + HTTP API）、Hono、React 19、TypeScript、CSS Modules。

**验证方式说明：** 本项目无单元测试框架。所有任务用「类型检查 + 构建」验证（前端 `npm run build`、后端 `npx tsc --noEmit`），功能在部署后手动验证。

---

## 文件结构

后端（workers/）：
- `workers/kitchen-setup.mjs`（新）— 一次性建表脚本
- `workers/src/types.ts`（改）— 加 `IngredientRow`、`RecipeRow` 类型
- `workers/src/db.ts`（改）— 加食材/菜谱 CRUD 方法
- `workers/src/routes/kitchen.ts`（新）— 食材/菜谱路由
- `workers/src/index.ts`（改）— 挂载 kitchen 路由

前端（src/）：
- `src/pages/KitchenPage.tsx`（重写）— 页面主体（数据加载、匹配、浏览/录入切换）
- `src/pages/KitchenPage.module.css`（改）— 样式
- `src/pages/KitchenAdmin.tsx`（新）— 录入界面（食材/菜谱管理）
- `src/components/PixelNavbar/PixelNavbar.tsx`（改）— 加 `showRain` prop
- `src/pages/KitchenPage.tsx`（改）— 加返回主页按钮

---

## Task 1: 建表脚本

**Files:**
- Create: `workers/kitchen-setup.mjs`

- [ ] **Step 1: 写建表脚本**

创建 `workers/kitchen-setup.mjs`（参照 `setup.mjs` 的 TiDB 连接方式）：

```js
import { connect } from '@tidbcloud/serverless';

// TiDB 连接配置，运行前先设置环境变量（与 setup.mjs 一致）：
//   set TIDB_HOST=xxx  TIDB_USER=xxx  TIDB_PASS=xxx  TIDB_DB=test
const TIDB_CONFIG = {
  host: process.env.TIDB_HOST || 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',
  port: process.env.TIDB_PORT || '4000',
  username: process.env.TIDB_USER || 'root',
  password: process.env.TIDB_PASS || '',
  database: process.env.TIDB_DB || 'test',
};

if (!TIDB_CONFIG.password) {
  console.error('请设置环境变量 TIDB_PASS');
  process.exit(1);
}

const url = `mysql://${encodeURIComponent(TIDB_CONFIG.username)}:${encodeURIComponent(TIDB_CONFIG.password)}@${TIDB_CONFIG.host}:${TIDB_CONFIG.port}/${TIDB_CONFIG.database}?ssl={"rejectUnauthorized":true}`;

async function main() {
  console.log('🔗 连接 TiDB Cloud...');
  const conn = connect({ url });
  console.log('✅ 已连接\n');

  console.log('📋 创建 kitchen 表结构...');

  await conn.execute(`CREATE TABLE IF NOT EXISTS ingredients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT '',
    image VARCHAR(500) NOT NULL DEFAULT ''
  )`);

  await conn.execute(`CREATE TABLE IF NOT EXISTS recipes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    steps TEXT NOT NULL,
    image VARCHAR(500) NOT NULL DEFAULT '',
    tags TEXT NOT NULL
  )`);

  await conn.execute(`CREATE TABLE IF NOT EXISTS recipe_ingredients (
    recipe_id INT NOT NULL,
    ingredient_id INT NOT NULL,
    PRIMARY KEY (recipe_id, ingredient_id)
  )`);

  console.log('✅ kitchen 表结构创建完成');
}

main().catch(err => {
  console.error('❌ 失败:', err);
  process.exit(1);
});
```

- [ ] **Step 2: 运行建表**

Run:
```bash
cd /d/MyProject/blog/.worktrees/pixel-notes/workers
node kitchen-setup.mjs
```
（需先设置 `TIDB_PASS` 等环境变量，值从 `workers/.dev.vars` 里的 `DB_URL` 解析，或询问用户。）

Expected: 输出「✅ kitchen 表结构创建完成」，无报错。

- [ ] **Step 3: Commit**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add workers/kitchen-setup.mjs
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: 添加 kitchen 建表脚本"
```

---

## Task 2: 后端类型与 DB 方法

**Files:**
- Modify: `workers/src/types.ts`
- Modify: `workers/src/db.ts`

- [ ] **Step 1: 加类型定义**

在 `workers/src/types.ts` 末尾追加：

```ts
export interface IngredientRow {
  id: number;
  name: string;
  category: string;
  image: string;
}

export interface RecipeRow {
  id: number;
  name: string;
  steps: string;
  image: string;
  tags: string; // JSON 数组字符串
}

export interface RecipeIngredientRow {
  recipe_id: number;
  ingredient_id: number;
}
```

- [ ] **Step 2: 加 DB 方法**

在 `workers/src/db.ts` 的 `DB` 类末尾（`deleteRecent` 方法之后、`}` 之前）追加食材/菜谱方法：

```ts
  // ===== kitchen：食材 =====
  async getIngredients(): Promise<IngredientRow[]> {
    return this.query<IngredientRow>('SELECT id, name, category, image FROM ingredients ORDER BY category ASC, id ASC');
  }

  async upsertIngredient(i: { id?: number; name: string; category: string; image: string }): Promise<number> {
    if (i.id) {
      await this.query('UPDATE ingredients SET name = ?, category = ?, image = ? WHERE id = ?', [i.name, i.category, i.image, i.id]);
      return i.id;
    }
    await this.query('INSERT INTO ingredients (name, category, image) VALUES (?, ?, ?)', [i.name, i.category, i.image]);
    const rows = await this.query<{ id: number }>('SELECT LAST_INSERT_ID() AS id');
    return rows[0]?.id ?? 0;
  }

  async deleteIngredient(id: number): Promise<void> {
    await this.query('DELETE FROM recipe_ingredients WHERE ingredient_id = ?', [id]);
    await this.query('DELETE FROM ingredients WHERE id = ?', [id]);
  }

  // ===== kitchen：菜谱 =====
  async getRecipes(): Promise<RecipeRow[]> {
    return this.query<RecipeRow>('SELECT id, name, steps, image, tags FROM recipes ORDER BY id ASC');
  }

  async getRecipeIngredients(): Promise<RecipeIngredientRow[]> {
    return this.query<RecipeIngredientRow>('SELECT recipe_id, ingredient_id FROM recipe_ingredients');
  }

  async upsertRecipe(r: { id?: number; name: string; steps: string; image: string; tags: string; ingredientIds: number[] }): Promise<number> {
    let recipeId = r.id;
    if (recipeId) {
      await this.query('UPDATE recipes SET name = ?, steps = ?, image = ?, tags = ? WHERE id = ?', [r.name, r.steps, r.image, r.tags, recipeId]);
    } else {
      await this.query('INSERT INTO recipes (name, steps, image, tags) VALUES (?, ?, ?, ?)', [r.name, r.steps, r.image, r.tags]);
      const rows = await this.query<{ id: number }>('SELECT LAST_INSERT_ID() AS id');
      recipeId = rows[0]?.id ?? 0;
    }
    // 重建关联
    await this.query('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [recipeId]);
    for (const iid of r.ingredientIds) {
      await this.query('INSERT INTO recipe_ingredients (recipe_id, ingredient_id) VALUES (?, ?)', [recipeId, iid]);
    }
    return recipeId;
  }

  async deleteRecipe(id: number): Promise<void> {
    await this.query('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [id]);
    await this.query('DELETE FROM recipes WHERE id = ?', [id]);
  }
```

注意：`db.ts` 顶部需确认已 import `IngredientRow, RecipeRow, RecipeIngredientRow`。修改第 1 行 import：

```ts
import type { Env, NoteRow, SettingRow, RecentRow, IngredientRow, RecipeRow, RecipeIngredientRow } from './types';
```

- [ ] **Step 3: 类型检查**

Run: `cd /d/MyProject/blog/.worktrees/pixel-notes/workers && npx tsc --noEmit`
Expected: 无错误输出。

- [ ] **Step 4: Commit**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add workers/src/types.ts workers/src/db.ts
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: 添加 kitchen 食材/菜谱 DB 方法"
```

---

## Task 3: kitchen API 路由

**Files:**
- Create: `workers/src/routes/kitchen.ts`
- Modify: `workers/src/index.ts`

- [ ] **Step 1: 写路由**

创建 `workers/src/routes/kitchen.ts`（参照 `routes/recent.ts` 的认证模式）：

```ts
import { Hono } from 'hono';
import { DB } from '../db';
import { validateToken, ensureTokensLoaded } from '../auth';
import type { Env } from '../types';

const kitchen = new Hono<{ Bindings: Env }>();

// ===== 食材 =====
kitchen.get('/ingredients', async (c) => {
  const db = new DB(c.env);
  const rows = await db.getIngredients();
  return c.json(rows);
});

kitchen.post('/ingredients', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const { token, name, category, image } = await c.req.json<{ token: string; name: string; category?: string; image?: string }>();
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  const id = await db.upsertIngredient({ name, category: category || '', image: image || '' });
  return c.json({ success: true, id });
});

kitchen.put('/ingredients/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  const { token, name, category, image } = await c.req.json<{ token: string; name: string; category?: string; image?: string }>();
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  await db.upsertIngredient({ id, name, category: category || '', image: image || '' });
  return c.json({ success: true });
});

kitchen.delete('/ingredients/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  const { token } = await c.req.json<{ token: string }>();
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  await db.deleteIngredient(id);
  return c.json({ success: true });
});

// ===== 菜谱 =====
kitchen.get('/recipes', async (c) => {
  const db = new DB(c.env);
  const [recipes, rels] = await Promise.all([db.getRecipes(), db.getRecipeIngredients()]);
  const list = recipes.map(r => {
    const ingredientIds = rels.filter(x => x.recipe_id === r.id).map(x => x.ingredient_id);
    let tags: string[] = [];
    try { tags = JSON.parse(r.tags || '[]'); } catch { tags = []; }
    return { id: r.id, name: r.name, steps: r.steps, image: r.image, tags, ingredientIds };
  });
  return c.json(list);
});

kitchen.post('/recipes', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const { token, name, steps, image, tags, ingredientIds } = await c.req.json<{ token: string; name: string; steps: string; image?: string; tags?: string[]; ingredientIds?: number[] }>();
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  const id = await db.upsertRecipe({ name, steps, image: image || '', tags: JSON.stringify(tags || []), ingredientIds: ingredientIds || [] });
  return c.json({ success: true, id });
});

kitchen.put('/recipes/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  const { token, name, steps, image, tags, ingredientIds } = await c.req.json<{ token: string; name: string; steps: string; image?: string; tags?: string[]; ingredientIds?: number[] }>();
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  await db.upsertRecipe({ id, name, steps, image: image || '', tags: JSON.stringify(tags || []), ingredientIds: ingredientIds || [] });
  return c.json({ success: true });
});

kitchen.delete('/recipes/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  const { token } = await c.req.json<{ token: string }>();
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  await db.deleteRecipe(id);
  return c.json({ success: true });
});

export { kitchen };
```

- [ ] **Step 2: 挂载路由**

在 `workers/src/index.ts` 里，加 import 和 app.route：

```ts
import { kitchen } from './routes/kitchen';
// ... 在 app.route('/api', images) 之后加：
app.route('/api', kitchen);
```

- [ ] **Step 3: 类型检查**

Run: `cd /d/MyProject/blog/.worktrees/pixel-notes/workers && npx tsc --noEmit`
Expected: 无错误输出。

- [ ] **Step 4: Commit**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add workers/src/routes/kitchen.ts workers/src/index.ts
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: 添加 kitchen 食材/菜谱 API 路由"
```

---

## Task 4: 前端数据层与匹配函数

**Files:**
- Modify: `src/pages/KitchenPage.tsx`（先只写数据加载 + 类型 + 匹配函数，UI 在 Task 5 补）

- [ ] **Step 1: 定义类型和匹配函数**

重写 `src/pages/KitchenPage.tsx` 顶部（先放类型 + 匹配纯函数，UI 骨架下一步补）：

```tsx
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import PixelNavbar from '../components/PixelNavbar/PixelNavbar';
import KitchenAdmin from './KitchenAdmin';
import styles from './KitchenPage.module.css';

interface Ingredient {
  id: number;
  name: string;
  category: string;
  image: string;
}

interface Recipe {
  id: number;
  name: string;
  steps: string;
  image: string;
  tags: string[];
  ingredientIds: number[];
}

// 匹配：用户选中食材 S，菜谱需求食材 R，S ⊆ R 才匹配（菜谱可有额外食材）
function matchRecipes(selectedIds: number[], recipes: Recipe[]): Recipe[] {
  return recipes.filter((r) => selectedIds.every((id) => r.ingredientIds.includes(id)));
}
```

- [ ] **Step 2: 数据加载**

在组件内加数据加载逻辑（组件函数体完整版见 Task 5，此处先建一个可编译的最小组件）：

```tsx
export default function KitchenPage() {
  const { isLoggedIn } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [mode, setMode] = useState<'browse' | 'admin'>('browse');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/ingredients').then((r) => r.json()),
      fetch('/api/recipes').then((r) => r.json()),
    ])
      .then(([ings, recs]) => {
        setIngredients(Array.isArray(ings) ? ings : []);
        setRecipes(Array.isArray(recs) ? recs : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const matched = useMemo(
    () => matchRecipes(selected, recipes),
    [selected, recipes]
  );

  return null; // Task 5 替换为真实 UI
}
```

- [ ] **Step 3: 类型检查**

Run: `npm --prefix /d/MyProject/blog/.worktrees/pixel-notes run build`
Expected: 构建通过（此时返回 null，页面空白但可编译）。

- [ ] **Step 4: Commit**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add src/pages/KitchenPage.tsx
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: kitchen 数据加载与匹配函数"
```

---

## Task 5: 浏览模式 UI（食材选择 + 匹配结果）

**Files:**
- Modify: `src/pages/KitchenPage.tsx`
- Modify: `src/pages/KitchenPage.module.css`

- [ ] **Step 1: 写组件 UI**

替换 `KitchenPage.tsx` 中 `return null;` 为完整 UI：

```tsx
  const toggleSelect = (id: number) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // 按分类分组食材
  const grouped = useMemo(() => {
    const map = new Map<string, Ingredient[]>();
    for (const ing of ingredients) {
      const cat = ing.category || '未分类';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(ing);
    }
    return [...map.entries()];
  }, [ingredients]);

  return (
    <div className={styles.page}>
      <PixelNavbar showRain={false} />
      <div className={styles.topBar}>
        <Link to="/" className={styles.backLink} title="返回主页">◀</Link>
        <h1 className={styles.heading}>kitchen</h1>
        {isLoggedIn && (
          <button className="pixel-button" onClick={() => setMode(mode === 'browse' ? 'admin' : 'browse')}>
            {mode === 'browse' ? '管理' : '浏览'}
          </button>
        )}
      </div>

      {mode === 'admin' ? (
        <KitchenAdmin
          ingredients={ingredients}
          recipes={recipes}
          onRefresh={() => {
            fetch('/api/ingredients').then((r) => r.json()).then(setIngredients);
            fetch('/api/recipes').then((r) => r.json()).then(setRecipes);
          }}
        />
      ) : (
        <main className={styles.main}>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>食材</h2>
            {grouped.map(([cat, list]) => (
              <div key={cat} className={styles.group}>
                <div className={styles.groupLabel}>{cat}</div>
                <div className={styles.ingredientGrid}>
                  {list.map((ing) => (
                    <button
                      key={ing.id}
                      className={selected.includes(ing.id) ? `${styles.ingredient} ${styles.selected}` : styles.ingredient}
                      onClick={() => toggleSelect(ing.id)}
                    >
                      {ing.image ? (
                        <img src={ing.image} alt={ing.name} className={styles.ingImg} />
                      ) : (
                        <span className={styles.ingPlaceholder}>🍴</span>
                      )}
                      <span className={styles.ingName}>{ing.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>匹配的菜谱（{matched.length}）</h2>
            {selected.length === 0 ? (
              <p className={styles.hint}>先在上方勾选你手头的食材</p>
            ) : matched.length === 0 ? (
              <p className={styles.hint}>没有完全包含这些食材的菜谱</p>
            ) : (
              <div className={styles.recipeGrid}>
                {matched.map((r) => (
                  <div key={r.id} className={styles.recipe}>
                    {r.image && <img src={r.image} alt={r.name} className={styles.recipeImg} />}
                    <h3 className={styles.recipeName}>{r.name}</h3>
                    {r.tags.length > 0 && (
                      <div className={styles.tagRow}>
                        {r.tags.map((t) => <span key={t} className={styles.tag}>{t}</span>)}
                      </div>
                    )}
                    <p className={styles.recipeSteps}>{r.steps}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
```

- [ ] **Step 2: 写样式**

替换 `src/pages/KitchenPage.module.css` 全部内容为：

```css
.page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.topBar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 24px;
  border-bottom: 4px solid #000;
  box-shadow: 0 4px 0 var(--color-border);
  background: var(--color-card-bg);
}

.backLink {
  font-family: var(--font-pixel);
  font-size: 18px;
  color: var(--color-highlight);
  text-decoration: none;
}

.heading {
  flex: 1;
  font-family: var(--font-pixel);
  font-size: 18px;
  color: var(--color-highlight);
  letter-spacing: 2px;
}

.main {
  flex: 1;
  padding: 24px;
  max-width: 1000px;
  margin: 0 auto;
  width: 100%;
}

.section {
  margin-bottom: 32px;
}

.sectionTitle {
  font-family: var(--font-pixel);
  font-size: 16px;
  color: var(--color-highlight);
  margin-bottom: 16px;
}

.group {
  margin-bottom: 16px;
}

.groupLabel {
  font-family: var(--font-pixel);
  font-size: 12px;
  color: var(--color-text-dim);
  margin-bottom: 8px;
}

.ingredientGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: 12px;
}

.ingredient {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 8px;
  border: 3px solid var(--color-border);
  background: var(--color-card-bg);
  cursor: pointer;
  font-family: var(--font-pixel);
}

.ingredient.selected {
  border-color: var(--color-highlight);
  box-shadow: 4px 4px 0 #000;
  transform: translate(-2px, -2px);
}

.ingImg {
  width: 48px;
  height: 48px;
  object-fit: cover;
  image-rendering: pixelated;
}

.ingPlaceholder {
  font-size: 32px;
  line-height: 48px;
}

.ingName {
  font-size: 11px;
  color: var(--color-text);
}

.hint {
  font-family: var(--font-pixel);
  font-size: 11px;
  color: var(--color-text-dim);
}

.recipeGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 20px;
}

.recipe {
  padding: 16px;
  border: 3px solid var(--color-border);
  background: var(--color-card-bg);
  box-shadow: 4px 4px 0 #000;
}

.recipeImg {
  width: 100%;
  height: 120px;
  object-fit: cover;
  image-rendering: pixelated;
  margin-bottom: 10px;
}

.recipeName {
  font-family: var(--font-pixel);
  font-size: 14px;
  color: var(--color-highlight);
  margin-bottom: 8px;
}

.tagRow {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.tag {
  font-family: var(--font-pixel);
  font-size: 10px;
  color: #000;
  background: var(--color-highlight);
  padding: 2px 8px;
}

.recipeSteps {
  font-family: var(--font-pixel);
  font-size: 11px;
  color: var(--color-text);
  line-height: 1.8;
  white-space: pre-wrap;
}
```

- [ ] **Step 3: 类型检查**

Run: `npm --prefix /d/MyProject/blog/.worktrees/pixel-notes run build`
Expected: 构建通过。

- [ ] **Step 4: Commit**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add src/pages/KitchenPage.tsx src/pages/KitchenPage.module.css
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: kitchen 浏览模式 UI"
```

---

## Task 6: 录入界面（KitchenAdmin）

**Files:**
- Create: `src/pages/KitchenAdmin.tsx`

- [ ] **Step 1: 写录入组件**

创建 `src/pages/KitchenAdmin.tsx`：

```tsx
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

interface Ingredient { id: number; name: string; category: string; image: string; }
interface Recipe { id: number; name: string; steps: string; image: string; tags: string[]; ingredientIds: number[]; }

interface Props {
  ingredients: Ingredient[];
  recipes: Recipe[];
  onRefresh: () => void;
}

export default function KitchenAdmin({ ingredients, recipes, onRefresh }: Props) {
  const { token } = useAuth();

  const [ingName, setIngName] = useState('');
  const [ingCategory, setIngCategory] = useState('');
  const [ingImage, setIngImage] = useState('');

  const [recName, setRecName] = useState('');
  const [recSteps, setRecSteps] = useState('');
  const [recImage, setRecImage] = useState('');
  const [recTags, setRecTags] = useState('');
  const [recIngredientIds, setRecIngredientIds] = useState<number[]>([]);

  const authBody = (extra: Record<string, unknown>) => ({ token: token || '', ...extra });

  const addIngredient = async () => {
    if (!ingName.trim()) return;
    await fetch('/api/ingredients', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(authBody({ name: ingName.trim(), category: ingCategory.trim(), image: ingImage.trim() })) });
    setIngName(''); setIngCategory(''); setIngImage('');
    onRefresh();
  };

  const deleteIngredient = async (id: number) => {
    await fetch(`/api/ingredients/${id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token || '' }) });
    onRefresh();
  };

  const addRecipe = async () => {
    if (!recName.trim()) return;
    const tags = recTags.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    await fetch('/api/recipes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(authBody({ name: recName.trim(), steps: recSteps, image: recImage.trim(), tags, ingredientIds: recIngredientIds })) });
    setRecName(''); setRecSteps(''); setRecImage(''); setRecTags(''); setRecIngredientIds([]);
    onRefresh();
  };

  const deleteRecipe = async (id: number) => {
    await fetch(`/api/recipes/${id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token || '' }) });
    onRefresh();
  };

  const toggleRecipeIngredient = (id: number) => {
    setRecIngredientIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto', width: '100%', fontFamily: 'var(--font-pixel)' }}>
      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: 16, color: 'var(--color-highlight)', marginBottom: 12 }}>添加食材</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <input placeholder="名字" value={ingName} onChange={(e) => setIngName(e.target.value)} />
          <input placeholder="分类" value={ingCategory} onChange={(e) => setIngCategory(e.target.value)} />
          <input placeholder="图片 url" value={ingImage} onChange={(e) => setIngImage(e.target.value)} />
          <button className="pixel-button" onClick={addIngredient}>添加食材</button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {ingredients.map((ing) => (
            <span key={ing.id} style={{ border: '2px solid var(--color-border)', padding: '4px 8px', display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
              {ing.name}
              <button onClick={() => deleteIngredient(ing.id)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-text-dim)' }}>✕</button>
            </span>
          ))}
        </div>
      </section>

      <section>
        <h2 style={{ fontSize: 16, color: 'var(--color-highlight)', marginBottom: 12 }}>添加菜谱</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <input placeholder="菜谱名" value={recName} onChange={(e) => setRecName(e.target.value)} />
          <input placeholder="图片 url" value={recImage} onChange={(e) => setRecImage(e.target.value)} />
          <input placeholder="标签（逗号分隔）" value={recTags} onChange={(e) => setRecTags(e.target.value)} />
        </div>
        <textarea placeholder="做法" value={recSteps} onChange={(e) => setRecSteps(e.target.value)} rows={4} style={{ width: '100%', marginBottom: 12, fontFamily: 'var(--font-pixel)', fontSize: 11 }} />
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'var(--color-text-dim)', marginBottom: 6 }}>需求食材（勾选）</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {ingredients.map((ing) => (
              <label key={ing.id} style={{ fontSize: 11, display: 'inline-flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={recIngredientIds.includes(ing.id)} onChange={() => toggleRecipeIngredient(ing.id)} />
                {ing.name}
              </label>
            ))}
          </div>
        </div>
        <button className="pixel-button" onClick={addRecipe}>添加菜谱</button>
        <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {recipes.map((r) => (
            <span key={r.id} style={{ border: '2px solid var(--color-border)', padding: '4px 8px', display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
              {r.name}
              <button onClick={() => deleteRecipe(r.id)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-text-dim)' }}>✕</button>
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
```

注：图片上传复用现有 `POST /api/upload-image`（formData + token），此处先提供「图片 url」输入框让用户粘贴上传后得到的 url；后续如需一键上传可再扩展。

- [ ] **Step 2: 类型检查**

Run: `npm --prefix /d/MyProject/blog/.worktrees/pixel-notes run build`
Expected: 构建通过。

- [ ] **Step 3: Commit**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add src/pages/KitchenAdmin.tsx
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: kitchen 录入界面"
```

---

## Task 7: 导航栏去掉下雨按钮（showRain prop）

**Files:**
- Modify: `src/components/PixelNavbar/PixelNavbar.tsx`

- [ ] **Step 1: 加 prop 并条件渲染**

修改 `src/components/PixelNavbar/PixelNavbar.tsx`：

1. 组件签名改为接受可选 `showRain`：

```tsx
export default function PixelNavbar({ showRain = true }: { showRain?: boolean }) {
```

2. 下雨按钮外面包条件判断（在下雨按钮的 `<button>` 前加 `{showRain && (`，在 `</button>` 后加 `)}`）：

```tsx
        {showRain && (
          <button
            className={raining ? 'pixel-button pixel-button--active' : 'pixel-button'}
            onClick={toggleRain}
            title="toggle rain"
          >
            💧
          </button>
        )}
```

- [ ] **Step 2: 类型检查**

Run: `npm --prefix /d/MyProject/blog/.worktrees/pixel-notes run build`
Expected: 构建通过。

- [ ] **Step 3: Commit**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add src/components/PixelNavbar/PixelNavbar.tsx
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: 导航栏支持隐藏下雨按钮"
```

---

## Task 8: 部署

**Files:** 无（部署步骤）

- [ ] **Step 1: 前端构建**

Run: `npm --prefix /d/MyProject/blog/.worktrees/pixel-notes run build`
Expected: 构建通过。

- [ ] **Step 2: 后端类型检查**

Run: `cd /d/MyProject/blog/.worktrees/pixel-notes/workers && npx tsc --noEmit`
Expected: 无错误。

- [ ] **Step 3: 部署后端 Worker**

Run:
```bash
/d/MyProject/blog/.worktrees/pixel-notes/workers/node_modules/.bin/wrangler deploy --config /d/MyProject/blog/.worktrees/pixel-notes/workers/wrangler.toml
```
Expected: 部署成功。

- [ ] **Step 4: 部署前端**

```bash
git -C /d/MyProject/blog/.worktrees/pixel-notes add .
git -C /d/MyProject/blog/.worktrees/pixel-notes commit -m "feat: kitchen 食材匹配系统"
git -C /d/MyProject/blog/.worktrees/pixel-notes push origin feature/pixel-notes
```
Expected: 推送成功，Cloudflare Pages 自动构建部署。

- [ ] **Step 5: 手动验证**

访问 `https://fuzzyeeestudio.cn/kitchen`，验证：食材列表展示、勾选后匹配菜谱、登录后管理入口可用。

---

## Self-Review 结论

- **Spec 覆盖**：三张表（Task 1）、DB 方法（Task 2）、API（Task 3）、匹配逻辑 S⊆R（Task 4）、浏览 UI（Task 5）、录入界面（Task 6）、去下雨按钮（Task 7）、部署（Task 8）。全部覆盖。
- **类型一致性**：`Ingredient` / `Recipe` / `ingredientIds` / `tags` 字段名在前后端一致；`matchRecipes(selectedIds, recipes)` 签名与调用一致。
- **注意**：`KitchenAdmin` 的 `KitchenPage.tsx` 引用需确保 import 路径正确（`./KitchenAdmin`）。
