export interface Env {
  DB_URL: string;
}

export interface NoteRow {
  slug: string;
  category: string;
  title: string;
  content: string;
  parent_slug: string | null;
  sort_order: number;
  updated_at: number;
}

export interface SettingRow {
  key: string;
  value: string;
}

export interface RecentRow {
  path: string;
  title: string;
  category: string;
  time: number;
}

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
