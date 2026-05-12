function decideMasteringProfile(metrics) {
  const { lufs, peakDb, dynamicRange } = metrics;

  const damaged = peakDb > -0.5 || lufs > -10 || dynamicRange < 4;
  const medium = peakDb > -2 || lufs > -14 || dynamicRange < 7;

  if (damaged) return 'god';
  if (medium) return 'pro';
  return 'light';
}

module.exports = { decideMasteringProfile };
