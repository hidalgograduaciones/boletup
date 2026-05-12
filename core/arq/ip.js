const crypto = require('crypto');

function generateIPRecord({ sourceAudioPath, profile, analysis }) {
  const stamp = new Date().toISOString();
  const hash = crypto
    .createHash('sha256')
    .update(`${sourceAudioPath}|${profile}|${JSON.stringify(analysis)}|${stamp}`)
    .digest('hex');

  return {
    id: `arq_${hash.slice(0, 16)}`,
    hash,
    profile,
    analysis,
    createdAt: stamp,
  };
}

module.exports = { generateIPRecord };
