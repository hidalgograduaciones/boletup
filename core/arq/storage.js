const fs = require('fs/promises');
const path = require('path');

async function persistRecord({ record, workspace }) {
  const metadataPath = path.join(workspace, `${record.id}.json`);
  await fs.writeFile(metadataPath, JSON.stringify(record, null, 2), 'utf8');
  return { metadataPath };
}

module.exports = { persistRecord };
