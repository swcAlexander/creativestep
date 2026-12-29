// Node 25 on the Windows runner errors in os.userInfo(); tsx uses process.geteuid when present.
process.geteuid ??= () => 1000;
if (!process.env.NODE_OPTIONS?.includes(__filename)) {
  const preloadPath = __filename.replaceAll("\\", "/");
  const preloadOption = `--require "${preloadPath}"`;
  process.env.NODE_OPTIONS = process.env.NODE_OPTIONS
    ? `${process.env.NODE_OPTIONS} ${preloadOption}`
    : preloadOption;
}
