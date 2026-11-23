/**
 * server.js —— DeepSeek API 本地代理（零依赖，Node.js 原生实现）
 *
 * 作用：
 *   1. 隐藏你的 API Key（只保存在本机环境变量，不写进代码、不暴露给浏览器）
 *   2. 解决浏览器跨域（CORS）限制
 *   3. 前端 index.html 把请求发到 http://localhost:8787，由本文件转发给 DeepSeek
 *
 * 使用方法（API Key 通过环境变量 DEEPSEEK_API_KEY 传入，绝不写在代码里）：
 *   PowerShell：
 *     $env:DEEPSEEK_API_KEY="sk-你的key"; node server.js
 *   CMD：
 *     set DEEPSEEK_API_KEY=sk-你的key && node server.js
 *   Git Bash / macOS / Linux：
 *     DEEPSEEK_API_KEY="sk-你的key" node server.js
 */

const http = require('http');
const https = require('https');

const PORT = 8787;

// 从环境变量读取 Key（不在代码里硬编码，避免泄露到 GitHub）
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';

// 未配置 Key 时给出明确提示，但仍启动（方便前端联调，只是请求会报 401）
if (!DEEPSEEK_API_KEY) {
  console.warn('⚠️  未检测到环境变量 DEEPSEEK_API_KEY，请先设置后再启动：');
  console.warn('   PowerShell: $env:DEEPSEEK_API_KEY="sk-你的key"; node server.js');
  console.warn('   CMD:        set DEEPSEEK_API_KEY=sk-你的key && node server.js');
}

http.createServer((req, res) => {
  // 允许浏览器跨域访问
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  // 浏览器预检请求直接放行
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: '仅支持 POST 请求' }));
  }

  // 读取前端发来的请求体（含 model、messages 等）
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    // 未配置 Key 时直接返回友好错误，不转发
    if (!DEEPSEEK_API_KEY) {
      res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: '未配置 DEEPSEEK_API_KEY，请先设置环境变量后再启动' }));
    }

    // 转发给 DeepSeek
    const upstream = https.request(
      {
        hostname: 'api.deepseek.com',
        path: '/chat/completions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + DEEPSEEK_API_KEY
        }
      },
      (r) => {
        res.writeHead(r.statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
        r.pipe(res);
      }
    );

    upstream.on('error', (err) => {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '转发失败：' + err.message }));
    });

    upstream.end(body);
  });
}).listen(PORT, () => {
  console.log('========================================');
  console.log('  代理已启动：http://localhost:' + PORT);
  console.log('  API Key：' + (DEEPSEEK_API_KEY ? '已从环境变量读取 ✓' : '未设置 ✗（请先设置 DEEPSEEK_API_KEY）'));
  console.log('  请保持本窗口开启，然后浏览器打开 index.html');
  console.log('========================================');
});
