import { useEffect, useMemo, useState } from 'react';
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
  return recipes.filter((r) => {
    const ids = Array.isArray(r.ingredientIds) ? r.ingredientIds : [];
    return selectedIds.every((id) => ids.includes(id));
  });
}

export default function KitchenPage() {
  const { isLoggedIn } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [mode, setMode] = useState<'browse' | 'admin'>('browse');
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const load = async () => {
    try {
      const [ings, recs] = await Promise.all([
        fetch('/api/ingredients').then((r) => (r.ok ? r.json() : Promise.reject())),
        fetch('/api/recipes').then((r) => (r.ok ? r.json() : Promise.reject())),
      ]);
      setIngredients(Array.isArray(ings) ? ings : []);
      setRecipes(Array.isArray(recs) ? recs : []);
    } catch {
      setIngredients([]);
      setRecipes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matched = useMemo(
    () => matchRecipes(selected, recipes),
    [selected, recipes]
  );

  const toggleSelect = (id: number) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // 去重的分类标签列表
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const ing of ingredients) set.add(ing.category || '未分类');
    return [...set];
  }, [ingredients]);

  // 按选中分类筛选食材
  const filteredIngredients = useMemo(() => {
    if (!activeCategory) return ingredients;
    return ingredients.filter((ing) => (ing.category || '未分类') === activeCategory);
  }, [ingredients, activeCategory]);

  // 按分类分组食材
  const grouped = useMemo(() => {
    const map = new Map<string, Ingredient[]>();
    for (const ing of filteredIngredients) {
      const cat = ing.category || '未分类';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(ing);
    }
    return [...map.entries()];
  }, [filteredIngredients]);

  const refresh = () => { load(); };

  return (
    <div className={styles.page}>
      <PixelNavbar showRain={false} showBack />
      <main className={styles.main}>
        {isLoggedIn && (
          <div className={styles.actionBar}>
            <button className="pixel-button" onClick={() => setMode(mode === 'browse' ? 'admin' : 'browse')}>
              {mode === 'browse' ? '管理' : '返回浏览'}
            </button>
          </div>
        )}

        {loading ? (
          <p className={styles.hint}>加载中...</p>
        ) : mode === 'admin' ? (
          <KitchenAdmin
            ingredients={ingredients}
            recipes={recipes}
            onRefresh={refresh}
          />
        ) : (
          <>
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>食材</h2>
              <div className={styles.categoryTabs}>
                <button
                  className={activeCategory === null ? `${styles.catTab} ${styles.catTabActive}` : styles.catTab}
                  onClick={() => setActiveCategory(null)}
                >
                  全部
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    className={activeCategory === cat ? `${styles.catTab} ${styles.catTabActive}` : styles.catTab}
                    onClick={() => setActiveCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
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
              <h2 className={styles.sectionTitle}>匹配的菜谱（{selected.length === 0 ? 0 : matched.length}）</h2>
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
                      {Array.isArray(r.tags) && r.tags.length > 0 && (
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
          </>
        )}
      </main>
    </div>
  );
}
