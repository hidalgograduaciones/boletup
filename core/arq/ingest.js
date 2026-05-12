const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

async function ingest({ audioPath, workspace }) {
  await fs.mkdir(workspace, { recursive: true });

  const ext = path.extname(audioPath) || '.wav';
  const ingestPath = path.join(workspace, `ingest-${crypto.randomUUID()}${ext}`);

  await fs.copyFile(audioPath, ingestPath);

  return {
    ingestPath,
    ext,
  };
}

module.exports = { ingest };
