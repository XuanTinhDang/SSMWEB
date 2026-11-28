const express = require('express');
const fs = require('fs');
const path = require('path');
const { port, dataMode } = require('./config/appConfig');
const apiRouter = require('./routes');
const { closeAll } = require('./db');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use('/api', apiRouter);

// Production: the built web (SSM-APS/dist) is served by the API on the same port.
const webDir = path.resolve(__dirname, '..', 'SSM-APS', 'dist');
if (fs.existsSync(path.join(webDir, 'index.html'))) {
  app.use(express.static(webDir));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(webDir, 'index.html')));
}

app.listen(port, () => {
  console.log(`SSM API on http://localhost:${port} (data mode: ${dataMode})`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => { await closeAll(); process.exit(0); });
}
