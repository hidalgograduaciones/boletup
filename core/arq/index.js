const path = require('path');
const { ingest } = require('./ingest');
const { analyzeAudio } = require('./analysis');
const { decideMasteringProfile } = require('./decision');
const { masterAudio } = require('./mastering');
const { validateAudio } = require('./validation');
const { generateIPRecord } = require('./ip');
const { persistRecord } = require('./storage');

async function runArqPipeline({ audioPath, workspace }) {
  // INGEST
  const ingested = await ingest({ audioPath, workspace });

  // ANALYSIS
  const analysis = await analyzeAudio(ingested.ingestPath);

  // DECISION
  const profile = decideMasteringProfile(analysis);

  // MASTERING
  const mastered = await masterAudio({
    inputPath: ingested.ingestPath,
    workspace,
    profile,
  });

  // VALIDATION (post-master)
  const masteredAnalysis = await analyzeAudio(mastered.outputPath);
  const validation = validateAudio(masteredAnalysis);
  if (!validation.ok) {
    return {
      ok: false,
      stage: 'validation',
      errors: validation.errors,
      analysis,
      masteredAnalysis,
      profile,
    };
  }

  // IP
  const ipRecord = generateIPRecord({
    sourceAudioPath: ingested.ingestPath,
    profile,
    analysis: masteredAnalysis,
  });

  // STORAGE
  const storage = await persistRecord({ record: ipRecord, workspace: path.resolve(workspace) });

  return {
    ok: true,
    stage: 'completed',
    profile,
    analysis,
    masteredAnalysis,
    masteredAudioPath: mastered.outputPath,
    ipRecord,
    metadataPath: storage.metadataPath,
  };
}

module.exports = { runArqPipeline };
