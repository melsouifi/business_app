const QUIET_CHROMIUM_ARGS = Object.freeze([
  "--log-level=3",
  "--disable-logging",
  "--v=0",
]);

function argKey(value) {
  return String(value || "").split("=")[0];
}

function withQuietChromiumArgs(args = []) {
  const result = [];
  const seen = new Set();

  for (const arg of [...QUIET_CHROMIUM_ARGS, ...args]) {
    const key = argKey(arg);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(arg);
  }

  return result;
}

function applyQuietElectronLogging(electronApp) {
  if (!electronApp?.commandLine?.appendSwitch) return;
  electronApp.commandLine.appendSwitch("log-level", "3");
  electronApp.commandLine.appendSwitch("disable-logging");
  electronApp.commandLine.appendSwitch("v", "0");
}

module.exports = {
  QUIET_CHROMIUM_ARGS,
  withQuietChromiumArgs,
  applyQuietElectronLogging,
};
