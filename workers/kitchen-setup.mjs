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
