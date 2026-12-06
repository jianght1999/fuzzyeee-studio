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

  const request = async (url: string, method: 'POST' | 'DELETE', body: Record<string, unknown>) => {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return res.ok;
  };

  const addIngredient = async () => {
    if (!ingName.trim()) return;
    const ok = await request('/api/ingredients', 'POST', authBody({ name: ingName.trim(), category: ingCategory.trim(), image: ingImage.trim() }));
    if (!ok) return;
    setIngName(''); setIngCategory(''); setIngImage('');
    onRefresh();
  };

  const deleteIngredient = async (id: number) => {
    const ok = await request(`/api/ingredients/${id}`, 'DELETE', { token: token || '' });
    if (ok) onRefresh();
  };

  const addRecipe = async () => {
    if (!recName.trim()) return;
    const tags = recTags.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    const ok = await request('/api/recipes', 'POST', authBody({ name: recName.trim(), steps: recSteps, image: recImage.trim(), tags, ingredientIds: recIngredientIds }));
    if (!ok) return;
    setRecName(''); setRecSteps(''); setRecImage(''); setRecTags(''); setRecIngredientIds([]);
    onRefresh();
  };

  const deleteRecipe = async (id: number) => {
    const ok = await request(`/api/recipes/${id}`, 'DELETE', { token: token || '' });
    if (ok) onRefresh();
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
