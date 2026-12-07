import { useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

interface Ingredient { id: number; name: string; category: string; image: string; }
interface Recipe { id: number; name: string; steps: string; image: string; tags: string[]; ingredientIds: number[]; }

interface Props {
  ingredients: Ingredient[];
  recipes: Recipe[];
  onRefresh: () => void;
}

// 按拼音首字母排序
function byPinyin<T extends { name: string }>(arr: T[]): T[] {
  return [...arr].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

export default function KitchenAdmin({ ingredients, recipes, onRefresh }: Props) {
  const { token } = useAuth();

  const [ingName, setIngName] = useState('');
  const [ingCategory, setIngCategory] = useState('');
  const [ingImage, setIngImage] = useState('');
  const [editingIngredientId, setEditingIngredientId] = useState<number | null>(null);

  const [recName, setRecName] = useState('');
  const [recSteps, setRecSteps] = useState('');
  const [recImage, setRecImage] = useState('');
  const [recTags, setRecTags] = useState('');
  const [recIngredientIds, setRecIngredientIds] = useState<number[]>([]);
  const [editingRecipeId, setEditingRecipeId] = useState<number | null>(null);

  // 食材列表的分类筛选（无"全部"，默认不展示）
  const [ingredientListFilter, setIngredientListFilter] = useState<string | null>(null);
  // 需求食材勾选的分类筛选（有"全部"）
  const [recipeIngredientFilter, setRecipeIngredientFilter] = useState<string | null>(null);

  const sortedIngredients = useMemo(() => byPinyin(ingredients), [ingredients]);
  const sortedRecipes = useMemo(() => byPinyin(recipes), [recipes]);

  const ingredientCategories = useMemo(() => {
    const set = new Set<string>();
    for (const ing of sortedIngredients) set.add(ing.category || '未分类');
    return [...set];
  }, [sortedIngredients]);

  // 食材列表：选中分类才展示
  const listFilteredIngredients = useMemo(() => {
    if (!ingredientListFilter) return [];
    return sortedIngredients.filter((ing) => (ing.category || '未分类') === ingredientListFilter);
  }, [sortedIngredients, ingredientListFilter]);

  // 需求食材勾选：null = 全部
  const recipeFilteredIngredients = useMemo(() => {
    if (!recipeIngredientFilter) return sortedIngredients;
    return sortedIngredients.filter((ing) => (ing.category || '未分类') === recipeIngredientFilter);
  }, [sortedIngredients, recipeIngredientFilter]);

  const authBody = (extra: Record<string, unknown>) => ({ token: token || '', ...extra });

  const request = async (url: string, method: 'POST' | 'PUT' | 'DELETE', body: Record<string, unknown>) => {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return res.ok;
  };

  // ===== 食材 =====
  const resetIngredientForm = () => {
    setIngName(''); setIngCategory(''); setIngImage(''); setEditingIngredientId(null);
  };

  const startEditIngredient = (ing: Ingredient) => {
    setEditingIngredientId(ing.id);
    setIngName(ing.name);
    setIngCategory(ing.category);
    setIngImage(ing.image);
  };

  const saveIngredient = async () => {
    if (!ingName.trim()) return;
    const body = authBody({ name: ingName.trim(), category: ingCategory.trim(), image: ingImage.trim() });
    const ok = editingIngredientId
      ? await request(`/api/ingredients/${editingIngredientId}`, 'PUT', body)
      : await request('/api/ingredients', 'POST', body);
    if (!ok) return;
    resetIngredientForm();
    onRefresh();
  };

  const deleteIngredient = async (id: number) => {
    const ok = await request(`/api/ingredients/${id}`, 'DELETE', { token: token || '' });
    if (ok) onRefresh();
  };

  // ===== 菜谱 =====
  const resetRecipeForm = () => {
    setRecName(''); setRecSteps(''); setRecImage(''); setRecTags(''); setRecIngredientIds([]); setEditingRecipeId(null);
  };

  const startEditRecipe = (r: Recipe) => {
    setEditingRecipeId(r.id);
    setRecName(r.name);
    setRecSteps(r.steps);
    setRecImage(r.image);
    setRecTags(Array.isArray(r.tags) ? r.tags.join(',') : '');
    setRecIngredientIds(Array.isArray(r.ingredientIds) ? r.ingredientIds : []);
  };

  const saveRecipe = async () => {
    if (!recName.trim()) return;
    if (recIngredientIds.length === 0) return;
    const tags = recTags.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    const body = authBody({ name: recName.trim(), steps: recSteps, image: recImage.trim(), tags, ingredientIds: recIngredientIds });
    const ok = editingRecipeId
      ? await request(`/api/recipes/${editingRecipeId}`, 'PUT', body)
      : await request('/api/recipes', 'POST', body);
    if (!ok) return;
    resetRecipeForm();
    onRefresh();
  };

  const deleteRecipe = async (id: number) => {
    const ok = await request(`/api/recipes/${id}`, 'DELETE', { token: token || '' });
    if (ok) onRefresh();
  };

  const toggleRecipeIngredient = (id: number) => {
    setRecIngredientIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const chipBtn: React.CSSProperties = { border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-text-dim)' };

  return (
    <div style={{ fontFamily: 'var(--font-pixel)' }}>
      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: 16, color: 'var(--color-highlight)', marginBottom: 12 }}>
          {editingIngredientId ? '编辑食材' : '添加食材'}
        </h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <input placeholder="名字" value={ingName} onChange={(e) => setIngName(e.target.value)} />
          <input placeholder="分类" value={ingCategory} onChange={(e) => setIngCategory(e.target.value)} />
          <input placeholder="图片 url" value={ingImage} onChange={(e) => setIngImage(e.target.value)} />
          <button className="pixel-button" onClick={saveIngredient}>
            {editingIngredientId ? '保存修改' : '添加食材'}
          </button>
          {editingIngredientId && (
            <button className="pixel-button" onClick={resetIngredientForm}>取消</button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          {ingredientCategories.map((cat) => (
            <button
              key={cat}
              className={ingredientListFilter === cat ? 'pixel-button pixel-button--active' : 'pixel-button'}
              onClick={() => setIngredientListFilter(ingredientListFilter === cat ? null : cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {listFilteredIngredients.map((ing) => (
            <span key={ing.id} style={{ border: '2px solid var(--color-border)', padding: '4px 8px', display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
              {ing.name}
              <button onClick={() => startEditIngredient(ing)} title="编辑" style={chipBtn}>✎</button>
              <button onClick={() => deleteIngredient(ing.id)} title="删除" style={chipBtn}>✕</button>
            </span>
          ))}
        </div>
      </section>

      <section>
        <h2 style={{ fontSize: 16, color: 'var(--color-highlight)', marginBottom: 12 }}>
          {editingRecipeId ? '编辑菜谱' : '添加菜谱'}
        </h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <input placeholder="菜谱名" value={recName} onChange={(e) => setRecName(e.target.value)} />
          <input placeholder="图片 url" value={recImage} onChange={(e) => setRecImage(e.target.value)} />
          <input placeholder="标签（逗号分隔）" value={recTags} onChange={(e) => setRecTags(e.target.value)} />
        </div>
        <textarea placeholder="做法" value={recSteps} onChange={(e) => setRecSteps(e.target.value)} rows={4} style={{ width: '100%', marginBottom: 12, fontFamily: 'var(--font-pixel)', fontSize: 11 }} />
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'var(--color-text-dim)', marginBottom: 6 }}>需求食材（勾选，至少一个）</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            <button
              className={recipeIngredientFilter === null ? 'pixel-button pixel-button--active' : 'pixel-button'}
              onClick={() => setRecipeIngredientFilter(null)}
            >
              全部
            </button>
            {ingredientCategories.map((cat) => (
              <button
                key={cat}
                className={recipeIngredientFilter === cat ? 'pixel-button pixel-button--active' : 'pixel-button'}
                onClick={() => setRecipeIngredientFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {recipeFilteredIngredients.map((ing) => (
              <label key={ing.id} style={{ fontSize: 11, display: 'inline-flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={recIngredientIds.includes(ing.id)} onChange={() => toggleRecipeIngredient(ing.id)} />
                {ing.name}
              </label>
            ))}
          </div>
        </div>
        <button className="pixel-button" onClick={saveRecipe}>
          {editingRecipeId ? '保存修改' : '添加菜谱'}
        </button>
        {editingRecipeId && (
          <button className="pixel-button" style={{ marginLeft: 8 }} onClick={resetRecipeForm}>取消</button>
        )}
        <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {sortedRecipes.map((r) => (
            <span key={r.id} style={{ border: '2px solid var(--color-border)', padding: '4px 8px', display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
              {r.name}
              <button onClick={() => startEditRecipe(r)} title="编辑" style={chipBtn}>✎</button>
              <button onClick={() => deleteRecipe(r.id)} title="删除" style={chipBtn}>✕</button>
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
