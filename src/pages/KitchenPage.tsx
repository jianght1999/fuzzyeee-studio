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
  const [viewingRecipe, setViewingRecipe] = useState<Recipe | null>(null);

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

  // 未选标签时不呈现任何食材
  const filteredIngredients = useMemo(() => {
    if (!activeCategory) return [];
    return ingredients.filter((ing) => (ing.category || '未分类') === activeCategory);
  }, [ingredients, activeCategory]);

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
              <div className={styles.ingredientArea}>
                <div className={styles.ingredientMain}>
                  <div className={styles.categoryTabs}>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        className={activeCategory === cat ? `${styles.catTab} ${styles.catTabActive}` : styles.catTab}
                        onClick={() => setActiveCategory(activeCategory === cat ? null : cat)}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  {activeCategory ? (
                    <div className={styles.ingredientGrid}>
                      {filteredIngredients.map((ing) => (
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
                  ) : (
                    <p className={styles.hint}>点选标签查看食材</p>
                  )}
                </div>
                <div className={styles.selectedPanel}>
                  <div className={styles.selectedTitle}>已选食材（{selected.length}）</div>
                  {selected.length === 0 ? (
                    <p className={styles.hint}>还没选食材</p>
                  ) : (
                    <div className={styles.selectedList}>
                      {selected.map((id) => {
                        const ing = ingredients.find((i) => i.id === id);
                        return ing ? (
                          <button key={id} className={styles.selectedChip} onClick={() => toggleSelect(id)}>
                            {ing.name} ✕
                          </button>
                        ) : null;
                      })}
                    </div>
                  )}
                </div>
              </div>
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
                    <div key={r.id} className={styles.recipe} onClick={() => setViewingRecipe(r)}>
                      {r.image && <img src={r.image} alt={r.name} className={styles.recipeImg} />}
                      <h3 className={styles.recipeName}>{r.name}</h3>
                      {Array.isArray(r.tags) && r.tags.length > 0 && (
                        <div className={styles.tagRow}>
                          {r.tags.map((t) => <span key={t} className={styles.tag}>{t}</span>)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {viewingRecipe && (
        <div className={styles.recipeModalBackdrop} onClick={() => setViewingRecipe(null)}>
          <div className={styles.recipeModal} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.recipeName}>{viewingRecipe.name}</h3>
            {Array.isArray(viewingRecipe.tags) && viewingRecipe.tags.length > 0 && (
              <div className={styles.tagRow}>
                {viewingRecipe.tags.map((t) => <span key={t} className={styles.tag}>{t}</span>)}
              </div>
            )}
            <p className={styles.recipeSteps}>{viewingRecipe.steps || '（暂无做法）'}</p>
            <button className="pixel-button" onClick={() => setViewingRecipe(null)}>关闭</button>
          </div>
        </div>
      )}
    </div>
  );
}
