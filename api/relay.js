/* Vercel 用の入口。中身は Cloudflare 用と同じ chukei/worker.js を使う。
   Vercel の Settings → Environment Variables に ANTHROPIC_API_KEY と PASS を入れる（このファイルには書かない） */
import relay from '../chukei/worker.js';

export default { fetch: req => relay.fetch(req, process.env) };
