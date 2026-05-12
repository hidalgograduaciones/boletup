function validateAudio(metrics) {
  const errors = [];

  if (metrics.peakDb > -0.3) errors.push('peak_too_high');
  if (metrics.lufs > -8) errors.push('too_loud_integrated');
  if (metrics.lufs < -28) errors.push('too_quiet_integrated');

  return {
    ok: errors.length === 0,
    errors,
  };
}

module.exports = { validateAudio };
