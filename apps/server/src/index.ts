import express from 'express';
import cors from 'cors';
import { env, has } from './env.js';
import { router } from './routes.js';
import { zero } from './services/zero.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) =>
  res.json({
    ok: true,
    // which capabilities are live vs. mocked — drives honest demo narration
    live: {
      anthropic: has.anthropic(),
      transcribe: has.transcribe(),
      zero: zero.available(), // scrape via Zero.xyz capability marketplace
      nexla: has.nexla(), // normalize
      pomerium: has.pomerium(), // publish gate
    },
  }),
);

app.use('/api', router);

app.listen(env.port, () => {
  console.log(`\n  creo server → http://localhost:${env.port}`);
  console.log(`  fixtures mode: ${env.useFixtures ? 'ON (forced)' : 'off'}`);
  console.log(
    `  anthropic: ${has.anthropic() ? 'live' : 'mock'} | ` +
      `zero: ${zero.available() ? 'cli' : 'fixture'} | ` +
      `nexla: ${has.nexla() ? 'live' : 'local'} | ` +
      `pomerium: ${has.pomerium() ? 'live' : 'mock gate'}\n`,
  );
});
