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
  if (!name || !name.trim()) return c.json({ error: 'name required' }, 400);
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  const id = await db.upsertIngredient({ name, category: category || '', image: image || '' });
  return c.json({ success: true, id });
});

kitchen.put('/ingredients/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: 'invalid id' }, 400);
  const { token, name, category, image } = await c.req.json<{ token: string; name: string; category?: string; image?: string }>();
  if (!name || !name.trim()) return c.json({ error: 'name required' }, 400);
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  await db.upsertIngredient({ id, name, category: category || '', image: image || '' });
  return c.json({ success: true });
});

kitchen.delete('/ingredients/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: 'invalid id' }, 400);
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
  if (!name || !name.trim()) return c.json({ error: 'name required' }, 400);
  if (!Array.isArray(ingredientIds) || ingredientIds.length === 0) return c.json({ error: 'at least one ingredient required' }, 400);
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  const id = await db.upsertRecipe({ name, steps, image: image || '', tags: JSON.stringify(tags || []), ingredientIds: ingredientIds || [] });
  return c.json({ success: true, id });
});

kitchen.put('/recipes/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: 'invalid id' }, 400);
  const { token, name, steps, image, tags, ingredientIds } = await c.req.json<{ token: string; name: string; steps: string; image?: string; tags?: string[]; ingredientIds?: number[] }>();
  if (!name || !name.trim()) return c.json({ error: 'name required' }, 400);
  if (!Array.isArray(ingredientIds) || ingredientIds.length === 0) return c.json({ error: 'at least one ingredient required' }, 400);
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  await db.upsertRecipe({ id, name, steps, image: image || '', tags: JSON.stringify(tags || []), ingredientIds: ingredientIds || [] });
  return c.json({ success: true });
});

kitchen.delete('/recipes/:id', async (c) => {
  const db = new DB(c.env);
  await ensureTokensLoaded(db);
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: 'invalid id' }, 400);
  const { token } = await c.req.json<{ token: string }>();
  if (!validateToken(token)) return c.json({ error: 'not authenticated' }, 403);
  await db.deleteRecipe(id);
  return c.json({ success: true });
});

export { kitchen };
